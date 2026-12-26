import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CreateGuardianDto } from './dto/guardians.dto';

@Injectable()
export class GuardiansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async findAll(
    ctx: VerifiedTenantContext,
    query: { search?: string; institutionId?: string },
  ) {
    const where: Prisma.GuardianWhereInput = {};
    if (query.search) {
      where.OR = [
        { firstName: { contains: query.search, mode: 'insensitive' } },
        { lastName: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (ctx.isPlatformScope && !ctx.tenantId) {
      if (query.institutionId) where.institutionId = query.institutionId;
      return this.prisma.withPlatformContext((tx) =>
        tx.guardian.findMany({ where, orderBy: { createdAt: 'desc' }, take: 100 }),
      );
    }

    if (!ctx.tenantId) {
      throw new ForbiddenException('Active tenant context is required');
    }

    where.tenantId = ctx.tenantId;
    const instId = query.institutionId ?? ctx.institutionId ?? undefined;
    if (instId) where.institutionId = instId;

    return this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.guardian.findMany({ where, orderBy: { createdAt: 'desc' }, take: 100 }),
    );
  }

  async create(dto: CreateGuardianDto, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    let tenantId = ctx.tenantId;
    let institutionId = dto.institutionId ?? ctx.institutionId ?? undefined;

    if (!tenantId && ctx.isPlatformScope && institutionId) {
      const inst = await this.prisma.withPlatformContext((tx) =>
        tx.institution.findUnique({ where: { id: institutionId } }),
      );
      if (!inst) throw new NotFoundException('Institution not found');
      tenantId = inst.tenantId;
    }

    if (!tenantId) {
      throw new BadRequestException('Tenant context or institutionId is required');
    }

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      if (!institutionId) {
        const institutions = await tx.institution.findMany({ where: { tenantId }, take: 2 });
        if (institutions.length !== 1) {
          throw new BadRequestException('institutionId is required');
        }
        institutionId = institutions[0].id;
      } else {
        const inst = await tx.institution.findUnique({ where: { id: institutionId } });
        if (!inst || inst.tenantId !== tenantId) {
          throw new ForbiddenException('Institution does not belong to the active tenant');
        }
      }

      const guardian = await tx.guardian.create({
        data: {
          tenantId,
          institutionId,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          phone: dto.phone.trim(),
          email: dto.email?.trim().toLowerCase() || null,
          nationalId: dto.nationalId?.trim() || null,
          occupation: dto.occupation?.trim() || null,
          address: dto.address?.trim() || null,
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'GUARDIAN.CREATED',
          resourceType: 'Guardian',
          resourceId: guardian.id,
          metadata: { name: `${guardian.firstName} ${guardian.lastName}` },
        },
        tx,
      );

      return guardian;
    });
  }
}
