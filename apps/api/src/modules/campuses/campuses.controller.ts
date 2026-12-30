import { Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { CampusesService } from './campuses.service';
import { CreateCampusDto, UpdateCampusDto } from './dto/campuses.dto';

@ApiTags('Campuses')
@ApiBearerAuth()
@Controller('campuses')
export class CampusesController {
  constructor(private readonly campusesService: CampusesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.CAMPUS_READ)
  findAll(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.campusesService.findAll(ctx, institutionId);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.CAMPUS_CREATE)
  create(
    @Body() dto: CreateCampusDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    if (!ctx.isPlatformScope) {
      throw new ForbiddenException('Campus onboarding is managed exclusively by ZAMEDU.');
    }
    return this.campusesService.create(dto, ctx, actor);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.CAMPUS_UPDATE)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCampusDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campusesService.update(id, dto, ctx, actor);
  }
}
