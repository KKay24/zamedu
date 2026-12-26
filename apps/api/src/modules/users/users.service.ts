import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { MembershipStatus, Prisma } from '@prisma/client';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthService } from '../auth/auth.service';
import { CreateTenantUserDto } from './dto/users.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async findAll(
    ctx: VerifiedTenantContext,
    query: { search?: string; tenantId?: string; page?: number; limit?: number },
  ) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {};
    if (query.search) {
      where.OR = [
        { email: { contains: query.search, mode: 'insensitive' } },
        { firstName: { contains: query.search, mode: 'insensitive' } },
        { lastName: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (ctx.isPlatformScope && !ctx.tenantId) {
      if (query.tenantId) {
        where.memberships = { some: { tenantId: query.tenantId } };
      }
      const [users, total] = await this.prisma.withPlatformContext(async (tx) => {
        const list = await tx.user.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
          include: {
            platformRoles: { include: { role: true } },
            memberships: {
              include: {
                tenant: true,
                institution: true,
                membershipRoles: { include: { role: true } },
              },
            },
          },
        });
        const count = await tx.user.count({ where });
        return [list, count] as const;
      });

      return {
        data: users.map((u) => this.serializeUser(u)),
        meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      };
    }

    if (!ctx.tenantId) {
      throw new ForbiddenException('Active tenant context is required');
    }

    // Tenant-scoped query: list memberships inside verified tenant context (enforced by RLS!)
    const [memberships, total] = await this.prisma.withTenantContext(ctx.tenantId, async (tx) => {
      const mWhere: Prisma.MembershipWhereInput = {
        tenantId: ctx.tenantId!,
        ...(ctx.institutionId ? { institutionId: ctx.institutionId } : {}),
        ...(query.search
          ? {
              user: {
                OR: [
                  { email: { contains: query.search, mode: 'insensitive' } },
                  { firstName: { contains: query.search, mode: 'insensitive' } },
                  { lastName: { contains: query.search, mode: 'insensitive' } },
                ],
              },
            }
          : {}),
      };
      const rows = await tx.membership.findMany({
        where: mWhere,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          user: true,
          tenant: true,
          institution: true,
          membershipRoles: { include: { role: true } },
        },
      });
      const count = await tx.membership.count({ where: mWhere });
      return [rows, count] as const;
    });

    const data = memberships.map((m) => ({
      id: m.user.id,
      email: m.user.email,
      firstName: m.user.firstName,
      lastName: m.user.lastName,
      phone: m.user.phone,
      mfaEnabled: m.user.mfaEnabled,
      isPlatformAdmin: false,
      platformRoles: [],
      memberships: [
        {
          id: m.id,
          tenantId: m.tenantId,
          tenantName: m.tenant.name,
          tenantSlug: m.tenant.slug,
          institutionId: m.institutionId,
          institutionName: m.institution?.name ?? null,
          status: m.status,
          roles: m.membershipRoles.map((mr) => ({
            id: mr.role.id,
            code: mr.role.code,
            name: mr.role.name,
            scope: mr.role.scope,
          })),
          permissions: [],
        },
      ],
    }));

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async createTenantUser(
    dto: CreateTenantUserDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    if (!ctx.tenantId) {
      throw new BadRequestException('X-Tenant-Id header is required to invite/create a user');
    }

    const email = dto.email.trim().toLowerCase();
    const passwordHash = await this.authService.hashPassword(dto.password);

    return this.prisma.withTenantContext(ctx.tenantId, async (tx) => {
      if (dto.institutionId) {
        const inst = await tx.institution.findUnique({ where: { id: dto.institutionId } });
        if (!inst || inst.tenantId !== ctx.tenantId) {
          throw new ForbiddenException('Specified institution does not belong to this tenant');
        }
      }

      const roles = await tx.role.findMany({
        where: {
          code: { in: dto.roleCodes },
          OR: [{ tenantId: null }, { tenantId: ctx.tenantId }],
        },
      });
      if (roles.length === 0) {
        throw new BadRequestException('At least one valid role code is required');
      }

      let user = await tx.user.findUnique({ where: { email } });
      if (!user) {
        user = await tx.user.create({
          data: {
            email,
            passwordHash,
            firstName: dto.firstName.trim(),
            lastName: dto.lastName.trim(),
            phone: dto.phone || null,
            isActive: true,
            emailVerifiedAt: new Date(),
          },
        });
      }

      const membership = await tx.membership.create({
        data: {
          userId: user.id,
          tenantId: ctx.tenantId!,
          institutionId: dto.institutionId ?? null,
          status: MembershipStatus.ACTIVE,
        },
      });

      for (const role of roles) {
        await tx.membershipRole.create({
          data: {
            tenantId: ctx.tenantId!,
            membershipId: membership.id,
            roleId: role.id,
          },
        });
      }

      await this.auditLogs.record(
        {
          tenantId: ctx.tenantId,
          institutionId: dto.institutionId ?? null,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'USER.MEMBERSHIP_CREATED',
          resourceType: 'Membership',
          resourceId: membership.id,
          metadata: { email: user.email, roleCodes: roles.map((r) => r.code) },
        },
        tx,
      );

      return {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        membershipId: membership.id,
        roles: roles.map((r) => r.code),
      };
    });
  }

  private serializeUser(u: any) {
    const platformRoles = (u.platformRoles ?? []).map((pr: any) => pr.role.code);
    return {
      id: u.id,
      email: u.email,
      firstName: u.firstName,
      lastName: u.lastName,
      phone: u.phone,
      mfaEnabled: u.mfaEnabled,
      isPlatformAdmin: platformRoles.length > 0,
      platformRoles,
      memberships: (u.memberships ?? []).map((m: any) => ({
        id: m.id,
        tenantId: m.tenantId,
        tenantName: m.tenant.name,
        tenantSlug: m.tenant.slug,
        institutionId: m.institutionId,
        institutionName: m.institution?.name ?? null,
        status: m.status,
        roles: (m.membershipRoles ?? []).map((mr: any) => ({
          id: mr.role.id,
          code: mr.role.code,
          name: mr.role.name,
          scope: mr.role.scope,
        })),
        permissions: [],
      })),
    };
  }
}
