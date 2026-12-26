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
import { StudentStatus } from '@prisma/client';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import {
  CreateEnrollmentDto,
  CreateStudentDto,
  ImportStudentsCsvDto,
  LinkGuardianDto,
  TransitionStudentStatusDto,
  UpdateStudentDto,
} from './dto/students.dto';
import { StudentsService } from './students.service';

@ApiTags('Students')
@ApiBearerAuth()
@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.STUDENT_READ)
  findAll(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('search') search?: string,
    @Query('status') status?: StudentStatus,
    @Query('institutionId') institutionId?: string,
    @Query('gradeLevelId') gradeLevelId?: string,
    @Query('classGroupId') classGroupId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.studentsService.findAll(ctx, {
      search,
      status,
      institutionId,
      gradeLevelId,
      classGroupId,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.STUDENT_READ)
  findOne(@Param('id', ParseUUIDPipe) id: string, @TenantCtx() ctx: VerifiedTenantContext) {
    return this.studentsService.findOne(id, ctx);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.STUDENT_WRITE)
  create(
    @Body() dto: CreateStudentDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentsService.create(dto, ctx, actor);
  }

  @Post('import/csv')
  @RequirePermissions(PERMISSIONS.STUDENT_WRITE)
  importCsv(
    @Body() dto: ImportStudentsCsvDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentsService.importCsv(dto, ctx, actor);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.STUDENT_WRITE)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStudentDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentsService.update(id, dto, ctx, actor);
  }

  @Post(':id/status')
  @RequirePermissions(PERMISSIONS.STUDENT_WRITE)
  transitionStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionStudentStatusDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentsService.transitionStatus(id, dto, ctx, actor);
  }

  @Post(':id/guardians')
  @RequirePermissions(PERMISSIONS.GUARDIAN_WRITE)
  linkGuardian(
    @Param('id', ParseUUIDPipe) studentId: string,
    @Body() dto: LinkGuardianDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentsService.linkGuardian(studentId, dto, ctx, actor);
  }

  @Post(':id/enrollments')
  @RequirePermissions(PERMISSIONS.ENROLLMENT_MANAGE)
  enroll(
    @Param('id', ParseUUIDPipe) studentId: string,
    @Body() dto: CreateEnrollmentDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentsService.enroll(studentId, dto, ctx, actor);
  }
}
