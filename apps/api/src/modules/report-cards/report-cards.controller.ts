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
import { Response } from 'express';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import {
  GenerateReportCardsDto,
  PromoteStudentsDto,
  UpdateReportCardDto,
} from './dto/report-cards.dto';
import { ReportCardsService } from './report-cards.service';

@ApiTags('Report Cards & Promotion')
@ApiBearerAuth()
@Controller('report-cards')
export class ReportCardsController {
  constructor(private readonly reportCardsService: ReportCardsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.REPORT_CARDS_MANAGE)
  list(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('academicYearId') academicYearId?: string,
    @Query('termId') termId?: string,
    @Query('classGroupId') classGroupId?: string,
  ) {
    return this.reportCardsService.list(ctx, {
      institutionId,
      academicYearId,
      termId,
      classGroupId,
    });
  }

  @Post('generate')
  @RequirePermissions(PERMISSIONS.REPORT_CARDS_MANAGE)
  generate(
    @Body() dto: GenerateReportCardsDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reportCardsService.generateForClass(dto, ctx, actor);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.REPORT_CARDS_MANAGE)
  updateComments(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReportCardDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reportCardsService.updateComments(id, dto, ctx, actor);
  }

  @Get(':id/pdf')
  @RequirePermissions(PERMISSIONS.REPORT_CARDS_MANAGE)
  async downloadPdf(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.reportCardsService.renderPdfBuffer(id, ctx);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buffer.length);
    res.send(buffer);
  }

  @Post('promote')
  @RequirePermissions(PERMISSIONS.PROMOTION_MANAGE)
  promote(
    @Body() dto: PromoteStudentsDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reportCardsService.promoteStudents(dto, ctx, actor);
  }
}
