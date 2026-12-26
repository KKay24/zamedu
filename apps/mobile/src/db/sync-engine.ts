import {
  MobileSyncMutationStatus,
  type MobileSyncBootstrapDto,
  type MobileSyncPushMutationInput,
  type MobileSyncPushResponse,
} from '@zamedu/types';
import type { ConflictRow, OfflineStore, OutboxRow } from './sqlite-store';

/**
 * Client-side enforcement mirroring server policy:
 * ZAMEDU NEVER permits unverified offline financial settlements or automatic publication of marks.
 */
const ALLOWED_OFFLINE_OPS = new Set<string>([
  'ATTENDANCE_RECORD_UPSERT',
  'NOTIFICATION_MARK_READ',
  'PARENT_MESSAGE_SEND',
  'REGISTRATION_DRAFT_UPSERT',
  'REGISTRATION_DOCUMENT_DRAFT',
]);

export class OfflinePolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OfflinePolicyError';
  }
}

export interface SyncTransport {
  pushMobileMutations(payload: {
    deviceId: string;
    appVersion?: string;
    mutations: MobileSyncPushMutationInput[];
  }): Promise<MobileSyncPushResponse>;
}

function generateClientMutationId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `zmd-${ts}-${rand}`;
}

export class MobileSyncEngine {
  constructor(private readonly store: OfflineStore) {}

  async init() {
    await this.store.init();
  }

  private bootstrapKey(tenantId: string, userId: string) {
    return `bootstrap:${tenantId}:${userId}`;
  }

  async saveBootstrapSnapshot(
    tenantId: string,
    userId: string,
    snapshot: MobileSyncBootstrapDto,
  ): Promise<void> {
    await this.store.setCache(
      this.bootstrapKey(tenantId, userId),
      JSON.stringify(snapshot),
      snapshot.syncedAt,
    );
  }

  async loadBootstrapSnapshot(
    tenantId: string,
    userId: string,
  ): Promise<{ snapshot: MobileSyncBootstrapDto; cachedAt: string } | null> {
    const cached = await this.store.getCache(this.bootstrapKey(tenantId, userId));
    if (!cached) return null;
    try {
      return {
        snapshot: JSON.parse(cached.valueJson) as MobileSyncBootstrapDto,
        cachedAt: cached.updatedAt,
      };
    } catch {
      return null;
    }
  }

  async enqueueOfflineMutation(params: {
    tenantId: string;
    userId: string;
    entityType: string;
    operationType: string;
    payload: Record<string, unknown>;
    baseUpdatedAt?: string | null;
    clientMutationId?: string;
  }): Promise<OutboxRow> {
    const opUpper = params.operationType.trim().toUpperCase();
    if (!ALLOWED_OFFLINE_OPS.has(opUpper)) {
      throw new OfflinePolicyError(
        `Offline operation "${opUpper}" is not permitted. Unverified offline financial settlements and automatic mark publications are strictly prohibited.`,
      );
    }

    const row: OutboxRow = {
      clientMutationId: params.clientMutationId ?? generateClientMutationId(),
      tenantId: params.tenantId,
      userId: params.userId,
      entityType: params.entityType,
      operationType: opUpper,
      payloadJson: JSON.stringify(params.payload),
      baseUpdatedAt: params.baseUpdatedAt ?? null,
      status: 'PENDING',
      lastError: null,
      retryCount: 0,
      createdAt: new Date().toISOString(),
    };

    await this.store.enqueueOutbox(row);
    return row;
  }

  async listOutbox(tenantId: string, userId: string): Promise<OutboxRow[]> {
    return this.store.listOutbox(tenantId, userId);
  }

  async listConflicts(tenantId: string, userId: string): Promise<ConflictRow[]> {
    return this.store.listConflicts(tenantId, userId);
  }

  async resolveConflictKeepServer(conflictId: string): Promise<void> {
    await this.store.deleteConflict(conflictId);
  }

  async flushOutbox(params: {
    tenantId: string;
    userId: string;
    deviceId: string;
    appVersion?: string;
    transport: SyncTransport;
  }): Promise<{
    pushedCount: number;
    appliedCount: number;
    duplicateCount: number;
    conflictCount: number;
    rejectedCount: number;
  }> {
    const pending = await this.store.listOutbox(params.tenantId, params.userId);
    if (pending.length === 0) {
      return {
        pushedCount: 0,
        appliedCount: 0,
        duplicateCount: 0,
        conflictCount: 0,
        rejectedCount: 0,
      };
    }

    const mutations: MobileSyncPushMutationInput[] = pending.map((row) => ({
      clientMutationId: row.clientMutationId,
      entityType: row.entityType,
      operationType: row.operationType,
      payload: JSON.parse(row.payloadJson) as Record<string, unknown>,
      baseUpdatedAt: row.baseUpdatedAt,
    }));

    const response = await params.transport.pushMobileMutations({
      deviceId: params.deviceId,
      appVersion: params.appVersion,
      mutations,
    });

    const rowById = new Map(pending.map((r) => [r.clientMutationId, r]));

    for (const res of response.results) {
      const original = rowById.get(res.clientMutationId);
      if (
        res.status === MobileSyncMutationStatus.APPLIED ||
        res.status === MobileSyncMutationStatus.DUPLICATE_IGNORED
      ) {
        await this.store.removeOutbox(res.clientMutationId);
      } else if (res.status === MobileSyncMutationStatus.CONFLICT) {
        // Move out of outbox into conflict review table so it doesn't loop forever or silently clobber
        await this.store.removeOutbox(res.clientMutationId);
        await this.store.saveConflict({
          id: `cfl-${res.clientMutationId}`,
          tenantId: params.tenantId,
          userId: params.userId,
          clientMutationId: res.clientMutationId,
          entityType: original?.entityType ?? 'Unknown',
          operationType: res.operationType,
          clientPayloadJson: original?.payloadJson ?? '{}',
          serverSnapshotJson: JSON.stringify(res.conflictSnapshot ?? {}),
          reason: res.errorMessage ?? 'Server version conflicts with offline mutation.',
          detectedAt: new Date().toISOString(),
        });
      } else if (res.status === MobileSyncMutationStatus.REJECTED_POLICY) {
        await this.store.removeOutbox(res.clientMutationId);
      } else {
        await this.store.markOutboxFailed(
          res.clientMutationId,
          res.errorMessage ?? 'Sync failed',
        );
      }
    }

    return {
      pushedCount: pending.length,
      appliedCount: response.appliedCount,
      duplicateCount: response.duplicateCount,
      conflictCount: response.conflictCount,
      rejectedCount: response.rejectedCount,
    };
  }
}
