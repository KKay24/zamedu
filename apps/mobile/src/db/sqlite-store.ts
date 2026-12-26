import type { SQLiteDatabase } from 'expo-sqlite';

export interface OutboxRow {
  clientMutationId: string;
  tenantId: string;
  userId: string;
  entityType: string;
  operationType: string;
  payloadJson: string;
  baseUpdatedAt: string | null;
  status: 'PENDING' | 'FAILED';
  lastError: string | null;
  retryCount: number;
  createdAt: string;
}

export interface ConflictRow {
  id: string;
  tenantId: string;
  userId: string;
  clientMutationId: string;
  entityType: string;
  operationType: string;
  clientPayloadJson: string;
  serverSnapshotJson: string;
  reason: string;
  detectedAt: string;
}

export interface OfflineStore {
  init(): Promise<void>;
  getCache(cacheKey: string): Promise<{ valueJson: string; updatedAt: string } | null>;
  setCache(cacheKey: string, valueJson: string, updatedAt: string): Promise<void>;
  enqueueOutbox(row: OutboxRow): Promise<void>;
  listOutbox(tenantId: string, userId: string): Promise<OutboxRow[]>;
  removeOutbox(clientMutationId: string): Promise<void>;
  markOutboxFailed(clientMutationId: string, errorMessage: string): Promise<void>;
  saveConflict(row: ConflictRow): Promise<void>;
  listConflicts(tenantId: string, userId: string): Promise<ConflictRow[]>;
  deleteConflict(id: string): Promise<void>;
  clearUserData(tenantId: string, userId: string): Promise<void>;
}

/**
 * Production SQLite store powered by `expo-sqlite` (dynamically imported so Node/Vitest
 * tests can run cleanly without a native iOS/Android runtime).
 */
export class ExpoSqliteOfflineStore implements OfflineStore {
  private db: SQLiteDatabase | null = null;

  constructor(private readonly dbName = 'zamedu_offline_v1.db') {}

  private async getDb(): Promise<SQLiteDatabase> {
    if (this.db) return this.db;
    const sqlite = await import('expo-sqlite');
    const opened = await sqlite.openDatabaseAsync(this.dbName);
    this.db = opened;
    return opened;
  }

