import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { MembershipStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { IS_PUBLIC_KEY, SKIP_TENANT_REQUIRED_KEY } from '../decorators/permissions.decorator';
import { AuthenticatedRequest } from '../types/request-context';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class TenantContextGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;
    if (!user) {
      return false;
    }

    const rawTenantId = this.readHeader(request.headers['x-tenant-id']);
    const rawInstitutionId = this.readHeader(request.headers['x-institution-id']);

    if (rawTenantId && !UUID_REGEX.test(rawTenantId)) {
      throw new BadRequestException('Invalid X-Tenant-Id header format');
    }
    if (rawInstitutionId && !UUID_REGEX.test(rawInstitutionId)) {
      throw new BadRequestException('Invalid X-Institution-Id header format');
    }

    const skipTenantRequired = this.reflector.getAllAndOverride<boolean>(
      SKIP_TENANT_REQUIRED_KEY,
      [context.getHandler(), context.getClass()],
    );

    // 1) Platform administrators may operate at platform scope OR drill into a verified tenant
    if (user.isPlatformAdmin) {
      if (rawTenantId) {
        const tenant = await this.prisma.withPlatformContext((tx) =>
          tx.tenant.findUnique({ where: { id: rawTenantId } }),
        );
        if (!tenant) {
          throw new ForbiddenException('Specified tenant does not exist');
        }
        if (rawInstitutionId) {
          const institution = await this.prisma.withTenantContext(rawTenantId, (tx) =>
            tx.institution.findUnique({ where: { id: rawInstitutionId } }),
          );
          if (!institution || institution.tenantId !== rawTenantId) {
            throw new ForbiddenException(
              'Specified institution does not belong to the selected tenant',
            );
          }
        }
        request.tenantContext = {
          tenantId: rawTenantId,
          institutionId: rawInstitutionId ?? null,
          membershipId: null,
          isPlatformScope: true,
          permissions: new Set(user.platformPermissions),
        };
        return true;
      }

      request.tenantContext = {
        tenantId: null,
        institutionId: null,
        membershipId: null,
        isPlatformScope: true,
        permissions: new Set(user.platformPermissions),
      };
      return true;
    }

    // 2) Standard tenant/institution users: ALWAYS verify membership in PostgreSQL.
    //    Never trust client-supplied X-Tenant-Id or X-Institution-Id headers!
    const memberships = await this.prisma.withPlatformContext((tx) =>
      tx.membership.findMany({
        where: {
          userId: user.id,
          status: MembershipStatus.ACTIVE,
        },
        include: {
          tenant: true,
          membershipRoles: {
            include: {
              role: {
                include: {
                  rolePermissions: {
                    include: { permission: true },
                  },
                },
              },
            },
          },
        },
      }),
    );

    if (memberships.length === 0) {
      if (skipTenantRequired) {
        request.tenantContext = {
          tenantId: null,
          institutionId: null,
          membershipId: null,
          isPlatformScope: false,
          permissions: new Set(),
        };
        return true;
      }
      throw new ForbiddenException('User has no active tenant membership');
    }

    let resolvedTenantId = rawTenantId;
    if (!resolvedTenantId) {
      const distinctTenants = Array.from(new Set(memberships.map((m) => m.tenantId)));
      if (distinctTenants.length === 1) {
        resolvedTenantId = distinctTenants[0];
      } else if (skipTenantRequired) {
        request.tenantContext = {
          tenantId: null,
          institutionId: null,
          membershipId: null,
          isPlatformScope: false,
          permissions: new Set(),
        };
        return true;
      } else {
        throw new BadRequestException(
          'Multiple tenant memberships found. Please specify X-Tenant-Id header.',
        );
      }
    }

    const tenantMemberships = memberships.filter((m) => m.tenantId === resolvedTenantId);
    if (tenantMemberships.length === 0) {
      // Record cross-tenant unauthorized access attempt in audit log
      await this.recordCrossTenantAttempt(user.id, user.email, resolvedTenantId, request);
      throw new ForbiddenException('Access denied: you are not a member of the requested tenant');
    }

    if (tenantMemberships[0].tenant.status === 'SUSPENDED' || tenantMemberships[0].tenant.status === 'ARCHIVED') {
      throw new ForbiddenException('Tenant account is suspended or archived');
    }

    let selectedMembership = tenantMemberships.find((m) => m.institutionId === null) ?? null;

    if (rawInstitutionId) {
      // Verify the institution genuinely belongs to this verified tenant
      const institution = await this.prisma.withTenantContext(resolvedTenantId, (tx) =>
        tx.institution.findUnique({ where: { id: rawInstitutionId } }),
      );
      if (!institution || institution.tenantId !== resolvedTenantId) {
        await this.recordCrossTenantAttempt(user.id, user.email, resolvedTenantId, request);
        throw new ForbiddenException(
          'Access denied: institution does not exist in the active tenant',
        );
      }

      const instMembership = tenantMemberships.find((m) => m.institutionId === rawInstitutionId);
      if (!instMembership && !selectedMembership) {
        throw new ForbiddenException(
          'Access denied: you do not hold an active membership for this institution',
        );
      }
      selectedMembership = instMembership ?? selectedMembership;
    } else if (!selectedMembership) {
      selectedMembership = tenantMemberships[0];
    }

    // Aggregate permissions from applicable memberships (tenant-wide + selected institution)
    const applicableMemberships = tenantMemberships.filter(
      (m) =>
        m.institutionId === null ||
        (selectedMembership?.institutionId && m.institutionId === selectedMembership.institutionId),
    );

    const permissions = new Set<string>();
    for (const membership of applicableMemberships) {
      for (const mr of membership.membershipRoles) {
        for (const rp of mr.role.rolePermissions) {
          permissions.add(rp.permission.code);
        }
      }
    }

    request.tenantContext = {
      tenantId: resolvedTenantId,
      institutionId: rawInstitutionId ?? selectedMembership?.institutionId ?? null,
      membershipId: selectedMembership?.id ?? null,
      isPlatformScope: false,
      permissions,
    };

    return true;
  }

  private readHeader(value: string | string[] | undefined): string | null {
    if (!value) return null;
    const raw = Array.isArray(value) ? value[0] : value;
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private async recordCrossTenantAttempt(
    userId: string,
    email: string,
    attemptedTenantId: string,
    request: AuthenticatedRequest,
  ) {
    try {
      await this.prisma.withPlatformContext((tx) =>
        tx.auditLog.create({
          data: {
            actorUserId: userId,
            actorEmail: email,
            action: 'SECURITY.CROSS_TENANT_ACCESS_BLOCKED',
            resourceType: 'Tenant',
            resourceId: attemptedTenantId,
            ipAddress: request.ip ?? null,
            userAgent: request.headers['user-agent']?.slice(0, 500) ?? null,
            metadata: {
              path: request.originalUrl,
              method: request.method,
              attemptedTenantId,
            },
          },
        }),
      );
    } catch {
      // Never suppress the ForbiddenException if audit logging fails
    }
  }
}
