import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { AssessmentsService } from './assessments.service';
import {
  CreateAssessmentDto,
  CreateGradingScaleDto,
  SubmitMarksDto,
  TransitionAssessmentStatusDto,
} from './dto/assessments.dto';

@ApiTags('Assessments & Grading')
@ApiBearerAuth()
@Controller('assessments')
export class AssessmentsController {
  constructor(private readonly assessmentsService: AssessmentsService) {}

  @Get('grading-scales')
  @RequirePermissions(PERMISSIONS.ASSESSMENTS_MANAGE)
  listScales(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.assessmentsService.listGradingScales(ctx, institutionId);
  }

  @Post('grading-scales')
  @RequirePermissions(PERMISSIONS.ASSESSMENTS_MANAGE)
  createScale(
    @Body() dto: CreateGradingScaleDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assessmentsService.createGradingScale(dto, ctx, actor);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.ASSESSMENTS_MANAGE)
  listAssessments(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('termId') termId?: string,
    @Query('classGroupId') classGroupId?: string,
  ) {
    return this.assessmentsService.listAssessments(ctx, { institutionId, termId, classGroupId });
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.ASSESSMENTS_MANAGE)
  getAssessment(@Param('id', ParseUUIDPipe) id: string, @TenantCtx() ctx: VerifiedTenantContext) {
    return this.assessmentsService.getAssessment(id, ctx);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ASSESSMENTS_MANAGE)
  createAssessment(
    @Body() dto: CreateAssessmentDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assessmentsService.createAssessment(dto, ctx, actor);
  }

  @Post(':id/marks')
  @RequirePermissions(PERMISSIONS.ASSESSMENTS_MANAGE)
  submitMarks(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitMarksDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assessmentsService.submitMarks(id, dto, ctx, actor);
  }

  @Patch(':id/status')
  @RequirePermissions(PERMISSIONS.ASSESSMENTS_APPROVE)
  transitionStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionAssessmentStatusDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assessmentsService.transitionStatus(id, dto, ctx, actor);
  }
}
