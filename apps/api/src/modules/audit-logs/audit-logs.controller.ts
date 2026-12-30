import { Controller, ForbiddenException, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@zamedu/types';
import { TenantCtx } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { VerifiedTenantContext } from '../../common/types/request-context';
import { AuditLogsService } from './audit-logs.service';

@ApiTags('Audit Logs')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.AUDIT_READ)
  findAll(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('action') action?: string,
    @Query('tenantId') filterTenantId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    if (!ctx.isPlatformScope) {
      throw new ForbiddenException('Audit logs are restricted to ZAMEDU platform administrators.');
    }
    return this.auditLogsService.findAll({
      tenantId: ctx.tenantId,
      isPlatformScope: ctx.isPlatformScope,
      filterTenantId: ctx.isPlatformScope ? filterTenantId : undefined,
      action,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 25,
    });
  }
}
