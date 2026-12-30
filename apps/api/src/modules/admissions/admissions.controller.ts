import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AdmissionStatus } from '@prisma/client';
import { Response } from 'express';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { Public, RequireAnyPermission } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { AdmissionsService } from './admissions.service';
import {
  ConvertAdmissionDto,
  CreateAdmissionApplicationDto,
  CreateAdmissionFormVersionDto,
  CreateAdmissionOfferDto,
  CreateAdmissionReviewDto,
  RespondAdmissionOfferDto,
  ReviewAdmissionDto,
  UpdateAdmissionDraftDto,
} from './dto/admissions.dto';

@ApiTags('Admissions')
@ApiBearerAuth()
@Controller('admissions')
export class AdmissionsController {
  constructor(private readonly admissionsService: AdmissionsService) {}

  // Public rate-limited online admission metadata & submission
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Get('public/:institutionSlug')
  getPublicInfo(@Param('institutionSlug') institutionSlug: string) {
    return this.admissionsService.getPublicInstitutionInfo(institutionSlug);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('public/:institutionSlug')
  submitPublic(
    @Param('institutionSlug') institutionSlug: string,
    @Body() dto: CreateAdmissionApplicationDto,
  ) {
    return this.admissionsService.createPublic(institutionSlug, dto);
  }

  // Versioned admission form definitions
  @Get('form-versions')
  @RequireAnyPermission(
    PERMISSIONS.ADMISSIONS_MANAGE,
    PERMISSIONS.ADMISSIONS_APPLICATION_VIEW,
    PERMISSIONS.STUDENTS_REGISTRATION_CONFIGURE,
  )
  listFormVersions(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('educationLevelCode') educationLevelCode?: string,
  ) {
    return this.admissionsService.listFormVersions(ctx, { institutionId, educationLevelCode });
  }

  @Post('form-versions')
  @RequireAnyPermission(PERMISSIONS.ADMISSIONS_MANAGE, PERMISSIONS.STUDENTS_REGISTRATION_CONFIGURE)
  createFormVersion(
    @Body() dto: CreateAdmissionFormVersionDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.admissionsService.createFormVersion(dto, ctx, actor);
  }

  @Post('form-versions/:id/publish')
  @RequireAnyPermission(PERMISSIONS.ADMISSIONS_MANAGE, PERMISSIONS.STUDENTS_REGISTRATION_CONFIGURE)
  publishFormVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.admissionsService.publishFormVersion(id, ctx, actor);
  }

  @Get()
  @RequireAnyPermission(PERMISSIONS.ADMISSIONS_MANAGE, PERMISSIONS.ADMISSIONS_APPLICATION_VIEW)
  findAll(
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
    @Query('search') search?: string,
    @Query('status') status?: AdmissionStatus,
    @Query('institutionId') institutionId?: string,
    @Query('campusId') campusId?: string,
    @Query('educationLevelId') educationLevelId?: string,
    @Query('programId') programId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.admissionsService.findAll(
      ctx,
      {
        search,
        status,
        institutionId,
        campusId,
        educationLevelId,
        programId,
        page: page ? Number(page) : 1,
        limit: limit ? Number(limit) : 20,
      },
      actor,
    );
  }

  @Get(':id')
  @RequireAnyPermission(PERMISSIONS.ADMISSIONS_MANAGE, PERMISSIONS.ADMISSIONS_APPLICATION_VIEW)
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.admissionsService.findOne(id, ctx, actor);
  }

  @Post()
  @RequireAnyPermission(PERMISSIONS.ADMISSIONS_MANAGE, PERMISSIONS.ADMISSIONS_APPLICATION_CREATE)
  create(
    @Body() dto: CreateAdmissionApplicationDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.admissionsService.create(dto, ctx, actor);
  }

  @Patch(':id')
  @RequireAnyPermission(
    PERMISSIONS.ADMISSIONS_MANAGE,
    PERMISSIONS.ADMISSIONS_APPLICATION_CREATE,
    PERMISSIONS.ADMISSIONS_APPLICATION_REVIEW,
  )
  updateDraft(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAdmissionDraftDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.admissionsService.updateDraft(id, dto, ctx, actor);
  }

  @Post(':id/submit')
  @RequireAnyPermission(PERMISSIONS.ADMISSIONS_MANAGE, PERMISSIONS.ADMISSIONS_APPLICATION_CREATE)
  submitDraft(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.admissionsService.submitDraft(id, ctx, actor);
  }

  @Post(':id/reviews')
  @RequireAnyPermission(PERMISSIONS.ADMISSIONS_MANAGE, PERMISSIONS.ADMISSIONS_APPLICATION_REVIEW)
  addReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateAdmissionReviewDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.admissionsService.addReview(id, dto, ctx, actor);
  }

  @Patch(':id/review')
  @RequireAnyPermission(
    PERMISSIONS.ADMISSIONS_MANAGE,
    PERMISSIONS.ADMISSIONS_APPLICATION_REVIEW,
    PERMISSIONS.ADMISSIONS_APPLICATION_APPROVE,
    PERMISSIONS.ADMISSIONS_APPLICATION_REJECT,
  )
  review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewAdmissionDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.admissionsService.review(id, dto, ctx, actor);
  }

  @Post(':id/decision')
  @RequireAnyPermission(
    PERMISSIONS.ADMISSIONS_MANAGE,
    PERMISSIONS.ADMISSIONS_APPLICATION_APPROVE,
    PERMISSIONS.ADMISSIONS_APPLICATION_REJECT,
    PERMISSIONS.ADMISSIONS_APPLICATION_REVIEW,
  )
  decision(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewAdmissionDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.admissionsService.review(id, dto, ctx, actor);
  }

  @Post(':id/offers')
  @RequireAnyPermission(PERMISSIONS.ADMISSIONS_MANAGE, PERMISSIONS.ADMISSIONS_APPLICATION_APPROVE)
  issueOffer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateAdmissionOfferDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.admissionsService.issueOffer(id, dto, ctx, actor);
  }

  @Post(':id/offers/:offerId/respond')
  @RequireAnyPermission(
    PERMISSIONS.ADMISSIONS_MANAGE,
    PERMISSIONS.ADMISSIONS_APPLICATION_APPROVE,
    PERMISSIONS.ADMISSIONS_APPLICATION_CREATE,
  )
  respondToOffer(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('offerId', ParseUUIDPipe) offerId: string,
    @Body() dto: RespondAdmissionOfferDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.admissionsService.respondToOffer(id, offerId, dto, ctx, actor);
  }

  @Get(':id/offers/:offerId/pdf')
  @RequireAnyPermission(PERMISSIONS.ADMISSIONS_MANAGE, PERMISSIONS.ADMISSIONS_APPLICATION_VIEW)
  async downloadOfferPdf(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('offerId', ParseUUIDPipe) offerId: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.admissionsService.renderOfferLetterPdf(id, offerId, ctx);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Post(':id/convert')
  @RequireAnyPermission(PERMISSIONS.ADMISSIONS_MANAGE, PERMISSIONS.STUDENTS_REGISTRATION_APPROVE)
  convert(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConvertAdmissionDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.admissionsService.convertToStudent(id, dto, ctx, actor);
  }
}
