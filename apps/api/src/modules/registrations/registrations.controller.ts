import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { EnrollmentStatus, RegistrationStatus, RegistrationType } from '@prisma/client';
import { Response } from 'express';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { RequireAnyPermission } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import {
  ApproveRegistrationDto,
  ApproveTransferDto,
  AssessRegistrationFeeDto,
  AssignEnrollmentSubjectsDto,
  AttachRegistrationDocumentDto,
  CancelRegistrationDto,
  CreateAcademicEnrollmentDto,
  CreateCourseOfferingDto,
  CreateRegistrationConfigDto,
  CreateStudentTransferDto,
  FeeOverrideDto,
  InitiateRegistrationDto,
  InitiateReturningRegistrationDto,
  RegisterCourseDto,
  SaveRegistrationDraftDto,
  UpdateEnrollmentStatusDto,
  UpdateStudentNumberingConfigDto,
  VerifyRegistrationDocumentDto,
} from './dto/registrations.dto';
import { RegistrationsService } from './registrations.service';

@ApiTags('Registrations, Enrolments & Transfers')
@ApiBearerAuth()
@Controller()
export class RegistrationsController {
  constructor(private readonly service: RegistrationsService) {}

  // ---------------- CONFIGURATION & NUMBERING ----------------

  @Get('registration-configs')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_REGISTRATION_CONFIGURE,
    PERMISSIONS.STUDENTS_REGISTRATION_VIEW,
    PERMISSIONS.ADMISSIONS_MANAGE,
  )
  listConfigs(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('educationLevelCode') educationLevelCode?: string,
  ) {
    return this.service.listConfigs(ctx, { institutionId, educationLevelCode });
  }

  @Post('registration-configs')
  @RequireAnyPermission(PERMISSIONS.STUDENTS_REGISTRATION_CONFIGURE, PERMISSIONS.ADMISSIONS_MANAGE)
  createConfig(
    @Body() dto: CreateRegistrationConfigDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.createConfig(dto, ctx, actor);
  }

  @Post('registration-configs/:id/publish')
  @RequireAnyPermission(PERMISSIONS.STUDENTS_REGISTRATION_CONFIGURE, PERMISSIONS.ADMISSIONS_MANAGE)
  publishConfig(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.publishConfig(id, ctx, actor);
  }

  @Get('institutions/:id/student-numbering-config')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_NUMBERING_CONFIGURE,
    PERMISSIONS.STUDENTS_REGISTRATION_CONFIGURE,
    PERMISSIONS.INSTITUTION_READ,
  )
  getNumberingConfig(
    @Param('id', ParseUUIDPipe) institutionId: string,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.service.getNumberingConfig(institutionId, ctx);
  }

  @Put('institutions/:id/student-numbering-config')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_NUMBERING_CONFIGURE,
    PERMISSIONS.STUDENTS_REGISTRATION_CONFIGURE,
    PERMISSIONS.INSTITUTION_UPDATE,
  )
  updateNumberingConfig(
    @Param('id', ParseUUIDPipe) institutionId: string,
    @Body() dto: UpdateStudentNumberingConfigDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.updateNumberingConfig(institutionId, dto, ctx, actor);
  }

  // ---------------- STUDENT REGISTRATIONS ----------------

  @Get('registrations')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_REGISTRATION_VIEW,
    PERMISSIONS.ADMISSIONS_MANAGE,
    PERMISSIONS.STUDENT_READ,
  )
  listRegistrations(
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
    @Query('institutionId') institutionId?: string,
    @Query('status') status?: RegistrationStatus,
    @Query('registrationType') registrationType?: RegistrationType,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.listRegistrations(
      ctx,
      {
        institutionId,
        status,
        registrationType,
        search,
        page: page ? Number(page) : 1,
        limit: limit ? Number(limit) : 25,
      },
      actor,
    );
  }

  @Get('registrations/:id')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_REGISTRATION_VIEW,
    PERMISSIONS.ADMISSIONS_MANAGE,
    PERMISSIONS.STUDENT_READ,
  )
  getRegistration(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.getRegistration(id, ctx, actor);
  }

  @Post('registrations')
  @RequireAnyPermission(PERMISSIONS.STUDENTS_REGISTRATION_CREATE, PERMISSIONS.ADMISSIONS_MANAGE)
  initiateRegistration(
    @Body() dto: InitiateRegistrationDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.initiateRegistration(dto, ctx, actor);
  }

  @Post('registrations/returning')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_REGISTRATION_CREATE,
    PERMISSIONS.ENROLLMENT_MANAGE,
    PERMISSIONS.STUDENT_WRITE,
  )
  initiateReturning(
    @Body() dto: InitiateReturningRegistrationDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.initiateReturningRegistration(dto, ctx, actor);
  }

  @Patch('registrations/:id/draft')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_REGISTRATION_CREATE,
    PERMISSIONS.STUDENTS_REGISTRATION_VERIFY,
    PERMISSIONS.ADMISSIONS_MANAGE,
  )
  saveDraft(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveRegistrationDraftDto,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.service.saveDraft(id, dto, ctx);
  }

  @Post('registrations/:id/documents')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_REGISTRATION_CREATE,
    PERMISSIONS.STUDENTS_REGISTRATION_VERIFY,
    PERMISSIONS.DOCUMENTS_MANAGE,
  )
  attachDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AttachRegistrationDocumentDto,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.service.attachDocument(id, dto, ctx);
  }

  @Patch('registrations/:id/documents/:regDocId/verify')
  @RequireAnyPermission(PERMISSIONS.STUDENTS_REGISTRATION_VERIFY, PERMISSIONS.ADMISSIONS_MANAGE)
  verifyDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('regDocId', ParseUUIDPipe) regDocId: string,
    @Body() dto: VerifyRegistrationDocumentDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.verifyDocument(id, regDocId, dto, ctx, actor);
  }

  @Post('registrations/:id/assess-fees')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_REGISTRATION_CREATE,
    PERMISSIONS.FINANCE_WRITE,
    PERMISSIONS.ADMISSIONS_MANAGE,
  )
  assessFees(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssessRegistrationFeeDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.assessFees(id, dto, ctx, actor);
  }

  @Post('registrations/:id/fee-override')
  @RequireAnyPermission(PERMISSIONS.STUDENTS_REGISTRATION_APPROVE, PERMISSIONS.FINANCE_WRITE)
  feeOverride(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FeeOverrideDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.feeOverride(id, dto, ctx, actor);
  }

  @Post('registrations/:id/submit')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_REGISTRATION_CREATE,
    PERMISSIONS.STUDENTS_REGISTRATION_VERIFY,
    PERMISSIONS.ADMISSIONS_MANAGE,
  )
  submitRegistration(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.submitRegistration(id, ctx, actor);
  }

  @Post('registrations/:id/approve')
  @RequireAnyPermission(PERMISSIONS.STUDENTS_REGISTRATION_APPROVE, PERMISSIONS.ADMISSIONS_MANAGE)
  approveRegistration(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveRegistrationDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.approveRegistration(id, dto, ctx, actor);
  }

  @Post('registrations/:id/cancel')
  @RequireAnyPermission(PERMISSIONS.STUDENTS_REGISTRATION_CANCEL, PERMISSIONS.ADMISSIONS_MANAGE)
  cancelRegistration(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelRegistrationDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.cancelRegistration(id, dto, ctx, actor);
  }

  @Get('registrations/:id/form-pdf')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_REGISTRATION_VIEW,
    PERMISSIONS.ADMISSIONS_MANAGE,
    PERMISSIONS.STUDENT_READ,
  )
  async downloadFormPdf(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.service.renderRegistrationPdf(id, ctx);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  // ---------------- ACADEMIC ENROLMENTS & TERTIARY COURSES ----------------

  @Get('enrollments')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_ENROLMENT_MANAGE,
    PERMISSIONS.ENROLLMENT_MANAGE,
    PERMISSIONS.STUDENT_READ,
  )
  listEnrollments(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('academicYearId') academicYearId?: string,
    @Query('termId') termId?: string,
    @Query('campusId') campusId?: string,
    @Query('gradeLevelId') gradeLevelId?: string,
    @Query('programId') programId?: string,
    @Query('studentId') studentId?: string,
    @Query('status') status?: EnrollmentStatus,
  ) {
    return this.service.listEnrollments(ctx, {
      institutionId,
      academicYearId,
      termId,
      campusId,
      gradeLevelId,
      programId,
      studentId,
      status,
    });
  }

  @Post('enrollments')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_ENROLMENT_CREATE,
    PERMISSIONS.STUDENTS_ENROLMENT_MANAGE,
    PERMISSIONS.ENROLLMENT_MANAGE,
  )
  createEnrollment(
    @Body() dto: CreateAcademicEnrollmentDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.createEnrollment(dto, ctx, actor);
  }

  @Patch('enrollments/:id/status')
  @RequireAnyPermission(PERMISSIONS.STUDENTS_ENROLMENT_MANAGE, PERMISSIONS.ENROLLMENT_MANAGE)
  updateEnrollmentStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEnrollmentStatusDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.updateEnrollmentStatus(id, dto, ctx, actor);
  }

  @Post('enrollments/:id/subjects')
  @RequireAnyPermission(PERMISSIONS.STUDENTS_ENROLMENT_MANAGE, PERMISSIONS.ENROLLMENT_MANAGE)
  assignSubjects(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignEnrollmentSubjectsDto,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.service.assignSubjects(id, dto, ctx);
  }

  @Get('course-offerings')
  @RequireAnyPermission(
    PERMISSIONS.ACADEMICS_MANAGE,
    PERMISSIONS.STUDENTS_ENROLMENT_CREATE,
    PERMISSIONS.ENROLLMENT_MANAGE,
  )
  listCourseOfferings(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('academicYearId') academicYearId?: string,
    @Query('termId') termId?: string,
  ) {
    return this.service.listCourseOfferings(ctx, { institutionId, academicYearId, termId });
  }

  @Post('course-offerings')
  @RequireAnyPermission(PERMISSIONS.ACADEMICS_MANAGE, PERMISSIONS.ENROLLMENT_MANAGE)
  createCourseOffering(
    @Body() dto: CreateCourseOfferingDto,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.service.createCourseOffering(dto, ctx);
  }

  @Post('enrollments/:id/course-registrations')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_ENROLMENT_CREATE,
    PERMISSIONS.STUDENTS_ENROLMENT_MANAGE,
    PERMISSIONS.ENROLLMENT_MANAGE,
  )
  registerCourse(
    @Param('id', ParseUUIDPipe) enrollmentId: string,
    @Body() dto: RegisterCourseDto,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.service.registerCourse(enrollmentId, dto, ctx);
  }

  @Delete('enrollments/:id/course-registrations/:regId')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_ENROLMENT_MANAGE,
    PERMISSIONS.STUDENTS_ENROLMENT_CREATE,
    PERMISSIONS.ENROLLMENT_MANAGE,
  )
  dropCourse(
    @Param('id', ParseUUIDPipe) enrollmentId: string,
    @Param('regId', ParseUUIDPipe) regId: string,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.service.dropCourse(enrollmentId, regId, ctx);
  }

  // ---------------- TRANSFERS ----------------

  @Get('transfers')
  @RequireAnyPermission(PERMISSIONS.STUDENTS_ENROLMENT_MANAGE, PERMISSIONS.STUDENT_READ)
  listTransfers(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('studentId') studentId?: string,
  ) {
    return this.service.listTransfers(ctx, { institutionId, studentId });
  }

  @Get('students/:id/transfers')
  @RequireAnyPermission(PERMISSIONS.STUDENTS_ENROLMENT_MANAGE, PERMISSIONS.STUDENT_READ)
  listStudentTransfers(
    @Param('id', ParseUUIDPipe) studentId: string,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.service.listTransfers(ctx, { studentId });
  }

  @Post('students/:id/transfers')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_ENROLMENT_MANAGE,
    PERMISSIONS.STUDENT_WRITE,
    PERMISSIONS.ENROLLMENT_MANAGE,
  )
  createTransfer(
    @Param('id', ParseUUIDPipe) studentId: string,
    @Body() dto: CreateStudentTransferDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.createTransfer(studentId, dto, ctx, actor);
  }

  @Post('students/:id/transfers/:transferId/approve')
  @RequireAnyPermission(
    PERMISSIONS.STUDENTS_ENROLMENT_MANAGE,
    PERMISSIONS.STUDENTS_REGISTRATION_APPROVE,
    PERMISSIONS.STUDENT_WRITE,
  )
  approveTransfer(
    @Param('id', ParseUUIDPipe) studentId: string,
    @Param('transferId', ParseUUIDPipe) transferId: string,
    @Body() dto: ApproveTransferDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.service.approveTransfer(studentId, transferId, dto, ctx, actor);
  }

  // ---------------- REPORTING (JSON + CSV) ----------------

  @Get('reports/admissions-registration')
  @RequireAnyPermission(
    PERMISSIONS.ADMISSIONS_MANAGE,
    PERMISSIONS.ADMISSIONS_APPLICATION_REVIEW,
    PERMISSIONS.ADMISSIONS_APPLICATION_APPROVE,
    PERMISSIONS.STUDENTS_REGISTRATION_VERIFY,
    PERMISSIONS.STUDENTS_REGISTRATION_APPROVE,
    PERMISSIONS.STUDENTS_REGISTRATION_CONFIGURE,
    PERMISSIONS.FINANCE_READ,
  )
  async getReport(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('format') format?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const report = await this.service.getReport(ctx, institutionId);
    if (format === 'csv' && res) {
      const rows = [
        'Metric,Count',
        ...Object.entries(report.totals).map(([k, v]) => `${k},${v}`),
      ];
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="zamedu-admissions-registration-report.csv"',
      );
      return rows.join('\n');
    }
    return report;
  }
}
