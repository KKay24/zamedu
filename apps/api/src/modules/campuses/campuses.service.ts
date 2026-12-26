import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CreateCampusDto, UpdateCampusDto } from './dto/campuses.dto';

@Injectable()
export class CampusesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async findAll(ctx: VerifiedTenantContext, institutionId?: string) {
    if (ctx.isPlatformScope && !ctx.tenantId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.campus.findMany({
          where: institutionId ? { institutionId } : undefined,
          orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }],
        }),
      );
    }

    if (!ctx.tenantId) {
      throw new ForbiddenException('Active tenant context is required');
    }

    const effectiveInstitutionId = institutionId ?? ctx.institutionId ?? undefined;

    return this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.campus.findMany({
        where: {
          tenantId: ctx.tenantId!,
          ...(effectiveInstitutionId ? { institutionId: effectiveInstitutionId } : {}),
        },
        orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }],
      }),
    );
  }

  async create(dto: CreateCampusDto, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    // Resolve target tenant: for platform admin without header, infer from institution safely;
    // for tenant user, strictly use verified ctx.tenantId so cross-tenant institutionId fails!
    let targetTenantId = ctx.tenantId;
    if (!targetTenantId && ctx.isPlatformScope) {
      const inst = await this.prisma.withPlatformContext((tx) =>
        tx.institution.findUnique({ where: { id: dto.institutionId } }),
      );
      if (!inst) {
        throw new NotFoundException('Institution not found');
      }
      targetTenantId = inst.tenantId;
    }

    if (!targetTenantId) {
      throw new BadRequestException('Tenant context is required to create a campus');
    }

    const code = dto.code.trim().toUpperCase();

    return this.prisma.withTenantContext(targetTenantId, async (tx) => {
      // RLS + explicit tenant check ensures institution belongs to this tenant
      const institution = await tx.institution.findUnique({
        where: { id: dto.institutionId },
      });
      if (!institution || institution.tenantId !== targetTenantId) {
        throw new ForbiddenException('Institution does not belong to the active tenant');
      }

      const duplicate = await tx.campus.findFirst({
        where: {
          tenantId: targetTenantId,
          institutionId: dto.institutionId,
          code,
        },
      });
      if (duplicate) {
        throw new ConflictException(`Campus code "${code}" already exists for this institution`);
      }

      if (dto.isPrimary) {
        await tx.campus.updateMany({
          where: { tenantId: targetTenantId, institutionId: dto.institutionId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      const campus = await tx.campus.create({
        data: {
          tenantId: targetTenantId,
          institutionId: dto.institutionId,
          name: dto.name.trim(),
          code,
          isPrimary: Boolean(dto.isPrimary),
          address: dto.address || null,
          city: dto.city || null,
          province: dto.province || null,
          phone: dto.phone || null,
          email: dto.email || null,
        },
      });

      await this.auditLogs.record(
        {
          tenantId: targetTenantId,
          institutionId: dto.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'CAMPUS.CREATED',
          resourceType: 'Campus',
          resourceId: campus.id,
          metadata: { name: campus.name, code: campus.code },
        },
        tx,
      );

      return campus;
    });
  }

  async update(
    id: string,
    dto: UpdateCampusDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const runner =
      ctx.isPlatformScope && !ctx.tenantId
        ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withPlatformContext(fn)
        : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withTenantContext(ctx.tenantId!, fn);

    return runner(async (tx) => {
      const existing = await tx.campus.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException('Campus not found');
      }

      if (dto.isPrimary) {
        await tx.campus.updateMany({
          where: {
            tenantId: existing.tenantId,
            institutionId: existing.institutionId,
            isPrimary: true,
            id: { not: existing.id },
          },
          data: { isPrimary: false },
        });
      }

      const updated = await tx.campus.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          isPrimary: dto.isPrimary,
          address: dto.address,
          city: dto.city,
          province: dto.province,
          phone: dto.phone,
          email: dto.email,
          isActive: dto.isActive,
        },
      });

      await this.auditLogs.record(
        {
          tenantId: updated.tenantId,
          institutionId: updated.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'CAMPUS.UPDATED',
          resourceType: 'Campus',
          resourceId: updated.id,
          metadata: { changes: dto },
        },
        tx,
      );

      return updated;
    });
  }
}
