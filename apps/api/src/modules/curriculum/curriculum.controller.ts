import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { CurriculumService } from './curriculum.service';
import {
  CreateCourseDto,
  CreateCurriculumDto,
  CreateCurriculumVersionDto,
  CreateProgramDto,
} from './dto/curriculum.dto';

@ApiTags('Curriculum & Programmes')
@ApiBearerAuth()
@Controller('curriculum')
export class CurriculumController {
  constructor(private readonly curriculumService: CurriculumService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.INSTITUTION_READ)
  listCurricula(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.curriculumService.listCurricula(ctx, institutionId);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ACADEMICS_MANAGE)
  createCurriculum(
    @Body() dto: CreateCurriculumDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.curriculumService.createCurriculum(dto, ctx, actor);
  }

  @Post(':id/versions')
  @RequirePermissions(PERMISSIONS.ACADEMICS_MANAGE)
  createVersion(
    @Param('id', ParseUUIDPipe) curriculumId: string,
    @Body() dto: CreateCurriculumVersionDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.curriculumService.createVersion(curriculumId, dto, ctx, actor);
  }

  @Get('programs')
  @RequirePermissions(PERMISSIONS.INSTITUTION_READ)
  listPrograms(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.curriculumService.listPrograms(ctx, institutionId);
  }

  @Post('programs')
  @RequirePermissions(PERMISSIONS.ACADEMICS_MANAGE)
  createProgram(
    @Body() dto: CreateProgramDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.curriculumService.createProgram(dto, ctx, actor);
  }

  @Post('programs/:id/courses')
  @RequirePermissions(PERMISSIONS.ACADEMICS_MANAGE)
  createCourse(
    @Param('id', ParseUUIDPipe) programId: string,
    @Body() dto: CreateCourseDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.curriculumService.createCourse(programId, dto, ctx, actor);
  }
}
