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
import { AttendanceService } from './attendance.service';
import {
  ApproveCorrectionDto,
  BulkAttendanceDto,
  CreateAttendanceSessionDto,
  RequestCorrectionDto,
} from './dto/attendance.dto';

@ApiTags('Attendance')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get('sessions')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_MANAGE)
  listSessions(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('classGroupId') classGroupId?: string,
  ) {
    return this.attendanceService.listSessions(ctx, { institutionId, classGroupId });
  }

  @Get('sessions/:id')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_MANAGE)
  getSession(@Param('id', ParseUUIDPipe) id: string, @TenantCtx() ctx: VerifiedTenantContext) {
    return this.attendanceService.getSession(id, ctx);
  }

  @Post('sessions')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_MANAGE)
  createSession(
    @Body() dto: CreateAttendanceSessionDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attendanceService.createSession(dto, ctx, actor);
  }

  @Post('sessions/:id/records/bulk')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_MANAGE)
  submitBulk(
    @Param('id', ParseUUIDPipe) sessionId: string,
    @Body() dto: BulkAttendanceDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attendanceService.submitBulkRecords(sessionId, dto, ctx, actor);
  }

  @Post('records/:id/request-correction')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_MANAGE)
  requestCorrection(
    @Param('id', ParseUUIDPipe) recordId: string,
    @Body() dto: RequestCorrectionDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attendanceService.requestCorrection(recordId, dto, ctx, actor);
  }

  @Patch('records/:id/approve-correction')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_APPROVE)
  approveCorrection(
    @Param('id', ParseUUIDPipe) recordId: string,
    @Body() dto: ApproveCorrectionDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attendanceService.approveCorrection(recordId, dto, ctx, actor);
  }

  @Get('reports/summary')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_MANAGE)
  getSummary(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('classGroupId') classGroupId?: string,
  ) {
    return this.attendanceService.getSummaryReport(ctx, { institutionId, classGroupId });
  }
}
