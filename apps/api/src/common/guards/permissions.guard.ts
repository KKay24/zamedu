import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ANY_PERMISSIONS_KEY,
  IS_PUBLIC_KEY,
  PERMISSIONS_KEY,
  PLATFORM_ONLY_KEY,
} from '../decorators/permissions.decorator';
import { AuthenticatedRequest } from '../types/request-context';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;
    const tenantContext = request.tenantContext;

    if (!user || !tenantContext) {
      throw new ForbiddenException('Missing security context');
    }

    const platformOnly = this.reflector.getAllAndOverride<boolean>(PLATFORM_ONLY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (platformOnly && !user.isPlatformAdmin) {
      throw new ForbiddenException('Platform administrator privileges required');
    }

    const requiredPermissions =
      this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];

    const anyPermissions =
      this.reflector.getAllAndOverride<string[]>(ANY_PERMISSIONS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];

    const granted = tenantContext.permissions;

    if (requiredPermissions.length > 0) {
      const hasAll = requiredPermissions.every((perm) => granted.has(perm));
      if (!hasAll) {
        const missing = requiredPermissions.filter((perm) => !granted.has(perm));
        throw new ForbiddenException(`Missing required permission(s): ${missing.join(', ')}`);
      }
    }

    if (anyPermissions.length > 0) {
      const hasAny = anyPermissions.some((perm) => granted.has(perm));
      if (!hasAny) {
        throw new ForbiddenException(
          `Missing at least one required permission: ${anyPermissions.join(', ')}`,
        );
      }
    }

    return true;
  }
}
