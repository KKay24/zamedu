import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InstitutionType } from '@prisma/client';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import {
  CreateInstitutionDto,
  OnboardInstitutionDto,
  UpdateInstitutionDto,
} from './dto/institutions.dto';
import { InstitutionsService } from './institutions.service';

@ApiTags('Institutions')
@ApiBearerAuth()
@Controller('institutions')
export class InstitutionsController {
  constructor(private readonly institutionsService: InstitutionsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.INSTITUTION_READ)
  findAll(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('search') search?: string,
    @Query('tenantId') tenantId?: string,
    @Query('type') type?: InstitutionType,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.institutionsService.findAll(ctx, {
      search,
      tenantId: ctx.isPlatformScope ? tenantId : undefined,
      type,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.INSTITUTION_READ)
  findOne(@Param('id', ParseUUIDPipe) id: string, @TenantCtx() ctx: VerifiedTenantContext) {
    return this.institutionsService.findOne(id, ctx);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.INSTITUTION_CREATE)
  create(
    @Body() dto: CreateInstitutionDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    if (!ctx.isPlatformScope) {
      throw new ForbiddenException('Institution creation is managed exclusively by ZAMEDU.');
    }
    return this.institutionsService.create(dto, ctx, actor);
  }

  @Post('onboard')
  @RequirePermissions(PERMISSIONS.INSTITUTION_ONBOARD)
  onboard(
    @Body() dto: OnboardInstitutionDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    if (!ctx.isPlatformScope) {
      throw new ForbiddenException('Institution onboarding is managed exclusively by ZAMEDU.');
    }
    return this.institutionsService.onboard(dto, ctx, actor);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.INSTITUTION_UPDATE)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInstitutionDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.institutionsService.update(id, dto, ctx, actor);
  }
}
