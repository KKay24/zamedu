import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EnrollmentStatus,
  FeeFrequency,
  InvoiceStatus,
  Prisma,
  RefundStatus,
  SettlementStatus,
} from '@prisma/client';
import PDFDocument from 'pdfkit';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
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
import { fromCents, percentOfCents, toCents } from './money.util';
import { PaymentAdapterRegistry } from './payment-adapters';

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly adapters: PaymentAdapterRegistry,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private async resolveInstitution(
    ctx: VerifiedTenantContext,
    requestedInstitutionId?: string,
  ): Promise<{ tenantId: string; institutionId: string }> {
    let tenantId = ctx.tenantId;
    let institutionId = requestedInstitutionId ?? ctx.institutionId ?? undefined;

    if (!tenantId && ctx.isPlatformScope && institutionId) {
      const inst = await this.prisma.withPlatformContext((tx) =>
        tx.institution.findUnique({ where: { id: institutionId } }),
      );
      if (!inst) throw new NotFoundException('Institution not found');
      return { tenantId: inst.tenantId, institutionId: inst.id };
    }
    if (!tenantId) throw new BadRequestException('Tenant context or institutionId is required');

    if (!institutionId) {
      const list = await this.prisma.withTenantContext(tenantId, (tx) =>
        tx.institution.findMany({ where: { tenantId }, take: 2 }),
      );
      if (list.length !== 1) throw new BadRequestException('institutionId is required');
      institutionId = list[0].id;
    } else {
      const inst = await this.prisma.withTenantContext(tenantId, (tx) =>
        tx.institution.findUnique({ where: { id: institutionId } }),
      );
      if (!inst || inst.tenantId !== tenantId) {
        throw new ForbiddenException('Institution does not belong to the active tenant');
      }
    }
    return { tenantId, institutionId };
  }

  private async nextSequenceNumber(
    tx: Prisma.TransactionClient,
    model: 'invoice' | 'payment',
    tenantId: string,
    institutionId: string,
    prefixBase: string,
  ): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `${prefixBase}-${year}-`;
    if (model === 'invoice') {
      const count = await tx.invoice.count({
        where: { tenantId, institutionId, invoiceNumber: { startsWith: prefix } },
      });
      let seq = count + 1;
      while (true) {
        const candidate = `${prefix}${String(seq).padStart(4, '0')}`;
        const exists = await tx.invoice.findFirst({
          where: { tenantId, institutionId, invoiceNumber: candidate },
          select: { id: true },
        });
        if (!exists) return candidate;
        seq++;
      }
    } else {
      const count = await tx.payment.count({
        where: { tenantId, institutionId, receiptNumber: { startsWith: prefix } },
      });
      let seq = count + 1;
      while (true) {
        const candidate = `${prefix}${String(seq).padStart(4, '0')}`;
        const exists = await tx.payment.findFirst({
          where: { tenantId, institutionId, receiptNumber: candidate },
          select: { id: true },
        });
        if (!exists) return candidate;
        seq++;
      }
    }
  }

  // =========================================================================
  // FEE CATEGORIES & FEE STRUCTURES
  // =========================================================================

  async listFeeCategories(ctx: VerifiedTenantContext, institutionId?: string) {
    if (ctx.isPlatformScope && !ctx.tenantId && !institutionId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.feeCategory.findMany({ orderBy: { name: 'asc' } }),
      );
    }
    const scope = await this.resolveInstitution(ctx, institutionId);
    return this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.feeCategory.findMany({
        where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
        orderBy: { name: 'asc' },
      }),
    );
  }

  async createFeeCategory(
    dto: CreateFeeCategoryDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const { tenantId, institutionId } = await this.resolveInstitution(ctx, dto.institutionId);
    const code = dto.code.trim().toUpperCase();

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const dup = await tx.feeCategory.findFirst({ where: { tenantId, institutionId, code } });
      if (dup) throw new ConflictException(`Fee category code "${code}" already exists`);

      const cat = await tx.feeCategory.create({
        data: {
          tenantId,
          institutionId,
          name: dto.name.trim(),
          code,
          description: dto.description?.trim() || null,
          isMandatory: dto.isMandatory ?? true,
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'FINANCE.FEE_CATEGORY_CREATED',
          resourceType: 'FeeCategory',
          resourceId: cat.id,
          metadata: { code },
        },
        tx,
      );
      return cat;
    });
  }

  async listFeeStructures(ctx: VerifiedTenantContext, institutionId?: string) {
    const include = {
      academicYear: { select: { id: true, name: true } },
      term: { select: { id: true, name: true } },
      gradeLevel: { select: { id: true, name: true } },
      items: { include: { feeCategory: { select: { id: true, name: true, code: true } } } },
    };

    if (ctx.isPlatformScope && !ctx.tenantId && !institutionId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.feeStructure.findMany({ include, orderBy: { createdAt: 'desc' } }),
      );
    }
    const scope = await this.resolveInstitution(ctx, institutionId);
    return this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.feeStructure.findMany({
        where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
        include,
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  async createFeeStructure(
    dto: CreateFeeStructureDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    let institutionId = dto.institutionId ?? ctx.institutionId ?? undefined;

    if (!tenantId && ctx.isPlatformScope) {
      const ay = await this.prisma.withPlatformContext((tx) =>
        tx.academicYear.findUnique({ where: { id: dto.academicYearId } }),
      );
      if (!ay) throw new NotFoundException('Academic year not found');
      tenantId = ay.tenantId;
      institutionId = ay.institutionId;
    }

    const scope = await this.resolveInstitution({ ...ctx, tenantId }, institutionId);
    const code = dto.code.trim().toUpperCase();

    let totalCents = 0n;
    const normalizedItems = dto.items.map((item) => {
      const cents = toCents(item.amount);
      if (cents <= 0n) throw new BadRequestException('Fee item amount must be greater than zero');
      totalCents += cents;
      return {
        feeCategoryId: item.feeCategoryId,
        description: item.description?.trim() || null,
        amount: fromCents(cents),
      };
    });

    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const inst = await tx.institution.findUniqueOrThrow({ where: { id: scope.institutionId } });
      const dup = await tx.feeStructure.findFirst({
        where: { tenantId: scope.tenantId, institutionId: scope.institutionId, code },
      });
      if (dup) throw new ConflictException(`Fee structure code "${code}" already exists`);

      const structure = await tx.feeStructure.create({
        data: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          academicYearId: dto.academicYearId,
          termId: dto.termId || null,
          gradeLevelId: dto.gradeLevelId || null,
          name: dto.name.trim(),
          code,
          frequency: dto.frequency ?? FeeFrequency.TERM,
          currency: (dto.currency ?? inst.currency).toUpperCase(),
          totalAmount: fromCents(totalCents),
          items: { create: normalizedItems },
        },
        include: {
          academicYear: { select: { id: true, name: true } },
          term: { select: { id: true, name: true } },
          gradeLevel: { select: { id: true, name: true } },
          items: { include: { feeCategory: { select: { id: true, name: true, code: true } } } },
        },
      });

      await this.auditLogs.record(
        {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'FINANCE.FEE_STRUCTURE_CREATED',
          resourceType: 'FeeStructure',
          resourceId: structure.id,
          metadata: { code, currency: structure.currency, totalAmount: structure.totalAmount },
        },
        tx,
      );

      return structure;
    });
  }

  // =========================================================================
  // STUDENT INVOICING & DISCOUNTS / SCHOLARSHIPS / BURSARIES
  // =========================================================================

  async listInvoices(
    ctx: VerifiedTenantContext,
    query: { institutionId?: string; studentId?: string; status?: InvoiceStatus; search?: string },
  ) {
    const where: Prisma.InvoiceWhereInput = {
      ...(query.studentId ? { studentId: query.studentId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { invoiceNumber: { contains: query.search, mode: 'insensitive' } },
              { student: { firstName: { contains: query.search, mode: 'insensitive' } } },
              { student: { lastName: { contains: query.search, mode: 'insensitive' } } },
              { student: { admissionNumber: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const include = {
      student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
      academicYear: { select: { id: true, name: true } },
      term: { select: { id: true, name: true } },
      items: true,
    };

    if (ctx.isPlatformScope && !ctx.tenantId) {
      if (query.institutionId) where.institutionId = query.institutionId;
      return this.prisma.withPlatformContext((tx) =>
        tx.invoice.findMany({ where, include, orderBy: { createdAt: 'desc' }, take: 100 }),
      );
    }

    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    where.tenantId = ctx.tenantId;
    const instId = query.institutionId ?? ctx.institutionId ?? undefined;
    if (instId) where.institutionId = instId;

    return this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.invoice.findMany({ where, include, orderBy: { createdAt: 'desc' }, take: 100 }),
    );
  }

  async createInvoice(dto: CreateInvoiceDto, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const st = await this.prisma.withPlatformContext((tx) =>
        tx.student.findUnique({ where: { id: dto.studentId } }),
      );
      if (!st) throw new NotFoundException('Student not found');
      tenantId = st.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const student = await tx.student.findUnique({
        where: { id: dto.studentId },
        include: { institution: true },
      });
      if (!student) throw new NotFoundException('Student not found');

      let currency = (dto.currency ?? student.institution.currency).toUpperCase();
      let lineItems: {
        feeCategoryId: string | null;
        description: string;
        quantity: number;
        unitAmount: string;
        lineTotal: string;
      }[] = [];

      if (dto.feeStructureId) {
        const fs = await tx.feeStructure.findUnique({
          where: { id: dto.feeStructureId },
          include: { items: { include: { feeCategory: true } } },
        });
        if (!fs || fs.institutionId !== student.institutionId) {
          throw new ForbiddenException('Fee structure does not belong to this institution');
        }
        currency = fs.currency;
        lineItems = fs.items.map((item) => ({
          feeCategoryId: item.feeCategoryId,
          description: item.description || item.feeCategory.name,
          quantity: 1,
          unitAmount: fromCents(toCents(item.amount)),
          lineTotal: fromCents(toCents(item.amount)),
        }));
      }

      if (dto.items && dto.items.length > 0) {
        for (const item of dto.items) {
          const qty = item.quantity ?? 1;
          const unitCents = toCents(item.unitAmount);
          if (unitCents <= 0n) throw new BadRequestException('Invoice item amount must be positive');
          const lineCents = unitCents * BigInt(qty);
          lineItems.push({
            feeCategoryId: item.feeCategoryId || null,
            description: item.description.trim(),
            quantity: qty,
            unitAmount: fromCents(unitCents),
            lineTotal: fromCents(lineCents),
          });
        }
      }

      if (lineItems.length === 0) {
        throw new BadRequestException('Provide either a feeStructureId or at least one invoice item');
      }

      const subtotalCents = lineItems.reduce((sum, li) => sum + toCents(li.lineTotal), 0n);
      const invoiceNumber = await this.nextSequenceNumber(
        tx,
        'invoice',
        tenantId,
        student.institutionId,
        'INV',
      );

      const invoice = await tx.invoice.create({
        data: {
          tenantId,
          institutionId: student.institutionId,
          studentId: student.id,
          academicYearId: dto.academicYearId,
          termId: dto.termId || null,
          feeStructureId: dto.feeStructureId || null,
          invoiceNumber,
          currency,
          subtotal: fromCents(subtotalCents),
          discountTotal: '0.00',
          totalAmount: fromCents(subtotalCents),
          paidAmount: '0.00',
          balance: fromCents(subtotalCents),
          status: InvoiceStatus.ISSUED,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          notes: dto.notes?.trim() || null,
          items: {
            create: lineItems.map((li) => ({
              feeCategoryId: li.feeCategoryId,
              description: li.description,
              quantity: li.quantity,
              unitAmount: li.unitAmount,
              lineTotal: li.lineTotal,
              isDiscount: false,
            })),
          },
        },
        include: {
          student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
          academicYear: { select: { id: true, name: true } },
          term: { select: { id: true, name: true } },
          items: true,
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: student.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'FINANCE.INVOICE_ISSUED',
          resourceType: 'Invoice',
          resourceId: invoice.id,
          metadata: {
            invoiceNumber,
            studentId: student.id,
            currency,
            totalAmount: invoice.totalAmount,
          },
        },
        tx,
      );

      return invoice;
    });
  }

  async generateClassInvoices(
    dto: GenerateClassInvoicesDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const fs = await this.prisma.withPlatformContext((tx) =>
        tx.feeStructure.findUnique({ where: { id: dto.feeStructureId } }),
      );
      if (!fs) throw new NotFoundException('Fee structure not found');
      tenantId = fs.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const [fs, cg] = await Promise.all([
        tx.feeStructure.findUnique({
          where: { id: dto.feeStructureId },
          include: { items: { include: { feeCategory: true } } },
        }),
        tx.classGroup.findUnique({ where: { id: dto.classGroupId } }),
      ]);

      if (!fs || !cg || fs.institutionId !== cg.institutionId) {
        throw new ForbiddenException('Fee structure and class group must belong to same institution');
      }

      const enrollments = await tx.enrollment.findMany({
        where: {
          tenantId,
          classGroupId: cg.id,
          academicYearId: fs.academicYearId,
          status: EnrollmentStatus.ACTIVE,
        },
      });

      const createdInvoices = [];
      for (const en of enrollments) {
        // Avoid duplicating invoice for same student + fee structure
        const existing = await tx.invoice.findFirst({
          where: {
            tenantId,
            studentId: en.studentId,
            feeStructureId: fs.id,
            status: { not: InvoiceStatus.VOID },
          },
          select: { id: true },
        });
        if (existing) continue;

        const subtotalCents = fs.items.reduce((s, item) => s + toCents(item.amount), 0n);
        const invoiceNumber = await this.nextSequenceNumber(
          tx,
          'invoice',
          tenantId,
          fs.institutionId,
          'INV',
        );

        const inv = await tx.invoice.create({
          data: {
            tenantId,
            institutionId: fs.institutionId,
            studentId: en.studentId,
            academicYearId: fs.academicYearId,
            termId: fs.termId,
            feeStructureId: fs.id,
            invoiceNumber,
            currency: fs.currency,
            subtotal: fromCents(subtotalCents),
            discountTotal: '0.00',
            totalAmount: fromCents(subtotalCents),
            paidAmount: '0.00',
            balance: fromCents(subtotalCents),
            status: InvoiceStatus.ISSUED,
            dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
            items: {
              create: fs.items.map((item) => ({
                feeCategoryId: item.feeCategoryId,
                description: item.description || item.feeCategory.name,
                quantity: 1,
                unitAmount: fromCents(toCents(item.amount)),
                lineTotal: fromCents(toCents(item.amount)),
                isDiscount: false,
              })),
            },
          },
          include: {
            student: {
              select: { id: true, admissionNumber: true, firstName: true, lastName: true },
            },
            items: true,
          },
        });
        createdInvoices.push(inv);
      }

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: fs.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'FINANCE.CLASS_INVOICES_GENERATED',
          resourceType: 'FeeStructure',
          resourceId: fs.id,
          metadata: { classGroupId: cg.id, createdCount: createdInvoices.length },
        },
        tx,
      );

      return { createdCount: createdInvoices.length, invoices: createdInvoices };
    });
  }

  async applyDiscount(
    invoiceId: string,
    dto: ApplyInvoiceDiscountDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    if (!dto.amount && !dto.percentage) {
      throw new BadRequestException('Provide either a fixed amount or a percentage');
    }

    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const inv = await this.prisma.withPlatformContext((tx) =>
        tx.invoice.findUnique({ where: { id: invoiceId } }),
      );
      if (!inv) throw new NotFoundException('Invoice not found');
      tenantId = inv.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const inv = await tx.invoice.findUnique({ where: { id: invoiceId } });
      if (!inv) throw new NotFoundException('Invoice not found');
      if (inv.status === InvoiceStatus.VOID) {
        throw new BadRequestException('Cannot apply a discount to a voided invoice');
      }

      const subtotalCents = toCents(inv.subtotal);
      const existingDiscountCents = toCents(inv.discountTotal);
      const paidCents = toCents(inv.paidAmount);

      const addedDiscountCents = dto.amount
        ? toCents(dto.amount)
        : percentOfCents(subtotalCents, dto.percentage!);

      if (addedDiscountCents <= 0n) {
        throw new BadRequestException('Discount amount must be positive');
      }

      const newDiscountTotal = existingDiscountCents + addedDiscountCents;
      if (newDiscountTotal > subtotalCents) {
        throw new BadRequestException('Total discounts cannot exceed invoice subtotal');
      }

      const newTotalCents = subtotalCents - newDiscountTotal;
      if (newTotalCents < paidCents) {
        throw new BadRequestException(
          'Discount reduces invoice total below already-paid amount; process a refund instead',
        );
      }

      const newBalanceCents = newTotalCents - paidCents;
      const newStatus =
        newBalanceCents === 0n
          ? InvoiceStatus.PAID
          : paidCents > 0n
            ? InvoiceStatus.PARTIALLY_PAID
            : InvoiceStatus.ISSUED;

      const updated = await tx.invoice.update({
        where: { id: inv.id },
        data: {
          discountTotal: fromCents(newDiscountTotal),
          totalAmount: fromCents(newTotalCents),
          balance: fromCents(newBalanceCents),
          status: newStatus,
          items: {
            create: {
              description: dto.description.trim(),
              quantity: 1,
              unitAmount: fromCents(addedDiscountCents),
              lineTotal: fromCents(addedDiscountCents),
              isDiscount: true,
              discountType: dto.discountType,
            },
          },
        },
        include: {
          student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
          items: true,
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: inv.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'FINANCE.DISCOUNT_APPLIED',
          resourceType: 'Invoice',
          resourceId: inv.id,
          metadata: {
            discountType: dto.discountType,
            amount: fromCents(addedDiscountCents),
            newTotal: updated.totalAmount,
          },
        },
        tx,
      );

      return updated;
    });
  }

  // =========================================================================
  // PAYMENTS, PROVIDER ADAPTERS, VERIFICATION & ALLOCATION
  // =========================================================================

  async listPayments(
    ctx: VerifiedTenantContext,
    query: { institutionId?: string; studentId?: string; settlementStatus?: SettlementStatus },
  ) {
    const where: Prisma.PaymentWhereInput = {
      ...(query.studentId ? { studentId: query.studentId } : {}),
      ...(query.settlementStatus ? { settlementStatus: query.settlementStatus } : {}),
    };
    const include = {
      student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
      allocations: {
        include: {
          invoice: { select: { id: true, invoiceNumber: true, totalAmount: true, balance: true } },
        },
      },
    };

    if (ctx.isPlatformScope && !ctx.tenantId) {
      if (query.institutionId) where.institutionId = query.institutionId;
      return this.prisma.withPlatformContext((tx) =>
        tx.payment.findMany({ where, include, orderBy: { paidAt: 'desc' }, take: 100 }),
      );
    }

    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    where.tenantId = ctx.tenantId;
    const instId = query.institutionId ?? ctx.institutionId ?? undefined;
    if (instId) where.institutionId = instId;

    return this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.payment.findMany({ where, include, orderBy: { paidAt: 'desc' }, take: 100 }),
    );
  }

  async recordPayment(dto: RecordPaymentDto, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    const amountCents = toCents(dto.amount);
    if (amountCents <= 0n) {
      throw new BadRequestException('Payment amount must be greater than zero');
    }

    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const st = await this.prisma.withPlatformContext((tx) =>
        tx.student.findUnique({ where: { id: dto.studentId } }),
      );
      if (!st) throw new NotFoundException('Student not found');
      tenantId = st.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    const adapter = this.adapters.getAdapter(dto.method);
    const initiated = adapter.initiate(dto.providerReference);

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const student = await tx.student.findUnique({
        where: { id: dto.studentId },
        include: { institution: true },
      });
      if (!student) throw new NotFoundException('Student not found');

      const currency = (dto.currency ?? student.institution.currency).toUpperCase();
      const receiptNumber = await this.nextSequenceNumber(
        tx,
        'payment',
        tenantId,
        student.institutionId,
        'RCP',
      );

      const isImmediatelySettled = initiated.initialSettlementStatus === SettlementStatus.SETTLED;

      const payment = await tx.payment.create({
        data: {
          tenantId,
          institutionId: student.institutionId,
          studentId: student.id,
          receiptNumber,
          currency,
          amount: fromCents(amountCents),
          allocatedAmount: '0.00',
          unallocatedAmount: fromCents(amountCents),
          method: dto.method,
          providerName: initiated.providerName,
          providerReference: initiated.normalizedReference,
          settlementStatus: initiated.initialSettlementStatus,
          settledAt: isImmediatelySettled ? new Date() : null,
          verifiedByUserId: isImmediatelySettled ? actor.id : null,
          payerName: dto.payerName?.trim() || null,
          payerPhone: dto.payerPhone?.trim() || null,
          notes: dto.notes?.trim() || null,
        },
        include: {
          student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
          allocations: true,
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: student.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'FINANCE.PAYMENT_RECORDED',
          resourceType: 'Payment',
          resourceId: payment.id,
          metadata: {
            receiptNumber,
            method: dto.method,
            amount: payment.amount,
            settlementStatus: payment.settlementStatus,
          },
        },
        tx,
      );

      return payment;
    });
  }

  async verifySettlement(
    paymentId: string,
    dto: VerifySettlementDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const p = await this.prisma.withPlatformContext((tx) =>
        tx.payment.findUnique({ where: { id: paymentId } }),
      );
      if (!p) throw new NotFoundException('Payment not found');
      tenantId = p.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const payment = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!payment) throw new NotFoundException('Payment not found');
      if (payment.settlementStatus !== SettlementStatus.PENDING_VERIFICATION) {
        throw new ConflictException(
          `Payment is already in "${payment.settlementStatus}" status`,
        );
      }

      const adapter = this.adapters.getAdapter(payment.method);
      const result = adapter.verifySettlement({
        providerReference: payment.providerReference,
        externalTransactionId: dto.externalTransactionId,
        settled: dto.settled,
      });

      const updated = await tx.payment.update({
        where: { id: payment.id },
        data: {
          settlementStatus: result.settlementStatus,
          externalTransactionId: result.externalTransactionId,
          settledAt: result.verified ? new Date() : null,
          verifiedByUserId: actor.id,
          notes: dto.notes?.trim() ?? payment.notes,
        },
        include: {
          student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
          allocations: true,
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: payment.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: result.verified ? 'FINANCE.PAYMENT_SETTLED' : 'FINANCE.PAYMENT_FAILED',
          resourceType: 'Payment',
          resourceId: payment.id,
          metadata: {
            receiptNumber: payment.receiptNumber,
            externalTransactionId: result.externalTransactionId,
          },
        },
        tx,
      );

      return updated;
    });
  }

  async allocatePayment(
    paymentId: string,
    dto: AllocatePaymentDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const p = await this.prisma.withPlatformContext((tx) =>
        tx.payment.findUnique({ where: { id: paymentId } }),
      );
      if (!p) throw new NotFoundException('Payment not found');
      tenantId = p.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const payment = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!payment) throw new NotFoundException('Payment not found');

      // CRITICAL SECURITY RULE: Unverified electronic payments CANNOT be allocated!
      if (payment.settlementStatus !== SettlementStatus.SETTLED) {
        throw new BadRequestException(
          'Payment must be verified and SETTLED before funds can be allocated to invoices',
        );
      }

      let remainingPaymentCents = toCents(payment.unallocatedAmount);
      let newlyAllocatedCents = 0n;

      for (const item of dto.allocations) {
        const allocCents = toCents(item.amount);
        if (allocCents <= 0n) {
          throw new BadRequestException('Allocation amount must be greater than zero');
        }
        if (allocCents > remainingPaymentCents) {
          throw new BadRequestException(
            `Allocation ${fromCents(allocCents)} exceeds remaining unallocated payment balance (${fromCents(remainingPaymentCents)})`,
          );
        }

        const invoice = await tx.invoice.findUnique({ where: { id: item.invoiceId } });
        if (!invoice || invoice.institutionId !== payment.institutionId) {
          throw new ForbiddenException('Invoice does not belong to this institution');
        }
        if (invoice.studentId !== payment.studentId) {
          throw new BadRequestException('Cannot allocate payment to a different student invoice');
        }
        if (invoice.currency !== payment.currency) {
          throw new BadRequestException(
            `Currency mismatch: payment is ${payment.currency} but invoice is ${invoice.currency}`,
          );
        }
        if (invoice.status === InvoiceStatus.VOID) {
          throw new BadRequestException('Cannot allocate payment to a voided invoice');
        }

        const invoiceBalanceCents = toCents(invoice.balance);
        if (allocCents > invoiceBalanceCents) {
          throw new BadRequestException(
            `Allocation ${fromCents(allocCents)} exceeds invoice ${invoice.invoiceNumber} balance (${fromCents(invoiceBalanceCents)})`,
          );
        }

        await tx.paymentAllocation.create({
          data: {
            tenantId,
            paymentId: payment.id,
            invoiceId: invoice.id,
            amount: fromCents(allocCents),
          },
        });

        const nextPaidCents = toCents(invoice.paidAmount) + allocCents;
        const nextBalanceCents = invoiceBalanceCents - allocCents;
        await tx.invoice.update({
          where: { id: invoice.id },
          data: {
            paidAmount: fromCents(nextPaidCents),
            balance: fromCents(nextBalanceCents),
            status:
              nextBalanceCents === 0n ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID,
          },
        });

        remainingPaymentCents -= allocCents;
        newlyAllocatedCents += allocCents;
      }

      const nextAllocatedTotal = toCents(payment.allocatedAmount) + newlyAllocatedCents;
      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          allocatedAmount: fromCents(nextAllocatedTotal),
          unallocatedAmount: fromCents(remainingPaymentCents),
        },
        include: {
          student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
          allocations: {
            include: {
              invoice: {
                select: { id: true, invoiceNumber: true, totalAmount: true, balance: true },
              },
            },
          },
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: payment.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'FINANCE.PAYMENT_ALLOCATED',
          resourceType: 'Payment',
          resourceId: payment.id,
          metadata: {
            receiptNumber: payment.receiptNumber,
            allocatedNow: fromCents(newlyAllocatedCents),
            allocationCount: dto.allocations.length,
          },
        },
        tx,
      );

      return updatedPayment;
    });
  }

  async renderReceiptPdf(
    paymentId: string,
    ctx: VerifiedTenantContext,
  ): Promise<{ filename: string; buffer: Buffer }> {
    const runner =
      ctx.isPlatformScope && !ctx.tenantId
        ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withPlatformContext(fn)
        : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withTenantContext(ctx.tenantId!, fn);

    const payment = await runner((tx) =>
      tx.payment.findUnique({
        where: { id: paymentId },
        include: {
          institution: true,
          student: true,
          allocations: { include: { invoice: true } },
        },
      }),
    );

    if (!payment) throw new NotFoundException('Payment receipt not found');

    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A5', layout: 'landscape', margin: 36 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const primary = payment.institution.primaryColor || '#173B65';
      doc.rect(0, 0, doc.page.width, 72).fill(primary);
      doc
        .fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(16)
        .text(payment.institution.name.toUpperCase(), 36, 18);
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .text('OFFICIAL PAYMENT RECEIPT', 36, 40);
      doc
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(payment.receiptNumber, doc.page.width - 180, 24, { width: 144, align: 'right' });

      doc.fillColor('#172033').font('Helvetica-Bold').fontSize(10);
      doc.text('Student:', 36, 92);
      doc.text('Admission No:', 36, 110);
      doc.text('Method:', 36, 128);
      doc.text('Reference:', 36, 146);

      doc.text('Date Paid:', 320, 92);
      doc.text('Status:', 320, 110);
      doc.text('Amount:', 320, 128);

      doc.font('Helvetica');
      doc.text(`${payment.student.firstName} ${payment.student.lastName}`, 120, 92);
      doc.text(payment.student.admissionNumber, 120, 110);
      doc.text(`${payment.method} (${payment.providerName})`, 120, 128);
      doc.text(payment.externalTransactionId || payment.providerReference || '—', 120, 146);

      doc.text(payment.paidAt.toISOString().slice(0, 10), 390, 92);
      doc.text(payment.settlementStatus, 390, 110);
      doc
        .font('Helvetica-Bold')
        .fillColor('#0D9488')
        .fontSize(12)
        .text(`${payment.currency} ${fromCents(toCents(payment.amount))}`, 390, 126);

      // Allocations table
      let y = 180;
      doc.rect(36, y, doc.page.width - 72, 22).fill('#F1F5F9');
      doc.fillColor('#173B65').font('Helvetica-Bold').fontSize(9);
      doc.text('Allocated Invoice', 46, y + 6);
      doc.text('Allocated Amount', 240, y + 6);
      doc.text('Remaining Invoice Balance', 390, y + 6);

      y += 26;
      doc.font('Helvetica').fillColor('#172033');
      if (payment.allocations.length === 0) {
        doc.text('Unallocated credit on student account', 46, y);
      } else {
        for (const alloc of payment.allocations) {
          doc.text(alloc.invoice.invoiceNumber, 46, y);
          doc.text(`${payment.currency} ${fromCents(toCents(alloc.amount))}`, 240, y);
          doc.text(`${payment.currency} ${fromCents(toCents(alloc.invoice.balance))}`, 390, y);
          y += 18;
        }
      }

      doc
        .fillColor('#64748B')
        .fontSize(8)
        .text(
          'ZAMEDU Verified Financial Receipt — Computer generated without alteration.',
          36,
          doc.page.height - 34,
          { align: 'center', width: doc.page.width - 72 },
        );

      doc.end();
    });

    return { filename: `ZAMEDU-Receipt-${payment.receiptNumber}.pdf`, buffer };
  }

  // =========================================================================
  // REFUNDS (TWO-STEP REQUEST & APPROVAL)
  // =========================================================================

  async listRefunds(ctx: VerifiedTenantContext, institutionId?: string) {
    const include = {
      student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
      payment: { select: { id: true, receiptNumber: true, amount: true, method: true } },
    };

    if (ctx.isPlatformScope && !ctx.tenantId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.refund.findMany({
          where: institutionId ? { institutionId } : undefined,
          include,
          orderBy: { requestedAt: 'desc' },
        }),
      );
    }

    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    const instId = institutionId ?? ctx.institutionId ?? undefined;
    return this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.refund.findMany({
        where: { tenantId: ctx.tenantId!, ...(instId ? { institutionId: instId } : {}) },
        include,
        orderBy: { requestedAt: 'desc' },
      }),
    );
  }

  async requestRefund(dto: RequestRefundDto, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    const refundCents = toCents(dto.amount);
    if (refundCents <= 0n) throw new BadRequestException('Refund amount must be positive');

    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const p = await this.prisma.withPlatformContext((tx) =>
        tx.payment.findUnique({ where: { id: dto.paymentId } }),
      );
      if (!p) throw new NotFoundException('Payment not found');
      tenantId = p.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: dto.paymentId },
        include: { refunds: true },
      });
      if (!payment) throw new NotFoundException('Payment not found');
      if (payment.settlementStatus !== SettlementStatus.SETTLED) {
        throw new BadRequestException('Only SETTLED payments can be refunded');
      }

      const existingRefundCents = payment.refunds
        .filter((r) => r.status !== RefundStatus.REJECTED)
        .reduce((sum, r) => sum + toCents(r.amount), 0n);

      const maxRefundableCents = toCents(payment.amount) - existingRefundCents;
      if (refundCents > maxRefundableCents) {
        throw new BadRequestException(
          `Refund amount ${fromCents(refundCents)} exceeds remaining refundable payment amount (${fromCents(maxRefundableCents)})`,
        );
      }

      const refund = await tx.refund.create({
        data: {
          tenantId,
          institutionId: payment.institutionId,
          paymentId: payment.id,
          studentId: payment.studentId,
          currency: payment.currency,
          amount: fromCents(refundCents),
          reason: dto.reason.trim(),
          status: RefundStatus.REQUESTED,
          requestedByUserId: actor.id,
        },
        include: {
          student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
          payment: { select: { id: true, receiptNumber: true, amount: true, method: true } },
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: payment.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'FINANCE.REFUND_REQUESTED',
          resourceType: 'Refund',
          resourceId: refund.id,
          metadata: { paymentId: payment.id, amount: refund.amount, reason: refund.reason },
        },
        tx,
      );

      return refund;
    });
  }

  async decideRefund(
    refundId: string,
    dto: DecideRefundDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const r = await this.prisma.withPlatformContext((tx) =>
        tx.refund.findUnique({ where: { id: refundId } }),
      );
      if (!r) throw new NotFoundException('Refund request not found');
      tenantId = r.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const refund = await tx.refund.findUnique({
        where: { id: refundId },
        include: { payment: true },
      });
      if (!refund) throw new NotFoundException('Refund request not found');
      if (refund.status !== RefundStatus.REQUESTED) {
        throw new ConflictException(`Refund request has already been ${refund.status}`);
      }

      const nextStatus = dto.approve ? RefundStatus.PROCESSED : RefundStatus.REJECTED;
      const updated = await tx.refund.update({
        where: { id: refund.id },
        data: {
          status: nextStatus,
          reviewNotes: dto.reviewNotes?.trim() || null,
          approvedByUserId: actor.id,
          approvedAt: new Date(),
          processedAt: dto.approve ? new Date() : null,
        },
        include: {
          student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
          payment: { select: { id: true, receiptNumber: true, amount: true, method: true } },
        },
      });

      if (dto.approve) {
        // Reduce unallocated balance on payment if available (never goes negative)
        const unalloc = toCents(refund.payment.unallocatedAmount);
        const refCents = toCents(refund.amount);
        const nextUnalloc = unalloc > refCents ? unalloc - refCents : 0n;
        await tx.payment.update({
          where: { id: refund.paymentId },
          data: { unallocatedAmount: fromCents(nextUnalloc) },
        });
      }

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: refund.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: dto.approve ? 'FINANCE.REFUND_APPROVED' : 'FINANCE.REFUND_REJECTED',
          resourceType: 'Refund',
          resourceId: refund.id,
          metadata: { amount: refund.amount, reviewNotes: dto.reviewNotes },
        },
        tx,
      );

      return updated;
    });
  }

  // =========================================================================
  // FINANCIAL REPORTING (EXACT DECIMAL SUMS)
  // =========================================================================

  async getSummaryReport(
    ctx: VerifiedTenantContext,
    query: { institutionId?: string; currency?: string },
  ) {
    const runner =
      ctx.isPlatformScope && !ctx.tenantId
        ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withPlatformContext(fn)
        : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withTenantContext(ctx.tenantId!, fn);

    const instFilter = query.institutionId ?? ctx.institutionId ?? undefined;
    const currencyFilter = query.currency?.toUpperCase() || undefined;

    return runner(async (tx) => {
      const [invoices, payments, refunds] = await Promise.all([
        tx.invoice.findMany({
          where: {
            ...(instFilter ? { institutionId: instFilter } : {}),
            ...(currencyFilter ? { currency: currencyFilter } : {}),
            status: { not: InvoiceStatus.VOID },
          },
          include: {
            student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
          },
        }),
        tx.payment.findMany({
          where: {
            ...(instFilter ? { institutionId: instFilter } : {}),
            ...(currencyFilter ? { currency: currencyFilter } : {}),
          },
        }),
        tx.refund.findMany({
          where: {
            ...(instFilter ? { institutionId: instFilter } : {}),
            ...(currencyFilter ? { currency: currencyFilter } : {}),
            status: { in: [RefundStatus.APPROVED, RefundStatus.PROCESSED] },
          },
        }),
      ]);

      const currency = currencyFilter ?? invoices[0]?.currency ?? payments[0]?.currency ?? 'ZMW';

      let invoicedCents = 0n;
      let discountCents = 0n;
      let outstandingCents = 0n;
      const studentBalances = new Map<
        string,
        { studentId: string; admissionNumber: string; studentName: string; cents: bigint }
      >();

      for (const inv of invoices) {
        invoicedCents += toCents(inv.totalAmount);
        discountCents += toCents(inv.discountTotal);
        const bal = toCents(inv.balance);
        outstandingCents += bal;
        if (bal > 0n) {
          const prev = studentBalances.get(inv.studentId);
          studentBalances.set(inv.studentId, {
            studentId: inv.studentId,
            admissionNumber: inv.student.admissionNumber,
            studentName: `${inv.student.firstName} ${inv.student.lastName}`,
            cents: (prev?.cents ?? 0n) + bal,
          });
        }
      }

      let settledCents = 0n;
      let pendingCents = 0n;
      let settledCount = 0;
      let pendingCount = 0;
      const methodMap = new Map<string, { cents: bigint; count: number }>();

      for (const pay of payments) {
        const amt = toCents(pay.amount);
        if (pay.settlementStatus === SettlementStatus.SETTLED) {
          settledCents += amt;
          settledCount++;
          const prev = methodMap.get(pay.method) ?? { cents: 0n, count: 0 };
          methodMap.set(pay.method, { cents: prev.cents + amt, count: prev.count + 1 });
        } else if (pay.settlementStatus === SettlementStatus.PENDING_VERIFICATION) {
          pendingCents += amt;
          pendingCount++;
        }
      }

      const refundedCents = refunds.reduce((s, r) => s + toCents(r.amount), 0n);

      const collectionRate =
        invoicedCents === 0n
          ? 0
          : Math.round((Number(settledCents) / Number(invoicedCents)) * 10000) / 100;

      const topOutstandingStudents = Array.from(studentBalances.values())
        .sort((a, b) => (b.cents > a.cents ? 1 : -1))
        .slice(0, 10)
        .map((s) => ({
          studentId: s.studentId,
          admissionNumber: s.admissionNumber,
          studentName: s.studentName,
          balance: fromCents(s.cents),
          currency,
        }));

      return {
        currency,
        totalInvoiced: fromCents(invoicedCents),
        totalDiscounts: fromCents(discountCents),
        totalCollectedSettled: fromCents(settledCents),
        totalPendingVerification: fromCents(pendingCents),
        totalRefunded: fromCents(refundedCents),
        totalOutstanding: fromCents(outstandingCents),
        collectionRate,
        invoiceCount: invoices.length,
        settledPaymentCount: settledCount,
        pendingPaymentCount: pendingCount,
        byPaymentMethod: Array.from(methodMap.entries()).map(([method, v]) => ({
          method,
          total: fromCents(v.cents),
          count: v.count,
        })),
        topOutstandingStudents,
      };
    });
  }
}
