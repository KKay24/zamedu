import { describe, expect, it } from 'vitest';
import { MobileSyncMutationStatus, type MobileSyncBootstrapDto } from '@zamedu/types';
import { InMemoryOfflineStore } from '../src/db/sqlite-store';
import { MobileSyncEngine, OfflinePolicyError, type SyncTransport } from '../src/db/sync-engine';

describe('ZAMEDU Mobile SQLite Offline Sync Engine', () => {
  const tenantId = '11111111-1111-1111-1111-111111111111';
  const userId = '22222222-2222-2222-2222-222222222222';
  const deviceId = 'android-tablet-lusaka-01';

  it('persists and restores tenant-scoped offline read snapshots', async () => {
    const engine = new MobileSyncEngine(new InMemoryOfflineStore());
    await engine.init();

    const snapshot: MobileSyncBootstrapDto = {
      syncedAt: '2026-12-18T08:00:00.000Z',
      tenantId,
      institutionId: '33333333-3333-3333-3333-333333333333',
      persona: 'PARENT',
      roles: ['PARENT'],
      inbox: { unreadCount: 1, notifications: [] },
      announcements: [],
    };

    await engine.saveBootstrapSnapshot(tenantId, userId, snapshot);
    const loaded = await engine.loadBootstrapSnapshot(tenantId, userId);

    expect(loaded).not.toBeNull();
    expect(loaded?.snapshot.persona).toBe('PARENT');
    expect(loaded?.cachedAt).toBe('2026-12-18T08:00:00.000Z');

    // Different tenant cannot read cached snapshot
    const otherTenant = await engine.loadBootstrapSnapshot(
      '99999999-9999-9999-9999-999999999999',
      userId,
    );
    expect(otherTenant).toBeNull();
  });

  it('refuses to queue unverified offline financial settlements or automatic mark publications', async () => {
    const engine = new MobileSyncEngine(new InMemoryOfflineStore());
    await engine.init();

    await expect(
      engine.enqueueOfflineMutation({
        tenantId,
        userId,
        entityType: 'Payment',
        operationType: 'PAYMENT_SETTLEMENT',
        payload: { amount: '3500.00', method: 'MTN_MOMO' },
      }),
    ).rejects.toThrow(OfflinePolicyError);

    await expect(
      engine.enqueueOfflineMutation({
        tenantId,
        userId,
        entityType: 'Assessment',
        operationType: 'PUBLISH_MARKS',
        payload: { assessmentId: 'a1' },
      }),
    ).rejects.toThrow(OfflinePolicyError);

    const outbox = await engine.listOutbox(tenantId, userId);
    expect(outbox).toHaveLength(0);
  });

  it('flushes queued attendance mutations idempotently and captures server conflicts for user review', async () => {
    const engine = new MobileSyncEngine(new InMemoryOfflineStore());
    await engine.init();

    const m1 = await engine.enqueueOfflineMutation({
      tenantId,
      userId,
      entityType: 'AttendanceRecord',
      operationType: 'ATTENDANCE_RECORD_UPSERT',
      clientMutationId: 'mut-ok-1',
      payload: { sessionId: 's1', studentId: 'st1', status: 'PRESENT' },
    });

    const m2 = await engine.enqueueOfflineMutation({
      tenantId,
      userId,
      entityType: 'AttendanceRecord',
      operationType: 'ATTENDANCE_RECORD_UPSERT',
      clientMutationId: 'mut-conflict-2',
      baseUpdatedAt: '2026-12-18T07:00:00.000Z',
      payload: { sessionId: 's1', studentId: 'st2', status: 'LATE' },
    });

    expect((await engine.listOutbox(tenantId, userId)).map((r) => r.clientMutationId)).toEqual([
      m1.clientMutationId,
      m2.clientMutationId,
    ]);

    const mockTransport: SyncTransport = {
      async pushMobileMutations(req) {
        expect(req.mutations).toHaveLength(2);
        return {
          syncedAt: '2026-12-18T08:05:00.000Z',
          deviceId: req.deviceId,
          appliedCount: 1,
          duplicateCount: 0,
          conflictCount: 1,
          rejectedCount: 0,
          results: [
            {
              clientMutationId: 'mut-ok-1',
              operationType: 'ATTENDANCE_RECORD_UPSERT',
              status: MobileSyncMutationStatus.APPLIED,
              serverEntityId: 'srv-rec-1',
            },
            {
              clientMutationId: 'mut-conflict-2',
              operationType: 'ATTENDANCE_RECORD_UPSERT',
              status: MobileSyncMutationStatus.CONFLICT,
              serverEntityId: 'srv-rec-2',
              conflictSnapshot: { serverStatus: 'ABSENT', clientStatus: 'LATE' },
              errorMessage: 'Server attendance record was modified more recently.',
            },
          ],
        };
      },
    };

    const summary = await engine.flushOutbox({
      tenantId,
      userId,
      deviceId,
      transport: mockTransport,
    });

    expect(summary.appliedCount).toBe(1);
    expect(summary.conflictCount).toBe(1);

    // Outbox is cleared once applied or moved to conflicts
    expect(await engine.listOutbox(tenantId, userId)).toHaveLength(0);

    // Conflict is safely persisted for review rather than silently overwriting server data
    const conflicts = await engine.listConflicts(tenantId, userId);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].clientMutationId).toBe('mut-conflict-2');
    expect(JSON.parse(conflicts[0].serverSnapshotJson).serverStatus).toBe('ABSENT');

    await engine.resolveConflictKeepServer(conflicts[0].id);
    expect(await engine.listConflicts(tenantId, userId)).toHaveLength(0);
  });
});
