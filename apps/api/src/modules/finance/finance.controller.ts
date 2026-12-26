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
import { InvoiceStatus, SettlementStatus } from '@prisma/client';
import { Response } from 'express';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import {
  AllocatePaymentDto,
  ApplyInvoiceDiscountDto,
  CreateFeeCategoryDto,
  CreateFeeStructureDto,
  CreateInvoiceDto,
  DecideRefundDto,
  GenerateClassInvoicesDto,
  RecordPaymentDto,
  RequestRefundDto,
  VerifySettlementDto,
} from './dto/finance.dto';
import { FinanceService } from './finance.service';

@ApiTags('Finance & School Fees')
@ApiBearerAuth()
@Controller('finance')
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('fee-categories')
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  listCategories(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.financeService.listFeeCategories(ctx, institutionId);
  }

  @Post('fee-categories')
  @RequirePermissions(PERMISSIONS.FINANCE_WRITE)
  createCategory(
    @Body() dto: CreateFeeCategoryDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.financeService.createFeeCategory(dto, ctx, actor);
  }

  @Get('fee-structures')
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  listStructures(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.financeService.listFeeStructures(ctx, institutionId);
  }

  @Post('fee-structures')
  @RequirePermissions(PERMISSIONS.FINANCE_WRITE)
  createStructure(
    @Body() dto: CreateFeeStructureDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.financeService.createFeeStructure(dto, ctx, actor);
  }

  @Get('invoices')
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  listInvoices(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('studentId') studentId?: string,
    @Query('status') status?: InvoiceStatus,
    @Query('search') search?: string,
  ) {
    return this.financeService.listInvoices(ctx, { institutionId, studentId, status, search });
  }

  @Post('invoices')
  @RequirePermissions(PERMISSIONS.FINANCE_WRITE)
  createInvoice(
    @Body() dto: CreateInvoiceDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.financeService.createInvoice(dto, ctx, actor);
  }

  @Post('invoices/generate-class')
  @RequirePermissions(PERMISSIONS.FINANCE_WRITE)
  generateClassInvoices(
    @Body() dto: GenerateClassInvoicesDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.financeService.generateClassInvoices(dto, ctx, actor);
  }

  @Post('invoices/:id/discounts')
  @RequirePermissions(PERMISSIONS.FINANCE_WRITE)
  applyDiscount(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApplyInvoiceDiscountDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.financeService.applyDiscount(id, dto, ctx, actor);
  }

  @Get('payments')
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  listPayments(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('studentId') studentId?: string,
    @Query('settlementStatus') settlementStatus?: SettlementStatus,
  ) {
    return this.financeService.listPayments(ctx, { institutionId, studentId, settlementStatus });
  }

  @Post('payments')
  @RequirePermissions(PERMISSIONS.FINANCE_WRITE)
  recordPayment(
    @Body() dto: RecordPaymentDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.financeService.recordPayment(dto, ctx, actor);
  }

  @Post('payments/:id/verify-settlement')
  @RequirePermissions(PERMISSIONS.FINANCE_WRITE)
  verifySettlement(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifySettlementDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.financeService.verifySettlement(id, dto, ctx, actor);
  }

  @Post('payments/:id/allocate')
  @RequirePermissions(PERMISSIONS.FINANCE_WRITE)
  allocate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AllocatePaymentDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.financeService.allocatePayment(id, dto, ctx, actor);
  }

  @Get('payments/:id/receipt/pdf')
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  async downloadReceipt(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.financeService.renderReceiptPdf(id, ctx);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buffer.length);
    res.send(buffer);
  }

  @Get('refunds')
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  listRefunds(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.financeService.listRefunds(ctx, institutionId);
  }

  @Post('refunds')
  @RequirePermissions(PERMISSIONS.FINANCE_WRITE)
  requestRefund(
    @Body() dto: RequestRefundDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.financeService.requestRefund(dto, ctx, actor);
  }

  @Patch('refunds/:id/decision')
  @RequirePermissions(PERMISSIONS.FINANCE_REFUND_APPROVE)
  decideRefund(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideRefundDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.financeService.decideRefund(id, dto, ctx, actor);
  }

  @Get('reports/summary')
  @RequirePermissions(PERMISSIONS.FINANCE_READ)
  getSummary(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('currency') currency?: string,
  ) {
    return this.financeService.getSummaryReport(ctx, { institutionId, currency });
  }
}
