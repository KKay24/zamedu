import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { SendPortalMessageDto } from './dto/portals.dto';
import { PortalsService } from './portals.service';

@ApiTags('Role Portals (Parent, Teacher, Student)')
@ApiBearerAuth()
@Controller('portals')
export class PortalsController {
  constructor(private readonly portalsService: PortalsService) {}

  // ---------------- PARENT PORTAL ----------------

  @Get('parent/students')
  getParentStudents(
    @CurrentUser() user: AuthenticatedUser,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.portalsService.getParentLinkedStudents(user, ctx);
  }

  @Get('parent/students/:studentId/overview')
  getParentStudentOverview(
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.portalsService.getParentStudentOverview(studentId, user, ctx);
  }

  @Get('parent/students/:studentId/report-cards/:reportCardId/pdf')
  async downloadParentReportCardPdf(
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Param('reportCardId', ParseUUIDPipe) reportCardId: string,
    @CurrentUser() user: AuthenticatedUser,
    @TenantCtx() ctx: VerifiedTenantContext,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.portalsService.downloadParentReportCardPdf(
      studentId,
      reportCardId,
      user,
      ctx,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buffer.length);
    res.send(buffer);
  }

  @Get('parent/students/:studentId/payments/:paymentId/receipt/pdf')
  async downloadParentReceiptPdf(
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @TenantCtx() ctx: VerifiedTenantContext,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.portalsService.downloadParentReceiptPdf(
      studentId,
      paymentId,
      user,
      ctx,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buffer.length);
    res.send(buffer);
  }

  @Get('parent/messages')
  listParentMessages(
    @CurrentUser() user: AuthenticatedUser,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.portalsService.listParentMessages(user, ctx);
  }

  @Post('parent/messages')
  sendParentMessage(
    @Body() dto: SendPortalMessageDto,
    @CurrentUser() user: AuthenticatedUser,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.portalsService.sendParentMessage(dto, user, ctx);
  }

  // ---------------- TEACHER PORTAL ----------------

  @Get('teacher/overview')
  getTeacherOverview(
    @CurrentUser() user: AuthenticatedUser,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.portalsService.getTeacherOverview(user, ctx);
  }

  // ---------------- STUDENT PORTAL ----------------

  @Get('student/overview')
  getStudentOverview(
    @CurrentUser() user: AuthenticatedUser,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.portalsService.getStudentOverview(user, ctx);
  }

  @Get('student/report-cards/:reportCardId/pdf')
  async downloadStudentReportCardPdf(
    @Param('reportCardId', ParseUUIDPipe) reportCardId: string,
    @CurrentUser() user: AuthenticatedUser,
    @TenantCtx() ctx: VerifiedTenantContext,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.portalsService.downloadStudentReportCardPdf(
      reportCardId,
      user,
      ctx,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buffer.length);
    res.send(buffer);
  }
}
