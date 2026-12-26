import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SubscriptionStatus, TenantStatus } from '@prisma/client';
import { slugify } from '@zamedu/utils';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CreateTenantDto, UpdateTenantDto } from './dto/tenants.dto';

@Injectable()
export class TenantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async getPlatformOverview() {
    return this.prisma.withPlatformContext(async (tx) => {
      const [
        totalTenants,
        activeTenants,
        trialTenants,
        totalInstitutions,
        suspendedInstitutions,
        totalCampuses,
        totalStudents,
        totalUsers,
        activeSubscriptions,
        expiringSubscriptions,
        activeSubsWithPlan,
        institutionsByTypeRaw,
        institutionsByCountryRaw,
        recentTenantsRaw,
        recentAuditLogs,
      ] = await Promise.all([
        tx.tenant.count(),
        tx.tenant.count({ where: { status: TenantStatus.ACTIVE } }),
        tx.tenant.count({ where: { status: TenantStatus.TRIAL } }),
        tx.institution.count(),
        tx.institution.count({ where: { isActive: false } }),
        tx.campus.count(),
        tx.student.count({ where: { status: { not: 'WITHDRAWN' } } }),
        tx.user.count(),
        tx.subscription.count({ where: { status: SubscriptionStatus.ACTIVE } }),
        tx.subscription.count({
          where: {
            status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING] },
            currentPeriodEnd: {
              gte: new Date(),
              lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            },
          },
        }),
        tx.subscription.findMany({
          where: { status: SubscriptionStatus.ACTIVE },
          include: { plan: { select: { monthlyPrice: true } } },
        }),
        tx.institution.groupBy({ by: ['type'], _count: { _all: true } }),
        tx.institution.groupBy({ by: ['countryCode'], _count: { _all: true } }),
        tx.tenant.findMany({
          orderBy: { createdAt: 'desc' },
          take: 6,
          include: {
            _count: { select: { institutions: true, memberships: true } },
            subscriptions: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              include: { plan: true },
            },
          },
        }),
        tx.auditLog.findMany({
          orderBy: { createdAt: 'desc' },
          take: 10,
        }),
      ]);

      const mrr = activeSubsWithPlan.reduce(
        (sum, s) => sum + Number(s.plan.monthlyPrice ?? 0),
        0,
      );

      return {
        totalTenants,
        activeTenants,
        trialTenants,
        totalInstitutions,
        suspendedInstitutions,
        totalCampuses,
        totalStudents,
        totalUsers,
        activeSubscriptions,
        expiringSubscriptions,
        monthlyRecurringRevenue: mrr.toFixed(2),
        institutionsByType: institutionsByTypeRaw.map((row) => ({
          type: row.type,
          count: row._count._all,
        })),
        institutionsByCountry: institutionsByCountryRaw.map((row) => ({
          countryCode: row.countryCode,
          count: row._count._all,
        })),
        recentTenants: recentTenantsRaw.map((t) => this.serializeTenant(t)),
        recentAuditLogs,
      };
    });
  }

  async getInstitutionDashboard(ctx: VerifiedTenantContext, requestedInstitutionId?: string) {
    if (!ctx.tenantId) {
      return this.getPlatformOverview();
    }
    const instId = requestedInstitutionId ?? ctx.institutionId ?? undefined;
    return this.prisma.withTenantContext(ctx.tenantId, async (tx) => {
      const tenantWhere = { tenantId: ctx.tenantId! };
      const scopedWhere = { tenantId: ctx.tenantId!, ...(instId ? { institutionId: instId } : {}) };

      const [
        totalStudents,
        newAdmissions,
        pendingApplications,
        activeStaff,
        campusesCount,
        attTotal,
        attPresentOrLate,
        invoices,
        sub,
        recentApplications,
        recentAnnouncements,
        inst,
      ] = await Promise.all([
        tx.student.count({ where: { ...scopedWhere, status: 'ACTIVE' } }),
        tx.admissionApplication.count({ where: { ...scopedWhere, status: { in: ['APPROVED', 'OFFER_ISSUED', 'OFFER_ACCEPTED', 'ENROLLED'] } } }),
        tx.admissionApplication.count({ where: { ...scopedWhere, status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'DOCUMENTS_PENDING', 'ASSESSMENT_PENDING'] } } }),
        tx.staffProfile.count({ where: { ...scopedWhere, isActive: true } }),
        tx.campus.count({ where: scopedWhere }),
        tx.attendanceRecord.count({ where: tenantWhere }),
        tx.attendanceRecord.count({ where: { ...tenantWhere, status: { in: ['PRESENT', 'LATE'] } } }),
        tx.invoice.findMany({ where: { ...scopedWhere, status: { not: 'VOID' } }, select: { paidAmount: true, balance: true } }),
        tx.subscription.findFirst({ where: tenantWhere, include: { plan: true }, orderBy: { createdAt: 'desc' } }),
        tx.admissionApplication.findMany({
          where: scopedWhere,
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: { id: true, applicationNumber: true, firstName: true, lastName: true, status: true, createdAt: true },
        }),
        tx.announcement.findMany({
          where: scopedWhere,
          orderBy: { publishedAt: 'desc' },
          take: 5,
          select: { id: true, title: true, audience: true, publishedAt: true },
        }),
        tx.institution.findFirst({
          where: { tenantId: ctx.tenantId!, ...(instId ? { id: instId } : {}) },
          select: { currency: true },
        }),
      ]);

      const feeCollected = invoices.reduce((s, i) => s + Number(i.paidAmount), 0);
      const outstandingBalance = invoices.reduce((s, i) => s + Number(i.balance), 0);
      const attendanceRate = attTotal > 0 ? Math.round((attPresentOrLate / attTotal) * 1000) / 10 : 0;

      return {
        totalStudents,
        newAdmissions,
        pendingApplications,
        activeStaff,
        attendanceRate,
        feeCollected: feeCollected.toFixed(2),
        outstandingBalance: outstandingBalance.toFixed(2),
        currency: inst?.currency ?? 'ZMW',
        campusesCount,
        subscriptionStatus: sub?.status ?? 'TRIALING',
        planName: sub?.plan?.name ?? 'Starter School',
        recentApplications,
        recentAnnouncements,
      };
    });
  }

  async findAll(
    ctx: VerifiedTenantContext,
    query: { search?: string; status?: TenantStatus; page?: number; limit?: number },
  ) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.TenantWhereInput = {};
    if (query.status) {
      where.status = query.status;
    }
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { slug: { contains: query.search, mode: 'insensitive' } },
        { billingEmail: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (ctx.isPlatformScope) {
      const [rows, total] = await this.prisma.withPlatformContext(async (tx) => {
        const list = await tx.tenant.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
          include: {
            _count: { select: { institutions: true, memberships: true } },
            subscriptions: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              include: { plan: true },
            },
          },
        });
        const count = await tx.tenant.count({ where });
        return [list, count] as const;
      });

      return {
        data: rows.map((t) => this.serializeTenant(t)),
        meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      };
    }

    if (!ctx.tenantId) {
      return { data: [], meta: { total: 0, page, limit, totalPages: 0 } };
    }

    const tenant = await this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.tenant.findUnique({
        where: { id: ctx.tenantId! },
        include: {
          _count: { select: { institutions: true, memberships: true } },
          subscriptions: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { plan: true },
          },
        },
      }),
    );

    const data = tenant ? [this.serializeTenant(tenant)] : [];
    return { data, meta: { total: data.length, page: 1, limit, totalPages: data.length ? 1 : 0 } };
  }

  async findOne(id: string, ctx: VerifiedTenantContext) {
    const runner = ctx.isPlatformScope
      ? (fn: (tx: Prisma.TransactionClient) => Promise<any>) =>
          this.prisma.withPlatformContext(fn)
      : (fn: (tx: Prisma.TransactionClient) => Promise<any>) =>
          this.prisma.withTenantContext(ctx.tenantId!, fn);

    const tenant = await runner((tx) =>
      tx.tenant.findUnique({
        where: { id },
        include: {
          institutions: {
            include: { _count: { select: { campuses: true } } },
          },
          _count: { select: { institutions: true, memberships: true } },
          subscriptions: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { plan: true },
          },
        },
      }),
    );

    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    return this.serializeTenant(tenant);
  }

  async create(dto: CreateTenantDto, actor: AuthenticatedUser) {
    const slug = dto.slug ? slugify(dto.slug) : slugify(dto.name);
    if (!slug) {
      throw new ConflictException('Unable to derive a valid slug from tenant name');
    }

    return this.prisma.withPlatformContext(async (tx) => {
      const existing = await tx.tenant.findUnique({ where: { slug } });
      if (existing) {
        throw new ConflictException(`A tenant with slug "${slug}" already exists`);
      }

      const tenant = await tx.tenant.create({
        data: {
          name: dto.name.trim(),
          slug,
          status: dto.status ?? TenantStatus.ACTIVE,
          countryCode: (dto.countryCode ?? 'ZM').toUpperCase(),
          defaultCurrency: (dto.defaultCurrency ?? 'ZMW').toUpperCase(),
          defaultTimezone: dto.defaultTimezone ?? 'Africa/Lusaka',
          billingEmail: dto.billingEmail || null,
          phone: dto.phone || null,
        },
      });

      const planCode = dto.planCode ?? 'STANDARD';
      const plan = await tx.plan.findUnique({ where: { code: planCode } });
      if (plan) {
        await tx.subscription.create({
          data: {
            tenantId: tenant.id,
            planId: plan.id,
            status:
              tenant.status === TenantStatus.TRIAL
                ? SubscriptionStatus.TRIALING
                : SubscriptionStatus.ACTIVE,
          },
        });
      }

      await this.auditLogs.record(
        {
          tenantId: tenant.id,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'TENANT.CREATED',
          resourceType: 'Tenant',
          resourceId: tenant.id,
          metadata: { name: tenant.name, slug: tenant.slug, countryCode: tenant.countryCode },
        },
        tx,
      );

      const full = await tx.tenant.findUniqueOrThrow({
        where: { id: tenant.id },
        include: {
          _count: { select: { institutions: true, memberships: true } },
          subscriptions: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { plan: true },
          },
        },
      });

      return this.serializeTenant(full);
    });
  }

  async update(id: string, dto: UpdateTenantDto, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    const runner = ctx.isPlatformScope
      ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) => this.prisma.withPlatformContext(fn)
      : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
          this.prisma.withTenantContext(ctx.tenantId!, fn);

    return runner(async (tx) => {
      const existing = await tx.tenant.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException('Tenant not found');
      }

      const updated = await tx.tenant.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          status: ctx.isPlatformScope ? dto.status : undefined,
          countryCode: dto.countryCode?.toUpperCase(),
          defaultCurrency: dto.defaultCurrency?.toUpperCase(),
          defaultTimezone: dto.defaultTimezone,
          billingEmail: dto.billingEmail,
          phone: dto.phone,
        },
        include: {
          _count: { select: { institutions: true, memberships: true } },
          subscriptions: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { plan: true },
          },
        },
      });

      await this.auditLogs.record(
        {
          tenantId: updated.id,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'TENANT.UPDATED',
          resourceType: 'Tenant',
          resourceId: updated.id,
          metadata: { changes: dto },
        },
        tx,
      );

      return this.serializeTenant(updated);
    });
  }

  private serializeTenant(tenant: any) {
    const latestSub = tenant.subscriptions?.[0] ?? null;
    const { subscriptions: _subs, ...rest } = tenant;
    return {
      ...rest,
      subscription: latestSub
        ? {
            id: latestSub.id,
            status: latestSub.status,
            planName: latestSub.plan?.name ?? '',
            planCode: latestSub.plan?.code ?? '',
          }
        : null,
    };
  }
}
