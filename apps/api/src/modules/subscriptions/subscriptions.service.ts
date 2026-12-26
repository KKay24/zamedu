import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SubscriptionStatus } from '@prisma/client';
import { PERMISSIONS } from '@zamedu/types';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AssignTenantPlanDto } from './dto/subscriptions.dto';

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async listPlans() {
    return this.prisma.withPlatformContext((tx) =>
      tx.plan.findMany({
        where: { isActive: true },
        orderBy: { monthlyPrice: 'asc' },
      }),
    );
  }

  async listSubscriptions(ctx: VerifiedTenantContext) {
    if (ctx.isPlatformScope && !ctx.tenantId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.subscription.findMany({
          include: {
            plan: true,
            tenant: { select: { id: true, name: true, slug: true, status: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
      );
    }

    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withPlatformContext((tx) =>
      tx.subscription.findMany({
        where: { tenantId: ctx.tenantId! },
        include: {
          plan: true,
          tenant: { select: { id: true, name: true, slug: true, status: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  async getTenantUsageQuota(ctx: VerifiedTenantContext, requestedTenantId?: string) {
    const tenantId =
      ctx.isPlatformScope && requestedTenantId ? requestedTenantId : ctx.tenantId ?? requestedTenantId;
    if (!tenantId) {
      throw new BadRequestException('tenantId is required to compute subscription usage');
    }
    if (!ctx.isPlatformScope && tenantId !== ctx.tenantId) {
      throw new ForbiddenException('Cannot inspect subscription usage of another tenant');
    }

    return this.prisma.withPlatformContext(async (tx) => {
      const tenant = await tx.tenant.findUnique({ where: { id: tenantId } });
      if (!tenant) throw new NotFoundException('Tenant not found');

      const subscription = await tx.subscription.findFirst({
        where: { tenantId },
        include: { plan: true },
        orderBy: { createdAt: 'desc' },
      });

      const fallbackPlan = subscription?.plan ?? (await tx.plan.findFirst({ orderBy: { monthlyPrice: 'asc' } }));
      const maxInstitutions = fallbackPlan?.maxInstitutions ?? 1;
      const maxCampuses = fallbackPlan?.maxCampuses ?? 3;
      const maxStudents = fallbackPlan?.maxStudents ?? 1000;

      const [institutionsUsed, campusesUsed, studentsUsed, staffUsersUsed, parentAccountsCount] =
        await Promise.all([
          tx.institution.count({ where: { tenantId } }),
          tx.campus.count({ where: { tenantId } }),
          tx.student.count({ where: { tenantId, status: { not: 'WITHDRAWN' } } }),
          tx.membership.count({
            where: {
              tenantId,
              status: 'ACTIVE',
              membershipRoles: {
                none: { role: { code: { in: ['PARENT', 'GUARDIAN', 'STUDENT'] } } },
              },
            },
          }),
          tx.membership.count({
            where: {
              tenantId,
              status: 'ACTIVE',
              membershipRoles: {
                some: { role: { code: { in: ['PARENT', 'GUARDIAN'] } } },
              },
            },
          }),
        ]);

      const pct = (used: number, limit: number) =>
        limit <= 0 ? 100 : Math.min(999, Math.round((used / limit) * 100));

      const instPct = pct(institutionsUsed, maxInstitutions);
      const campPct = pct(campusesUsed, maxCampuses);
      const studPct = pct(studentsUsed, maxStudents);

      const warnings: string[] = [];
      if (institutionsUsed >= maxInstitutions) {
        warnings.push(`Institution limit reached (${institutionsUsed}/${maxInstitutions}).`);
      } else if (instPct >= 80) {
        warnings.push(`Institution usage at ${instPct}% (${institutionsUsed}/${maxInstitutions}).`);
      }
      if (campusesUsed >= maxCampuses) {
        warnings.push(`Campus limit reached (${campusesUsed}/${maxCampuses}).`);
      }
      if (studentsUsed >= maxStudents) {
        warnings.push(`Student quota reached (${studentsUsed}/${maxStudents}). Upgrade plan to enrol more learners.`);
      } else if (studPct >= 80) {
        warnings.push(`Student usage at ${studPct}% (${studentsUsed}/${maxStudents}).`);
      }

      return {
        tenantId: tenant.id,
        tenantName: tenant.name,
        planCode: fallbackPlan?.code ?? 'STARTER',
        planName: fallbackPlan?.name ?? 'Starter Plan',
        subscriptionStatus: subscription?.status ?? 'TRIALING',
        usage: {
          institutions: { used: institutionsUsed, limit: maxInstitutions, percent: instPct },
          campuses: { used: campusesUsed, limit: maxCampuses, percent: campPct },
          students: { used: studentsUsed, limit: maxStudents, percent: studPct },
          staffUsers: { used: staffUsersUsed, limit: null, percent: 0 },
          parentAccounts: { used: parentAccountsCount, limit: 'UNLIMITED', note: 'Parent accounts never count towards staff quotas' },
        },
        isWithinLimits:
          institutionsUsed <= maxInstitutions &&
          campusesUsed <= maxCampuses &&
          studentsUsed <= maxStudents &&
          subscription?.status !== SubscriptionStatus.CANCELLED &&
          subscription?.status !== SubscriptionStatus.EXPIRED,
        warnings,
      };
    });
  }

  /**
   * Hard SaaS usage quota enforcement called before creating Students, Institutions, or Campuses.
   */
  async assertWithinQuota(
    tenantId: string,
    resource: 'STUDENT' | 'INSTITUTION' | 'CAMPUS',
    incomingCount = 1,
  ): Promise<void> {
    await this.prisma.withPlatformContext(async (tx) => {
      const subscription = await tx.subscription.findFirst({
        where: { tenantId },
        include: { plan: true },
        orderBy: { createdAt: 'desc' },
      });
      if (!subscription) return; // Unassigned legacy tenant allowed during bootstrap

      if (
        subscription.status === SubscriptionStatus.CANCELLED ||
        subscription.status === SubscriptionStatus.EXPIRED
      ) {
        throw new ForbiddenException(
          `Subscription is ${subscription.status}. Renew your ZAMEDU subscription to continue adding records.`,
        );
      }

      if (resource === 'STUDENT') {
        const used = await tx.student.count({
          where: { tenantId, status: { not: 'WITHDRAWN' } },
        });
        if (used + incomingCount > subscription.plan.maxStudents) {
          throw new ForbiddenException(
            `SaaS plan quota exceeded: "${subscription.plan.name}" allows up to ${subscription.plan.maxStudents} active students (currently ${used}). Upgrade your subscription plan to continue.`,
          );
        }
      } else if (resource === 'INSTITUTION') {
        const used = await tx.institution.count({ where: { tenantId } });
        if (used + incomingCount > subscription.plan.maxInstitutions) {
          throw new ForbiddenException(
            `SaaS plan quota exceeded: "${subscription.plan.name}" allows up to ${subscription.plan.maxInstitutions} institution(s). Upgrade your subscription plan to add more institutions.`,
          );
        }
      } else if (resource === 'CAMPUS') {
        const used = await tx.campus.count({ where: { tenantId } });
        if (used + incomingCount > subscription.plan.maxCampuses) {
          throw new ForbiddenException(
            `SaaS plan quota exceeded: "${subscription.plan.name}" allows up to ${subscription.plan.maxCampuses} campus(es). Upgrade your subscription plan to add more campuses.`,
          );
        }
      }
    });
  }

  async assignPlan(
    dto: AssignTenantPlanDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const isPlatformMgr =
      ctx.isPlatformScope || ctx.permissions.has(PERMISSIONS.PLATFORM_PLANS_MANAGE);
    if (!isPlatformMgr && dto.tenantId !== ctx.tenantId) {
      throw new ForbiddenException('Cannot modify another tenant subscription');
    }

    return this.prisma.withPlatformContext(async (tx) => {
      const [tenant, plan] = await Promise.all([
        tx.tenant.findUnique({ where: { id: dto.tenantId } }),
        tx.plan.findUnique({ where: { code: dto.planCode.trim().toUpperCase() } }),
      ]);
      if (!tenant) throw new NotFoundException('Tenant not found');
      if (!plan) throw new NotFoundException(`Subscription plan "${dto.planCode}" not found`);

      const existing = await tx.subscription.findFirst({
        where: { tenantId: tenant.id },
        orderBy: { createdAt: 'desc' },
      });

      const periodEnd = new Date();
      periodEnd.setFullYear(periodEnd.getFullYear() + 1);

      const saved = existing
        ? await tx.subscription.update({
            where: { id: existing.id },
            data: {
              planId: plan.id,
              status: dto.status ?? SubscriptionStatus.ACTIVE,
              currentPeriodStart: new Date(),
              currentPeriodEnd: periodEnd,
            },
            include: { plan: true, tenant: { select: { id: true, name: true, slug: true, status: true } } },
          })
        : await tx.subscription.create({
            data: {
              tenantId: tenant.id,
              planId: plan.id,
              status: dto.status ?? SubscriptionStatus.ACTIVE,
              currentPeriodStart: new Date(),
              currentPeriodEnd: periodEnd,
            },
            include: { plan: true, tenant: { select: { id: true, name: true, slug: true, status: true } } },
          });

      await this.auditLogs.record(
        {
          tenantId: tenant.id,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'SUBSCRIPTION.UPDATED',
          resourceType: 'Subscription',
          resourceId: saved.id,
          metadata: { planCode: plan.code, status: saved.status },
        },
        tx,
      );

      return saved;
    });
  }
}
