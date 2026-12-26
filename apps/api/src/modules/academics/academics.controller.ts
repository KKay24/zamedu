import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { AcademicsService } from './academics.service';
import {
  CreateAcademicYearDto,
  CreateClassGroupDto,
  CreateEducationLevelDto,
  CreateGradeLevelDto,
  CreateStreamDto,
  CreateSubjectDto,
  CreateTermDto,
} from './dto/academics.dto';

@ApiTags('Academics')
@ApiBearerAuth()
@Controller('academics')
export class AcademicsController {
  constructor(private readonly academicsService: AcademicsService) {}

  @Get('years')
  @RequirePermissions(PERMISSIONS.INSTITUTION_READ)
  listYears(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.academicsService.listAcademicYears(ctx, institutionId);
  }

  @Post('years')
  @RequirePermissions(PERMISSIONS.ACADEMICS_MANAGE)
  createYear(
    @Body() dto: CreateAcademicYearDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicsService.createAcademicYear(dto, ctx, actor);
  }

  @Post('years/:id/terms')
  @RequirePermissions(PERMISSIONS.ACADEMICS_MANAGE)
  createTerm(
    @Param('id', ParseUUIDPipe) academicYearId: string,
    @Body() dto: CreateTermDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicsService.createTerm(academicYearId, dto, ctx, actor);
  }

  @Get('education-levels')
  @RequirePermissions(PERMISSIONS.INSTITUTION_READ)
  listEducationLevels(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.academicsService.listEducationLevels(ctx, institutionId);
  }

  @Post('education-levels')
  @RequirePermissions(PERMISSIONS.ACADEMICS_MANAGE)
  createEducationLevel(
    @Body() dto: CreateEducationLevelDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicsService.createEducationLevel(dto, ctx, actor);
  }

  @Post('grade-levels')
  @RequirePermissions(PERMISSIONS.ACADEMICS_MANAGE)
  createGradeLevel(
    @Body() dto: CreateGradeLevelDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicsService.createGradeLevel(dto, ctx, actor);
  }

  @Get('classes')
  @RequirePermissions(PERMISSIONS.INSTITUTION_READ)
  listClasses(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('academicYearId') academicYearId?: string,
    @Query('gradeLevelId') gradeLevelId?: string,
  ) {
    return this.academicsService.listClassGroups(ctx, {
      institutionId,
      academicYearId,
      gradeLevelId,
    });
  }

  @Post('classes')
  @RequirePermissions(PERMISSIONS.ACADEMICS_MANAGE)
  createClass(
    @Body() dto: CreateClassGroupDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicsService.createClassGroup(dto, ctx, actor);
  }

  @Post('classes/:id/streams')
  @RequirePermissions(PERMISSIONS.ACADEMICS_MANAGE)
  createStream(
    @Param('id', ParseUUIDPipe) classGroupId: string,
    @Body() dto: CreateStreamDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicsService.createStream(classGroupId, dto, ctx, actor);
  }

  @Get('subjects')
  @RequirePermissions(PERMISSIONS.INSTITUTION_READ)
  listSubjects(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.academicsService.listSubjects(ctx, institutionId);
  }

  @Post('subjects')
  @RequirePermissions(PERMISSIONS.ACADEMICS_MANAGE)
  createSubject(
    @Body() dto: CreateSubjectDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.academicsService.createSubject(dto, ctx, actor);
  }
}
