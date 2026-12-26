import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AcademicCalendarType,
  InstitutionOwnership,
  InstitutionType,
  MembershipStatus,
  Prisma,
  SubscriptionStatus,
  TenantStatus,
} from '@prisma/client';
import { slugify } from '@zamedu/utils';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AuthService } from '../auth/auth.service';
import {
  CreateInstitutionDto,
  OnboardInstitutionDto,
  UpdateInstitutionDto,
} from './dto/institutions.dto';

@Injectable()
export class InstitutionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async findAll(
    ctx: VerifiedTenantContext,
    query: {
      search?: string;
      tenantId?: string;
      type?: InstitutionType;
      page?: number;
      limit?: number;
    },
  ) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.InstitutionWhereInput = {};
    if (query.type) {
      where.type = query.type;
    }
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
        { city: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (ctx.isPlatformScope && !ctx.tenantId) {
      if (query.tenantId) {
        where.tenantId = query.tenantId;
      }
      const [data, total] = await this.prisma.withPlatformContext(async (tx) => {
        const list = await tx.institution.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
          include: {
            tenant: { select: { id: true, name: true, slug: true } },
            campuses: { orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }] },
            _count: { select: { campuses: true, memberships: true } },
          },
        });
        const count = await tx.institution.count({ where });
        return [list, count] as const;
      });
      return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
    }

    const activeTenantId = ctx.tenantId;
    if (!activeTenantId) {
      throw new ForbiddenException('Active tenant context is required');
    }

    where.tenantId = activeTenantId;
    if (ctx.institutionId && !ctx.isPlatformScope) {
      // If user is scoped strictly to a specific institution, filter accordingly
      // (Note: tenant-wide owners have institutionId === null unless header narrowed it)
      where.id = ctx.institutionId;
    }

    const [data, total] = await this.prisma.withTenantContext(activeTenantId, async (tx) => {
      const list = await tx.institution.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          tenant: { select: { id: true, name: true, slug: true } },
          campuses: { orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }] },
          _count: { select: { campuses: true, memberships: true } },
        },
      });
      const count = await tx.institution.count({ where });
      return [list, count] as const;
    });

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string, ctx: VerifiedTenantContext) {
    const runner =
      ctx.isPlatformScope && !ctx.tenantId
        ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withPlatformContext(fn)
        : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withTenantContext(ctx.tenantId!, fn);

    const institution = await runner((tx) =>
      tx.institution.findUnique({
        where: { id },
        include: {
          tenant: { select: { id: true, name: true, slug: true } },
          campuses: { orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }] },
          _count: { select: { campuses: true, memberships: true } },
        },
      }),
    );

    if (!institution) {
      throw new NotFoundException('Institution not found');
    }

    return institution;
  }

  async create(dto: CreateInstitutionDto, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    if (!ctx.tenantId) {
      throw new BadRequestException('X-Tenant-Id header is required to create an institution');
    }

    const code = dto.code.trim().toUpperCase();
    const slug = slugify(dto.name);

    return this.prisma.withTenantContext(ctx.tenantId, async (tx) => {
      const existing = await tx.institution.findFirst({
        where: {
          tenantId: ctx.tenantId!,
          OR: [{ code }, { slug }],
        },
      });
      if (existing) {
        throw new ConflictException(
          'An institution with this code or slug already exists in this tenant',
        );
      }

      const institution = await tx.institution.create({
        data: {
          tenantId: ctx.tenantId!,
          name: dto.name.trim(),
          code,
          slug,
          type: dto.type,
          ownership: dto.ownership ?? InstitutionOwnership.PRIVATE,
          registrationNumber: dto.registrationNumber || null,
          email: dto.email || null,
          phone: dto.phone || null,
          website: dto.website || null,
          address: dto.address || null,
          city: dto.city || null,
          province: dto.province || null,
          countryCode: (dto.countryCode ?? 'ZM').toUpperCase(),
          timezone: dto.timezone ?? 'Africa/Lusaka',
          currency: (dto.currency ?? 'ZMW').toUpperCase(),
          academicCalendarType: dto.academicCalendarType ?? AcademicCalendarType.TERMS,
          primaryColor: dto.primaryColor ?? '#173B65',
          secondaryColor: dto.secondaryColor ?? '#2563EB',
          motto: dto.motto || null,
          onboardingCompletedAt: new Date(),
        },
        include: { campuses: true },
      });

      await this.auditLogs.record(
        {
          tenantId: ctx.tenantId,
          institutionId: institution.id,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'INSTITUTION.CREATED',
          resourceType: 'Institution',
          resourceId: institution.id,
          metadata: { name: institution.name, code: institution.code, type: institution.type },
        },
        tx,
      );

      return institution;
    });
  }

  /**
   * Atomic multi-step Institution Onboarding Workflow:
   * Provisions (optional new) Tenant + Subscription + Institution + Campuses
   * + Initial Institution Owner/Admin user + Membership + Role Assignment + Audit Log.
   */
  async onboard(
    dto: OnboardInstitutionDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    if (dto.tenantMode === 'NEW' && !ctx.isPlatformScope) {
      throw new ForbiddenException('Only platform administrators may provision new tenants');
    }

    if (dto.tenantMode === 'EXISTING') {
      const targetTenantId = dto.existingTenantId ?? ctx.tenantId;
      if (!targetTenantId) {
        throw new BadRequestException('existingTenantId is required when tenantMode is EXISTING');
      }
      if (!ctx.isPlatformScope && ctx.tenantId !== targetTenantId) {
        throw new ForbiddenException('Cannot onboard an institution into a different tenant');
      }
    }

    // Hash password outside DB transaction (Argon2id is intentionally CPU/memory intensive)
    let adminPasswordHash: string | null = null;
    if (dto.adminUser?.createAdmin) {
      if (!dto.adminUser.email || !dto.adminUser.firstName || !dto.adminUser.lastName) {
        throw new BadRequestException('Administrator firstName, lastName, and email are required');
      }
      if (!dto.adminUser.password || dto.adminUser.password.length < 10) {
        throw new BadRequestException('Administrator password must be at least 10 characters');
      }
      adminPasswordHash = await this.authService.hashPassword(dto.adminUser.password);
    }

    return this.prisma.withPlatformContext(async (tx) => {
      // 1) Resolve or create Tenant
      let tenant;
      if (dto.tenantMode === 'NEW') {
        if (!dto.tenant?.name) {
          throw new BadRequestException('Tenant details are required for NEW tenant mode');
        }
        const slug = dto.tenant.slug ? slugify(dto.tenant.slug) : slugify(dto.tenant.name);
        const existingTenant = await tx.tenant.findUnique({ where: { slug } });
        if (existingTenant) {
          throw new ConflictException(`Organisation slug "${slug}" is already in use`);
        }

        tenant = await tx.tenant.create({
          data: {
            name: dto.tenant.name.trim(),
            slug,
            status: TenantStatus.ACTIVE,
            countryCode: (dto.tenant.countryCode ?? 'ZM').toUpperCase(),
            defaultCurrency: (dto.tenant.defaultCurrency ?? 'ZMW').toUpperCase(),
            defaultTimezone: dto.tenant.defaultTimezone ?? 'Africa/Lusaka',
            billingEmail: dto.tenant.billingEmail || null,
            phone: dto.tenant.phone || null,
          },
        });

        const plan = await tx.plan.findUnique({
          where: { code: dto.tenant.planCode ?? 'STANDARD' },
        });
        if (plan) {
          await tx.subscription.create({
            data: {
              tenantId: tenant.id,
              planId: plan.id,
              status: SubscriptionStatus.ACTIVE,
            },
          });
        }
      } else {
        const targetTenantId = dto.existingTenantId ?? ctx.tenantId!;
        tenant = await tx.tenant.findUnique({ where: { id: targetTenantId } });
        if (!tenant) {
          throw new NotFoundException('Selected organisation was not found');
        }
      }

      // 2) Create Institution
      const instCode = dto.institution.code.trim().toUpperCase();
      const instSlug = slugify(dto.institution.name);
      const duplicateInst = await tx.institution.findFirst({
        where: {
          tenantId: tenant.id,
          OR: [{ code: instCode }, { slug: instSlug }],
        },
      });
      if (duplicateInst) {
        throw new ConflictException(
          `Institution code "${instCode}" or name "${dto.institution.name}" already exists in this organisation`,
        );
      }

      const institution = await tx.institution.create({
        data: {
          tenantId: tenant.id,
          name: dto.institution.name.trim(),
          code: instCode,
          slug: instSlug,
          type: dto.institution.type,
          ownership: dto.institution.ownership ?? InstitutionOwnership.PRIVATE,
          registrationNumber: dto.institution.registrationNumber || null,
          email: dto.institution.email || null,
          phone: dto.institution.phone || null,
          website: dto.institution.website || null,
          address: dto.institution.address || null,
          city: dto.institution.city || null,
          province: dto.institution.province || null,
          countryCode: (dto.institution.countryCode ?? tenant.countryCode).toUpperCase(),
          timezone: dto.institution.timezone ?? tenant.defaultTimezone,
          currency: (dto.institution.currency ?? tenant.defaultCurrency).toUpperCase(),
          academicCalendarType:
            dto.institution.academicCalendarType ?? AcademicCalendarType.TERMS,
          primaryColor: dto.institution.primaryColor ?? '#173B65',
          secondaryColor: dto.institution.secondaryColor ?? '#2563EB',
          motto: dto.institution.motto || null,
          onboardingCompletedAt: new Date(),
        },
      });

      // 3) Create Campuses (guaranteeing exactly one primary campus)
      const hasPrimary = dto.campuses.some((c) => c.isPrimary);
      const createdCampuses = [];
      const seenCodes = new Set<string>();

      for (let i = 0; i < dto.campuses.length; i++) {
        const c = dto.campuses[i];
        const campusCode = c.code.trim().toUpperCase();
        if (seenCodes.has(campusCode)) {
          throw new BadRequestException(`Duplicate campus code "${campusCode}" in onboarding payload`);
        }
        seenCodes.add(campusCode);

        const campus = await tx.campus.create({
          data: {
            tenantId: tenant.id,
            institutionId: institution.id,
            name: c.name.trim(),
            code: campusCode,
            isPrimary: hasPrimary ? Boolean(c.isPrimary) : i === 0,
            address: c.address || null,
            city: c.city || institution.city || null,
            province: c.province || institution.province || null,
            phone: c.phone || institution.phone || null,
            email: c.email || institution.email || null,
          },
        });
        createdCampuses.push(campus);
      }

      // 4) Optionally provision or attach Institution Admin User + Membership + Role
      let createdAdmin: { id: string; email: string; firstName: string; lastName: string } | null =
        null;

      if (dto.adminUser?.createAdmin && dto.adminUser.email && adminPasswordHash) {
        const adminEmail = dto.adminUser.email.trim().toLowerCase();
        let user = await tx.user.findUnique({ where: { email: adminEmail } });

        if (!user) {
          user = await tx.user.create({
            data: {
              email: adminEmail,
              passwordHash: adminPasswordHash,
              firstName: dto.adminUser.firstName!.trim(),
              lastName: dto.adminUser.lastName!.trim(),
              phone: dto.adminUser.phone || null,
              isActive: true,
              emailVerifiedAt: new Date(),
            },
          });
        }

        const roleCode = dto.adminUser.roleCode ?? 'INSTITUTION_OWNER';
        const role = await tx.role.findFirst({
          where: {
            code: roleCode,
            OR: [{ tenantId: null }, { tenantId: tenant.id }],
          },
        });

        if (!role) {
          throw new BadRequestException(`Configured role "${roleCode}" does not exist`);
        }

        const membership = await tx.membership.create({
          data: {
            userId: user.id,
            tenantId: tenant.id,
            institutionId: institution.id,
            status: MembershipStatus.ACTIVE,
          },
        });

        await tx.membershipRole.create({
          data: {
            tenantId: tenant.id,
            membershipId: membership.id,
            roleId: role.id,
          },
        });

        createdAdmin = {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
        };
      }

      // 5) Audit Log
      await this.auditLogs.record(
        {
          tenantId: tenant.id,
          institutionId: institution.id,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'INSTITUTION.ONBOARDED',
          resourceType: 'Institution',
          resourceId: institution.id,
          metadata: {
            tenantMode: dto.tenantMode,
            tenantName: tenant.name,
            institutionName: institution.name,
            campusCount: createdCampuses.length,
            adminEmail: createdAdmin?.email ?? null,
          },
        },
        tx,
      );

      return {
        tenant,
        institution: { ...institution, campuses: createdCampuses },
        campuses: createdCampuses,
        adminUser: createdAdmin,
      };
    });
  }

  async update(
    id: string,
    dto: UpdateInstitutionDto,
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
      const existing = await tx.institution.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException('Institution not found');
      }

      const updated = await tx.institution.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          type: dto.type,
          ownership: dto.ownership,
          registrationNumber: dto.registrationNumber,
          email: dto.email,
          phone: dto.phone,
          website: dto.website,
          address: dto.address,
          city: dto.city,
          province: dto.province,
          timezone: dto.timezone,
          currency: dto.currency?.toUpperCase(),
          academicCalendarType: dto.academicCalendarType,
          primaryColor: dto.primaryColor,
          secondaryColor: dto.secondaryColor,
          motto: dto.motto,
          isActive: dto.isActive,
        },
        include: {
          campuses: { orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }] },
        },
      });

      await this.auditLogs.record(
        {
          tenantId: updated.tenantId,
          institutionId: updated.id,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'INSTITUTION.UPDATED',
          resourceType: 'Institution',
          resourceId: updated.id,
          metadata: { changes: dto },
        },
        tx,
      );

      return updated;
    });
  }
}