  async init(): Promise<void> {
    const db = await this.getDb();
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS kv_cache (
        cache_key TEXT PRIMARY KEY NOT NULL,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sync_outbox (
        client_mutation_id TEXT PRIMARY KEY NOT NULL,
        tenant_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        operation_type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        base_updated_at TEXT,
        status TEXT NOT NULL DEFAULT 'PENDING',
        last_error TEXT,
        retry_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_outbox_scope ON sync_outbox (tenant_id, user_id, created_at);
      CREATE TABLE IF NOT EXISTS sync_conflicts (
        id TEXT PRIMARY KEY NOT NULL,
        tenant_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        client_mutation_id TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        operation_type TEXT NOT NULL,
        client_payload_json TEXT NOT NULL,
        server_snapshot_json TEXT NOT NULL,
        reason TEXT NOT NULL,
        detected_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_conflicts_scope ON sync_conflicts (tenant_id, user_id, detected_at);
    `);
  }

  async getCache(cacheKey: string) {
    const db = await this.getDb();
    const row = await db.getFirstAsync<{ value_json: string; updated_at: string }>(
      'SELECT value_json, updated_at FROM kv_cache WHERE cache_key = ?',
      [cacheKey],
    );
    return row ? { valueJson: row.value_json, updatedAt: row.updated_at } : null;
  }

  async setCache(cacheKey: string, valueJson: string, updatedAt: string) {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT INTO kv_cache (cache_key, value_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(cache_key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
      [cacheKey, valueJson, updatedAt],
    );
  }

  async enqueueOutbox(row: OutboxRow) {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT OR IGNORE INTO sync_outbox (
        client_mutation_id, tenant_id, user_id, entity_type, operation_type,
        payload_json, base_updated_at, status, last_error, retry_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.clientMutationId,
        row.tenantId,
        row.userId,
        row.entityType,
        row.operationType,
        row.payloadJson,
        row.baseUpdatedAt,
        row.status,
        row.lastError,
        row.retryCount,
        row.createdAt,
      ],
    );
  }

  async listOutbox(tenantId: string, userId: string): Promise<OutboxRow[]> {
    const db = await this.getDb();
    const rows = await db.getAllAsync<{
      client_mutation_id: string;
      tenant_id: string;
      user_id: string;
      entity_type: string;
      operation_type: string;
      payload_json: string;
      base_updated_at: string | null;
      status: 'PENDING' | 'FAILED';
      last_error: string | null;
      retry_count: number;
      created_at: string;
    }>(
      'SELECT * FROM sync_outbox WHERE tenant_id = ? AND user_id = ? ORDER BY created_at ASC',
      [tenantId, userId],
    );
    return rows.map((r) => ({
      clientMutationId: r.client_mutation_id,
      tenantId: r.tenant_id,
      userId: r.user_id,
      entityType: r.entity_type,
      operationType: r.operation_type,
      payloadJson: r.payload_json,
      baseUpdatedAt: r.base_updated_at,
      status: r.status,
      lastError: r.last_error,
      retryCount: r.retry_count,
      createdAt: r.created_at,
    }));
  }

  async removeOutbox(clientMutationId: string) {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM sync_outbox WHERE client_mutation_id = ?', [clientMutationId]);
  }

  async markOutboxFailed(clientMutationId: string, errorMessage: string) {
    const db = await this.getDb();
    await db.runAsync(
      `UPDATE sync_outbox SET status = 'FAILED', last_error = ?, retry_count = retry_count + 1 WHERE client_mutation_id = ?`,
      [errorMessage, clientMutationId],
    );
  }

  async saveConflict(row: ConflictRow) {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT OR REPLACE INTO sync_conflicts (
        id, tenant_id, user_id, client_mutation_id, entity_type, operation_type,
        client_payload_json, server_snapshot_json, reason, detected_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.id,
        row.tenantId,
        row.userId,
        row.clientMutationId,
        row.entityType,
        row.operationType,
        row.clientPayloadJson,
        row.serverSnapshotJson,
        row.reason,
        row.detectedAt,
      ],
    );
  }

  async listConflicts(tenantId: string, userId: string): Promise<ConflictRow[]> {
    const db = await this.getDb();
    const rows = await db.getAllAsync<{
      id: string;
      tenant_id: string;
      user_id: string;
      client_mutation_id: string;
      entity_type: string;
      operation_type: string;
      client_payload_json: string;
      server_snapshot_json: string;
      reason: string;
      detected_at: string;
    }>(
      'SELECT * FROM sync_conflicts WHERE tenant_id = ? AND user_id = ? ORDER BY detected_at DESC',
      [tenantId, userId],
    );
    return rows.map((r) => ({
      id: r.id,
      tenantId: r.tenant_id,
      userId: r.user_id,
      clientMutationId: r.client_mutation_id,
      entityType: r.entity_type,
      operationType: r.operation_type,
      clientPayloadJson: r.client_payload_json,
      serverSnapshotJson: r.server_snapshot_json,
      reason: r.reason,
      detectedAt: r.detected_at,
    }));
  }

  async deleteConflict(id: string) {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM sync_conflicts WHERE id = ?', [id]);
  }

  async clearUserData(tenantId: string, userId: string) {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM kv_cache WHERE cache_key LIKE ?', [`bootstrap:${tenantId}:${userId}%`]);
    await db.runAsync('DELETE FROM sync_outbox WHERE tenant_id = ? AND user_id = ?', [tenantId, userId]);
    await db.runAsync('DELETE FROM sync_conflicts WHERE tenant_id = ? AND user_id = ?', [tenantId, userId]);
  }
}

/**
 * In-memory implementation of the exact SQLite store contract for deterministic Vitest tests.
 */
export class InMemoryOfflineStore implements OfflineStore {
  private cache = new Map<string, { valueJson: string; updatedAt: string }>();
  private outbox = new Map<string, OutboxRow>();
  private conflicts = new Map<string, ConflictRow>();

  async init(): Promise<void> {}

  async getCache(cacheKey: string) {
    return this.cache.get(cacheKey) ?? null;
  }

  async setCache(cacheKey: string, valueJson: string, updatedAt: string) {
    this.cache.set(cacheKey, { valueJson, updatedAt });
  }

  async enqueueOutbox(row: OutboxRow) {
    if (!this.outbox.has(row.clientMutationId)) {
      this.outbox.set(row.clientMutationId, { ...row });
    }
  }

  async listOutbox(tenantId: string, userId: string): Promise<OutboxRow[]> {
    return Array.from(this.outbox.values())
      .filter((r) => r.tenantId === tenantId && r.userId === userId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async removeOutbox(clientMutationId: string) {
    this.outbox.delete(clientMutationId);
  }

  async markOutboxFailed(clientMutationId: string, errorMessage: string) {
    const existing = this.outbox.get(clientMutationId);
    if (existing) {
      this.outbox.set(clientMutationId, {
        ...existing,
        status: 'FAILED',
        lastError: errorMessage,
        retryCount: existing.retryCount + 1,
      });
    }
  }

  async saveConflict(row: ConflictRow) {
    this.conflicts.set(row.id, { ...row });
  }

  async listConflicts(tenantId: string, userId: string): Promise<ConflictRow[]> {
    return Array.from(this.conflicts.values())
      .filter((c) => c.tenantId === tenantId && c.userId === userId)
      .sort((a, b) => b.detectedAt.localeCompare(a.detectedAt));
  }

  async deleteConflict(id: string) {
    this.conflicts.delete(id);
  }

  async clearUserData(tenantId: string, userId: string) {
    for (const key of Array.from(this.cache.keys())) {
      if (key.startsWith(`bootstrap:${tenantId}:${userId}`)) this.cache.delete(key);
    }
    for (const [k, v] of Array.from(this.outbox.entries())) {
      if (v.tenantId === tenantId && v.userId === userId) this.outbox.delete(k);
    }
    for (const [k, v] of Array.from(this.conflicts.entries())) {
      if (v.tenantId === tenantId && v.userId === userId) this.conflicts.delete(k);
    }
  }
}
