import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TenantStatus } from '@prisma/client';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { PlatformOnly, RequireAnyPermission, RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { CreateTenantDto, UpdateTenantDto } from './dto/tenants.dto';
import { TenantsService } from './tenants.service';

@ApiTags('Tenants')
@ApiBearerAuth()
@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Get('platform/overview')
  @PlatformOnly()
  @RequirePermissions(PERMISSIONS.PLATFORM_DASHBOARD_VIEW)
  getPlatformOverview() {
    return this.tenantsService.getPlatformOverview();
  }

  @Get('dashboard/institution')
  @RequireAnyPermission(
    PERMISSIONS.TENANT_READ,
    PERMISSIONS.INSTITUTION_READ,
    PERMISSIONS.ACADEMICS_MANAGE,
    PERMISSIONS.FINANCE_READ,
    PERMISSIONS.ADMISSIONS_MANAGE,
  )
  getInstitutionDashboard(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.tenantsService.getInstitutionDashboard(ctx, institutionId);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.TENANT_READ)
  findAll(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('search') search?: string,
    @Query('status') status?: TenantStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.tenantsService.findAll(ctx, {
      search,
      status,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.TENANT_READ)
  findOne(@Param('id', ParseUUIDPipe) id: string, @TenantCtx() ctx: VerifiedTenantContext) {
    return this.tenantsService.findOne(id, ctx);
  }

  @Post()
  @PlatformOnly()
  @RequirePermissions(PERMISSIONS.PLATFORM_TENANTS_WRITE)
  create(@Body() dto: CreateTenantDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.tenantsService.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.TENANT_UPDATE)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTenantDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.tenantsService.update(id, dto, ctx, actor);
  }
}
