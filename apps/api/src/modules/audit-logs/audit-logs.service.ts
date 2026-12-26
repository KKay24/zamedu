import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface RecordAuditParams {
  tenantId?: string | null;
  institutionId?: string | null;
  actorUserId?: string | null;
  actorEmail?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
}

@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async record(params: RecordAuditParams, tx?: Prisma.TransactionClient) {
    const data: Prisma.AuditLogUncheckedCreateInput = {
      tenantId: params.tenantId ?? null,
      institutionId: params.institutionId ?? null,
      actorUserId: params.actorUserId ?? null,
      actorEmail: params.actorEmail ?? null,
      action: params.action,
      resourceType: params.resourceType,
      resourceId: params.resourceId ?? null,
      ipAddress: params.ipAddress ?? null,
      userAgent: params.userAgent?.slice(0, 500) ?? null,
      metadata: params.metadata ? (params.metadata as Prisma.InputJsonValue) : Prisma.JsonNull,
    };

    if (tx) {
      return tx.auditLog.create({ data });
    }
    return this.prisma.withPlatformContext((client) => client.auditLog.create({ data }));
  }

  async findAll(options: {
    tenantId: string | null;
    isPlatformScope: boolean;
    filterTenantId?: string;
    action?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(100, Math.max(1, options.limit ?? 25));
    const skip = (page - 1) * limit;

    const where: Prisma.AuditLogWhereInput = {};
    if (options.action) {
      where.action = { contains: options.action, mode: 'insensitive' };
    }

    if (options.isPlatformScope) {
      if (options.filterTenantId) {
        where.tenantId = options.filterTenantId;
      }
      const [data, total] = await this.prisma.withPlatformContext(async (tx) => {
        const rows = await tx.auditLog.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        });
        const count = await tx.auditLog.count({ where });
        return [rows, count] as const;
      });
      return {
        data,
        meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      };
    }

    if (!options.tenantId) {
      return { data: [], meta: { total: 0, page, limit, totalPages: 0 } };
    }

    where.tenantId = options.tenantId;
    const [data, total] = await this.prisma.withTenantContext(options.tenantId, async (tx) => {
      const rows = await tx.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      });
      const count = await tx.auditLog.count({ where });
      return [rows, count] as const;
    });

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}
