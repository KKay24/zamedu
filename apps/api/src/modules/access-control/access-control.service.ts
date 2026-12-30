import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { RoleScope } from '@prisma/client';
import { PERMISSIONS } from '@zamedu/types';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CreateRoleDto, UpdateRolePermissionsDto } from './dto/access-control.dto';

const PLATFORM_ONLY_PERMISSION_CODES = new Set<string>([
  PERMISSIONS.INSTITUTION_CREATE,
  PERMISSIONS.INSTITUTION_ONBOARD,
  PERMISSIONS.CAMPUS_CREATE,
  PERMISSIONS.AUDIT_READ,
  PERMISSIONS.SUBSCRIPTIONS_MANAGE,
  PERMISSIONS.INTEGRATIONS_MANAGE,
]);

function isPlatformOnlyPermission(code: string): boolean {
  return code.startsWith('platform.') || PLATFORM_ONLY_PERMISSION_CODES.has(code);
}

@Injectable()
export class AccessControlService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async listPermissions(ctx?: VerifiedTenantContext) {
    const all = await this.prisma.withPlatformContext((tx) =>
      tx.permission.findMany({
        orderBy: [{ module: 'asc' }, { code: 'asc' }],
      }),
    );
    if (ctx && !ctx.isPlatformScope) {
      return all.filter((p) => !isPlatformOnlyPermission(p.code));
    }
    return all;
  }

  private assertAllowedPermissionCodes(codes: string[], ctx: VerifiedTenantContext) {
    if (ctx.isPlatformScope) return;
    const forbidden = codes.filter((c) => isPlatformOnlyPermission(c));
    if (forbidden.length > 0) {
      throw new ForbiddenException(
        `You are not authorised to assign platform-only permissions: ${forbidden.join(', ')}`,
      );
    }
  }

  async listRoles(ctx: VerifiedTenantContext, filterTenantId?: string) {
    if (ctx.isPlatformScope && !ctx.tenantId) {
      const roles = await this.prisma.withPlatformContext((tx) =>
        tx.role.findMany({
          where: filterTenantId
            ? { OR: [{ tenantId: null }, { tenantId: filterTenantId }] }
            : undefined,
          orderBy: [{ isSystem: 'desc' }, { scope: 'asc' }, { name: 'asc' }],
          include: {
            rolePermissions: { include: { permission: true } },
          },
        }),
      );
      return roles.map((r) => this.serializeRole(r));
    }

    if (!ctx.tenantId) {
      throw new ForbiddenException('Active tenant context required');
    }

    const roles = await this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.role.findMany({
        where: {
          OR: [{ tenantId: null, scope: { not: RoleScope.PLATFORM } }, { tenantId: ctx.tenantId }],
        },
        orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
        include: {
          rolePermissions: { include: { permission: true } },
        },
      }),
    );

    return roles.map((r) => this.serializeRole(r));
  }

  async createRole(dto: CreateRoleDto, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    const scope = dto.scope ?? RoleScope.INSTITUTION;
    if (scope === RoleScope.PLATFORM && !ctx.isPlatformScope) {
      throw new ForbiddenException('Only platform administrators may create platform roles');
    }

    const tenantId = scope === RoleScope.PLATFORM ? null : ctx.tenantId;
    if (scope !== RoleScope.PLATFORM && !tenantId && !ctx.isPlatformScope) {
      throw new BadRequestException('Tenant context is required to create a custom role');
    }

    const runner = tenantId
      ? <T>(fn: any) => this.prisma.withTenantContext<T>(tenantId, fn)
      : <T>(fn: any) => this.prisma.withPlatformContext<T>(fn);

    return runner(async (tx: any) => {
      const existing = await tx.role.findFirst({
        where: { tenantId, code: dto.code },
      });
      if (existing) {
        throw new ConflictException(`Role code "${dto.code}" already exists`);
      }

      const role = await tx.role.create({
        data: {
          tenantId,
          code: dto.code,
          name: dto.name.trim(),
          description: dto.description || null,
          scope,
          isSystem: false,
        },
      });

      if (dto.permissionCodes && dto.permissionCodes.length > 0) {
        const uniqueCodes = Array.from(new Set(dto.permissionCodes));
        this.assertAllowedPermissionCodes(uniqueCodes, ctx);
        const permissions = await tx.permission.findMany({
          where: { code: { in: uniqueCodes } },
        });
        if (permissions.length !== uniqueCodes.length) {
          const found = new Set(permissions.map((p: any) => p.code));
          const missing = uniqueCodes.filter((c) => !found.has(c));
          throw new BadRequestException(`Unknown permission code(s): ${missing.join(', ')}`);
        }
        for (const perm of permissions) {
          await tx.rolePermission.create({
            data: { roleId: role.id, permissionId: perm.id },
          });
        }
      }

      await this.auditLogs.record(
        {
          tenantId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'ROLE.CREATED',
          resourceType: 'Role',
          resourceId: role.id,
          metadata: { code: role.code, scope: role.scope, permissionCodes: dto.permissionCodes ?? [] },
        },
        tx,
      );

      const hydrated = await tx.role.findUniqueOrThrow({
        where: { id: role.id },
        include: { rolePermissions: { include: { permission: true } } },
      });
      return this.serializeRole(hydrated);
    });
  }

  async updateRolePermissions(
    roleId: string,
    dto: UpdateRolePermissionsDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const runner = ctx.isPlatformScope
      ? <T>(fn: any) => this.prisma.withPlatformContext<T>(fn)
      : <T>(fn: any) => this.prisma.withTenantContext<T>(ctx.tenantId!, fn);

    return runner(async (tx: any) => {
      const role = await tx.role.findUnique({ where: { id: roleId } });
      if (!role) {
        throw new NotFoundException('Role not found');
      }

      if (role.isSystem && !ctx.isPlatformScope) {
        throw new ForbiddenException(
          'System role templates can only be modified by platform administrators. Create a custom tenant role instead.',
        );
      }

      if (!ctx.isPlatformScope && role.tenantId !== ctx.tenantId) {
        throw new ForbiddenException('Cannot modify roles belonging to another tenant');
      }

      const uniqueCodes = Array.from(new Set(dto.permissionCodes));
      this.assertAllowedPermissionCodes(uniqueCodes, ctx);

      const permissions = await tx.permission.findMany({
        where: { code: { in: uniqueCodes } },
      });
      if (permissions.length !== uniqueCodes.length) {
        const found = new Set(permissions.map((p: any) => p.code));
        const missing = uniqueCodes.filter((c) => !found.has(c));
        throw new BadRequestException(`Unknown permission code(s): ${missing.join(', ')}`);
      }

      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      for (const perm of permissions) {
        await tx.rolePermission.create({
          data: { roleId: role.id, permissionId: perm.id },
        });
      }

      await this.auditLogs.record(
        {
          tenantId: role.tenantId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'ROLE.PERMISSIONS_UPDATED',
          resourceType: 'Role',
          resourceId: role.id,
          metadata: { roleCode: role.code, permissionCodes: permissions.map((p: any) => p.code) },
        },
        tx,
      );

      const hydrated = await tx.role.findUniqueOrThrow({
        where: { id: role.id },
        include: { rolePermissions: { include: { permission: true } } },
      });
      return this.serializeRole(hydrated);
    });
  }

  private serializeRole(role: any) {
    return {
      id: role.id,
      tenantId: role.tenantId,
      code: role.code,
      name: role.name,
      description: role.description,
      scope: role.scope,
      isSystem: role.isSystem,
      createdAt: role.createdAt,
      permissions: role.rolePermissions.map((rp: any) => rp.permission),
    };
  }
}
