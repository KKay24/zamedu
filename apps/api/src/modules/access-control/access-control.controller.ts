import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { AccessControlService } from './access-control.service';
import { CreateRoleDto, UpdateRolePermissionsDto } from './dto/access-control.dto';

@ApiTags('Access Control')
@ApiBearerAuth()
@Controller('access-control')
export class AccessControlController {
  constructor(private readonly accessControlService: AccessControlService) {}

  @Get('permissions')
  @RequirePermissions(PERMISSIONS.PERMISSION_READ)
  listPermissions(@TenantCtx() ctx: VerifiedTenantContext) {
    return this.accessControlService.listPermissions(ctx);
  }

  @Get('roles')
  @RequirePermissions(PERMISSIONS.ROLE_READ)
  listRoles(@TenantCtx() ctx: VerifiedTenantContext, @Query('tenantId') tenantId?: string) {
    return this.accessControlService.listRoles(ctx, ctx.isPlatformScope ? tenantId : undefined);
  }

  @Post('roles')
  @RequirePermissions(PERMISSIONS.ROLE_MANAGE)
  createRole(
    @Body() dto: CreateRoleDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.accessControlService.createRole(dto, ctx, actor);
  }

  @Put('roles/:id/permissions')
  @RequirePermissions(PERMISSIONS.ROLE_MANAGE)
  updateRolePermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRolePermissionsDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.accessControlService.updateRolePermissions(id, dto, ctx, actor);
  }
}
