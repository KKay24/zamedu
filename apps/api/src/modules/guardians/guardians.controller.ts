import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { CreateGuardianDto } from './dto/guardians.dto';
import { GuardiansService } from './guardians.service';

@ApiTags('Guardians')
@ApiBearerAuth()
@Controller('guardians')
export class GuardiansController {
  constructor(private readonly guardiansService: GuardiansService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.GUARDIAN_READ)
  findAll(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('search') search?: string,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.guardiansService.findAll(ctx, { search, institutionId });
  }

  @Post()
  @RequirePermissions(PERMISSIONS.GUARDIAN_WRITE)
  create(
    @Body() dto: CreateGuardianDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.guardiansService.create(dto, ctx, actor);
  }
}
