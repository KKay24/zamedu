import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    // Runtime API connects via DATABASE_APP_URL (non-superuser role subject to PostgreSQL RLS)
    // falling back to DATABASE_URL only if DATABASE_APP_URL is unset.
    const datasourceUrl = process.env.DATABASE_APP_URL || process.env.DATABASE_URL;
    super({
      datasources: datasourceUrl ? { db: { url: datasourceUrl } } : undefined,
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Executes database operations inside a transaction with PostgreSQL RLS
   * strictly pinned to a single verified tenantId.
   * Uses transaction-local `set_config(..., true)` so settings never leak across pooled connections.
   */
  async withTenantContext<T>(
    tenantId: string,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (!UUID_REGEX.test(tenantId)) {
      throw new Error('Invalid tenant UUID supplied to withTenantContext');
    }

    return this.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'off', true)`;
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantId}, true)`;
      return fn(tx);
    });
  }

  /**
   * Executes database operations with RLS bypass enabled for the duration of a single transaction.
   * ONLY to be called for:
   *  1) Authentication / membership resolution prior to tenant binding
   *  2) Platform Super Admin / Support operations verified by guards
   */
  async withPlatformContext<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', '', true)`;
      await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'on', true)`;
      return fn(tx);
    });
  }
}
