import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AdmissionStatus,
  CourseRegistrationStatus,
  DocumentReviewStatus,
  EnrollmentStatus,
  InvoiceStatus,
  PaymentPolicyMode,
  Prisma,
  RegistrationStatus,
  RegistrationType,
  StudentStatus,
  TransferType,
} from '@prisma/client';
import PDFDocument from 'pdfkit';
import { PERMISSIONS } from '@zamedu/types';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import {
  assertValidEnrollmentTransition,
  assertValidRegistrationTransition,
  nextScopedSequence,
  recordLifecycleTransition,
} from '../admissions/workflow-transitions';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { fromCents, toCents } from '../finance/money.util';
import { StudentsService } from '../students/students.service';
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

const REGISTRATION_INCLUDE = {
  student: {
    select: { id: true, admissionNumber: true, firstName: true, lastName: true, status: true },
  },
  application: {
    select: {
      id: true,
      applicationNumber: true,
      firstName: true,
      lastName: true,
      status: true,
      guardianName: true,
      guardianPhone: true,
    },
  },
  campus: { select: { id: true, name: true, code: true } },
  academicYear: { select: { id: true, name: true, code: true } },
  term: { select: { id: true, name: true, code: true } },
  gradeLevel: { select: { id: true, name: true, code: true } },
  program: { select: { id: true, name: true, code: true } },
  invoice: {
    select: {
      id: true,
      invoiceNumber: true,
      totalAmount: true,
      paidAmount: true,
      balance: true,
      status: true,
      currency: true,
    },
  },
  documents: { include: { document: true }, orderBy: { createdAt: 'desc' as const } },
  approvals: { orderBy: { sequence: 'asc' as const } },
} satisfies Prisma.StudentRegistrationInclude;

@Injectable()
export class RegistrationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly studentsService: StudentsService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private runner(ctx: VerifiedTenantContext) {
    return ctx.isPlatformScope && !ctx.tenantId
      ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
          this.prisma.withPlatformContext(fn)
      : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
          this.prisma.withTenantContext(ctx.tenantId!, fn);
  }

  private async resolveScope(ctx: VerifiedTenantContext, requestedInstitutionId?: string) {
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
    return { tenantId, institutionId };
  }

  // ==========================================================================
  // REGISTRATION CONFIGURATIONS & STUDENT NUMBERING
  // ==========================================================================

  async listConfigs(
    ctx: VerifiedTenantContext,
    query: { institutionId?: string; educationLevelCode?: string },
  ) {
    const where: Prisma.RegistrationConfigurationWhereInput = {};
    if (query.educationLevelCode) {
      where.educationLevelCode = query.educationLevelCode.toUpperCase();
    }
    if (ctx.isPlatformScope && !ctx.tenantId) {
      if (query.institutionId) where.institutionId = query.institutionId;
      return this.prisma.withPlatformContext((tx) =>
        tx.registrationConfiguration.findMany({
          where,
          include: { items: { orderBy: { sequence: 'asc' } } },
          orderBy: [{ educationLevelCode: 'asc' }, { versionNumber: 'desc' }],
        }),
      );
    }
    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    where.tenantId = ctx.tenantId;
    const instId = query.institutionId ?? ctx.institutionId ?? undefined;
    if (instId) where.institutionId = instId;
    return this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.registrationConfiguration.findMany({
        where,
        include: { items: { orderBy: { sequence: 'asc' } } },
        orderBy: [{ educationLevelCode: 'asc' }, { versionNumber: 'desc' }],
      }),
    );
  }

  async createConfig(
    dto: CreateRegistrationConfigDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx, dto.institutionId);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      let institutionId = scope.institutionId;
      if (!institutionId) {
        const list = await tx.institution.findMany({ where: { tenantId: scope.tenantId }, take: 2 });
        if (list.length !== 1) throw new BadRequestException('institutionId is required');
        institutionId = list[0].id;
      }

      const levelCode = dto.educationLevelCode.trim().toUpperCase();
      const latest = await tx.registrationConfiguration.findFirst({
        where: { tenantId: scope.tenantId, institutionId, educationLevelCode: levelCode },
        orderBy: { versionNumber: 'desc' },
        select: { versionNumber: true },
      });
      const versionNumber = (latest?.versionNumber ?? 0) + 1;

      const created = await tx.registrationConfiguration.create({
        data: {
          tenantId: scope.tenantId,
          institutionId,
          educationLevelCode: levelCode,
          name: dto.name.trim(),
          versionNumber,
          approvalStages: (dto.approvalStages ?? [
            { name: 'Registrar Verification', sequence: 1, requiredPermission: 'students.registration.verify' },
            { name: 'Registrar Final Approval', sequence: 2, requiredPermission: 'students.registration.approve' },
          ]) as Prisma.InputJsonValue,
          paymentPolicy: dto.paymentPolicy ?? PaymentPolicyMode.PARTIAL_ALLOWED,
          minimumDepositAmount: dto.minimumDepositAmount ?? null,
          minimumDepositPercent: dto.minimumDepositPercent ?? null,
          allowPartialPayment: dto.allowPartialPayment ?? true,
          allowFeeOverride: dto.allowFeeOverride ?? true,
          registrationFeeStructureId: dto.registrationFeeStructureId ?? null,
          applicationFeeStructureId: dto.applicationFeeStructureId ?? null,
          studentNumberFormat: dto.studentNumberFormat?.trim() || '{INST}-{YEAR}-{SEQ:4}',
          studentNumberPadding: dto.studentNumberPadding ?? 4,
          registrationDeadline: dto.registrationDeadline ? new Date(dto.registrationDeadline) : null,
          requireReturningDocRecheck: dto.requireReturningDocRecheck ?? false,
          items: dto.items?.length
            ? {
                create: dto.items.map((item, i) => ({
                  code: item.code.trim().toUpperCase(),
                  label: item.label.trim(),
                  category: (item.category ?? 'DOCUMENT').toUpperCase(),
                  description: item.description ?? null,
                  isRequired: item.isRequired ?? true,
                  acceptedMimeTypes: (item.acceptedMimeTypes ?? ['application/pdf', 'image/jpeg', 'image/png']) as Prisma.InputJsonValue,
                  maxSizeBytes: item.maxSizeBytes ?? 5 * 1024 * 1024,
                  expiresInDays: item.expiresInDays ?? null,
                  sequence: item.sequence ?? i + 1,
                  config: (item.config ?? Prisma.JsonNull) as Prisma.InputJsonValue,
                })),
              }
            : undefined,
        },
        include: { items: { orderBy: { sequence: 'asc' } } },
      });

      await this.auditLogs.record(
        {
          tenantId: scope.tenantId,
          institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'REGISTRATION_CONFIG.CREATED',
          resourceType: 'RegistrationConfiguration',
          resourceId: created.id,
          metadata: { levelCode, versionNumber, paymentPolicy: created.paymentPolicy },
        },
        tx,
      );

      return created;
    });
  }

  async publishConfig(id: string, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    return this.runner(ctx)(async (tx) => {
      const cfg = await tx.registrationConfiguration.findUnique({ where: { id } });
      if (!cfg) throw new NotFoundException('Registration configuration not found');
      const updated = await tx.registrationConfiguration.update({
        where: { id },
        data: { isPublished: true, publishedAt: new Date() },
        include: { items: { orderBy: { sequence: 'asc' } } },
      });
      await this.auditLogs.record(
        {
          tenantId: cfg.tenantId,
          institutionId: cfg.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'REGISTRATION_CONFIG.PUBLISHED',
          resourceType: 'RegistrationConfiguration',
          resourceId: cfg.id,
        },
        tx,
      );
      return updated;
    });
  }

  async getNumberingConfig(institutionId: string, ctx: VerifiedTenantContext) {
    return this.runner(ctx)(async (tx) => {
      const inst = await tx.institution.findUnique({ where: { id: institutionId } });
      if (!inst) throw new NotFoundException('Institution not found');
      const settings = (inst.settings as Record<string, any> | null) ?? {};
      const format = settings?.studentNumbering?.format ?? '{INST}-{YEAR}-{SEQ:4}';
      const padding = settings?.studentNumbering?.padding ?? 4;
      const year = new Date().getFullYear();
      const campus = await tx.campus.findFirst({ where: { institutionId }, orderBy: { isPrimary: 'desc' } });
      const preview = format
        .replace('{INST}', inst.code.toUpperCase())
        .replace('{CAMPUS}', campus?.code?.toUpperCase() ?? 'MAIN')
        .replace('{YEAR}', String(year))
        .replace(/\{SEQ(?::(\d+))?\}/, (_m: string, p: string | undefined) =>
          '1'.padStart(p ? Number(p) : padding, '0'),
        );
      return { institutionId, institutionCode: inst.code, format, padding, preview };
    });
  }

  async updateNumberingConfig(
    institutionId: string,
    dto: UpdateStudentNumberingConfigDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    return this.runner(ctx)(async (tx) => {
      const inst = await tx.institution.findUnique({ where: { id: institutionId } });
      if (!inst) throw new NotFoundException('Institution not found');
      const current = (inst.settings as Record<string, any> | null) ?? {};
      const nextSettings = {
        ...current,
        studentNumbering: {
          format: dto.format.trim(),
          padding: dto.padding ?? 4,
          updatedAt: new Date().toISOString(),
        },
      };
      await tx.institution.update({
        where: { id: institutionId },
        data: { settings: nextSettings as Prisma.InputJsonValue },
      });
      await this.auditLogs.record(
        {
          tenantId: inst.tenantId,
          institutionId: inst.id,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'STUDENT_NUMBERING.CONFIGURED',
          resourceType: 'Institution',
          resourceId: inst.id,
          metadata: { format: dto.format.trim(), padding: dto.padding ?? 4 },
        },
        tx,
      );
      return this.getNumberingConfig(institutionId, ctx);
    });
  }

  // ==========================================================================
  // STUDENT REGISTRATIONS & RETURNING STUDENT WORKFLOW
  // ==========================================================================

  private isRegistrationStaff(ctx: VerifiedTenantContext): boolean {
    return (
      ctx.isPlatformScope ||
      ctx.permissions.has(PERMISSIONS.ADMISSIONS_MANAGE) ||
      ctx.permissions.has(PERMISSIONS.STUDENTS_REGISTRATION_VERIFY) ||
      ctx.permissions.has(PERMISSIONS.STUDENTS_REGISTRATION_APPROVE) ||
      ctx.permissions.has(PERMISSIONS.STUDENTS_REGISTRATION_CANCEL) ||
      ctx.permissions.has(PERMISSIONS.STUDENTS_REGISTRATION_CONFIGURE) ||
      ctx.permissions.has(PERMISSIONS.FINANCE_READ) ||
      ctx.permissions.has(PERMISSIONS.FINANCE_WRITE)
    );
  }

  private async buildSelfScopedRegistrationWhere(
    tx: Prisma.TransactionClient,
    tenantId: string,
    actor: AuthenticatedUser,
  ): Promise<Prisma.StudentRegistrationWhereInput> {
    const [students, guardians] = await Promise.all([
      tx.student.findMany({
        where: { tenantId, userId: actor.id },
        select: { id: true, email: true },
      }),
      tx.guardian.findMany({
        where: { tenantId, userId: actor.id },
        select: { id: true, phone: true, email: true },
      }),
    ]);

    const guardianIds = guardians.map((g) => g.id);
    const linkedStudentIds = guardianIds.length
      ? (
          await tx.studentGuardian.findMany({
            where: { tenantId, guardianId: { in: guardianIds } },
            select: { studentId: true },
          })
        ).map((sg) => sg.studentId)
      : [];

    const ownStudentIds = Array.from(
      new Set([...students.map((s) => s.id), ...linkedStudentIds]),
    );
    const matchers: Prisma.StudentRegistrationWhereInput[] = [];
    if (ownStudentIds.length > 0) {
      matchers.push({ studentId: { in: ownStudentIds } });
    }
    if (actor.email) {
      matchers.push({
        application: { guardianEmail: { equals: actor.email, mode: 'insensitive' } },
      });
    }
    for (const g of guardians) {
      if (g.phone) {
        matchers.push({ application: { guardianPhone: g.phone } });
      }
      if (g.email) {
        matchers.push({
          application: { guardianEmail: { equals: g.email, mode: 'insensitive' } },
        });
      }
    }
    return matchers.length > 0 ? { OR: matchers } : { id: '00000000-0000-0000-0000-000000000000' };
  }

  async listRegistrations(
    ctx: VerifiedTenantContext,
    query: {
      institutionId?: string;
      status?: RegistrationStatus;
      registrationType?: RegistrationType;
      search?: string;
      page?: number;
      limit?: number;
    },
    actor?: AuthenticatedUser,
  ) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 25));
    const skip = (page - 1) * limit;

    const where: Prisma.StudentRegistrationWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.registrationType) where.registrationType = query.registrationType;
    if (query.search) {
      where.OR = [
        { generatedStudentNumber: { contains: query.search, mode: 'insensitive' } },
        { student: { firstName: { contains: query.search, mode: 'insensitive' } } },
        { student: { lastName: { contains: query.search, mode: 'insensitive' } } },
        { student: { admissionNumber: { contains: query.search, mode: 'insensitive' } } },
        { application: { firstName: { contains: query.search, mode: 'insensitive' } } },
        { application: { lastName: { contains: query.search, mode: 'insensitive' } } },
        { application: { applicationNumber: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    if (ctx.isPlatformScope && !ctx.tenantId) {
      if (query.institutionId) where.institutionId = query.institutionId;
      const [data, total] = await this.prisma.withPlatformContext(async (tx) => [
        await tx.studentRegistration.findMany({
          where,
          include: REGISTRATION_INCLUDE,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        await tx.studentRegistration.count({ where }),
      ]);
      return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
    }

    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    where.tenantId = ctx.tenantId;
    const instId = query.institutionId ?? ctx.institutionId ?? undefined;
    if (instId) where.institutionId = instId;

    const [data, total] = await this.prisma.withTenantContext(ctx.tenantId, async (tx) => {
      let effectiveWhere: Prisma.StudentRegistrationWhereInput = where;
      if (actor && !this.isRegistrationStaff(ctx)) {
        const selfScope = await this.buildSelfScopedRegistrationWhere(tx, ctx.tenantId!, actor);
        effectiveWhere = { AND: [where, selfScope] };
      }
      return [
        await tx.studentRegistration.findMany({
          where: effectiveWhere,
          include: REGISTRATION_INCLUDE,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        await tx.studentRegistration.count({ where: effectiveWhere }),
      ];
    });

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async getRegistration(id: string, ctx: VerifiedTenantContext, actor?: AuthenticatedUser) {
    return this.runner(ctx)(async (tx) => {
      const reg = await tx.studentRegistration.findUnique({
        where: { id },
        include: REGISTRATION_INCLUDE,
      });
      if (!reg) throw new NotFoundException('Student registration not found');
      if (actor && !this.isRegistrationStaff(ctx)) {
        const selfScope = await this.buildSelfScopedRegistrationWhere(tx, reg.tenantId, actor);
        const allowed = await tx.studentRegistration.findFirst({
          where: { id: reg.id, AND: [selfScope] },
          select: { id: true },
        });
        if (!allowed) {
          throw new ForbiddenException('You are not authorised to view this registration record');
        }
      }
      const history = await tx.lifecycleStatusHistory.findMany({
        where: { tenantId: reg.tenantId, entityType: 'REGISTRATION', entityId: reg.id },
        orderBy: { createdAt: 'desc' },
      });
      return { ...reg, history };
    });
  }

  async initiateRegistration(
    dto: InitiateRegistrationDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx, dto.institutionId);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      let institutionId = scope.institutionId;
      let application = null;
      if (dto.applicationId) {
        application = await tx.admissionApplication.findUnique({ where: { id: dto.applicationId } });
        if (!application) throw new NotFoundException('Admission application not found');
        if (
          application.status !== AdmissionStatus.APPROVED &&
          application.status !== AdmissionStatus.OFFER_ACCEPTED
        ) {
          throw new BadRequestException(
            'Application must be APPROVED or OFFER_ACCEPTED before registration can begin',
          );
        }
        institutionId = application.institutionId;
      }
      if (!institutionId) {
        const list = await tx.institution.findMany({ where: { tenantId: scope.tenantId }, take: 2 });
        if (list.length !== 1) throw new BadRequestException('institutionId is required');
        institutionId = list[0].id;
      }

      const inst = await tx.institution.findUniqueOrThrow({ where: { id: institutionId } });
      const activeConfig = await tx.registrationConfiguration.findFirst({
        where: {
          tenantId: scope.tenantId,
          institutionId,
          isPublished: true,
          educationLevelCode: { in: [inst.type, 'ALL'] },
        },
        orderBy: { versionNumber: 'desc' },
      });

      const stages =
        Array.isArray(activeConfig?.approvalStages) &&
        (activeConfig.approvalStages as any[]).length > 0
          ? (activeConfig.approvalStages as any[])
          : [{ name: 'Registrar Final Approval', sequence: 1 }];

      const reg = await tx.studentRegistration.create({
        data: {
          tenantId: scope.tenantId,
          institutionId,
          applicationId: dto.applicationId ?? null,
          studentId: dto.studentId ?? null,
          configVersionId: activeConfig?.id ?? null,
          registrationType: dto.registrationType ?? RegistrationType.NEW_ADMISSION,
          academicYearId: dto.academicYearId ?? application?.academicYearId ?? null,
          termId: dto.termId ?? null,
          campusId: dto.campusId ?? application?.campusId ?? null,
          educationLevelId: dto.educationLevelId ?? application?.educationLevelId ?? null,
          gradeLevelId: dto.gradeLevelId ?? application?.targetGradeLevelId ?? null,
          programId: dto.programId ?? application?.programId ?? null,
          status: RegistrationStatus.REGISTRATION_PENDING,
          formResponses: (dto.formResponses ?? Prisma.JsonNull) as Prisma.InputJsonValue,
          consentSnapshot: (dto.consentSnapshot ?? Prisma.JsonNull) as Prisma.InputJsonValue,
          approvals: {
            create: stages.map((st, idx) => ({
              stageName: String(st.name ?? `Stage ${idx + 1}`),
              sequence: Number(st.sequence ?? idx + 1),
              status: 'PENDING',
            })),
          },
        },
        include: REGISTRATION_INCLUDE,
      });

      await recordLifecycleTransition(tx, {
        tenantId: scope.tenantId,
        entityType: 'REGISTRATION',
        entityId: reg.id,
        fromStatus: null,
        toStatus: RegistrationStatus.REGISTRATION_PENDING,
        actorUserId: actor.id,
        actorEmail: actor.email,
        reason: 'Student registration initiated',
      });

      return reg;
    });
  }

  /**
   * Dedicated returning-student re-registration workflow.
   * Skips admissions completely and preserves the student's permanent student number.
   */
  async initiateReturningRegistration(
    dto: InitiateReturningRegistrationDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    return this.runner(ctx)(async (tx) => {
      const student = await tx.student.findUnique({ where: { id: dto.studentId } });
      if (!student) throw new NotFoundException('Student not found');

      const unpaidInvoices = await tx.invoice.findMany({
        where: {
          tenantId: student.tenantId,
          studentId: student.id,
          status: { in: [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE] },
        },
        select: { id: true, invoiceNumber: true, balance: true, currency: true },
      });

      const outstandingBalanceCents = unpaidInvoices.reduce((s, i) => s + toCents(i.balance), 0n);

      const inst = await tx.institution.findUniqueOrThrow({ where: { id: student.institutionId } });
      const activeConfig = await tx.registrationConfiguration.findFirst({
        where: {
          tenantId: student.tenantId,
          institutionId: student.institutionId,
          isPublished: true,
          educationLevelCode: { in: [inst.type, 'ALL'] },
        },
        orderBy: { versionNumber: 'desc' },
      });

      const reg = await tx.studentRegistration.create({
        data: {
          tenantId: student.tenantId,
          institutionId: student.institutionId,
          studentId: student.id,
          configVersionId: activeConfig?.id ?? null,
          registrationType: RegistrationType.RETURNING_STUDENT,
          academicYearId: dto.academicYearId,
          termId: dto.termId ?? null,
          campusId: dto.campusId ?? student.campusId,
          gradeLevelId: dto.gradeLevelId ?? null,
          programId: dto.programId ?? student.primaryProgramId,
          status: RegistrationStatus.REGISTRATION_PENDING,
          generatedStudentNumber: student.admissionNumber, // Always preserve permanent number!
          feeCleared: outstandingBalanceCents === 0n,
          formResponses: {
            ...(dto.formResponses ?? {}),
            progressionType: dto.progressionType ?? 'PROMOTED',
            outstandingBalanceAtInitiation: fromCents(outstandingBalanceCents),
          } as Prisma.InputJsonValue,
          consentSnapshot: (dto.consentSnapshot ?? Prisma.JsonNull) as Prisma.InputJsonValue,
          approvals: {
            create: [
              { stageName: 'Returning Student Clearance & Approval', sequence: 1, status: 'PENDING' },
            ],
          },
        },
        include: REGISTRATION_INCLUDE,
      });

      await recordLifecycleTransition(tx, {
        tenantId: student.tenantId,
        entityType: 'REGISTRATION',
        entityId: reg.id,
        fromStatus: null,
        toStatus: RegistrationStatus.REGISTRATION_PENDING,
        actorUserId: actor.id,
        actorEmail: actor.email,
        reason: `Returning student registration initiated (${dto.progressionType ?? 'PROMOTED'})`,
      });

      return {
        registration: reg,
        outstandingInvoices: unpaidInvoices,
        outstandingBalance: fromCents(outstandingBalanceCents),
      };
    });
  }

  async saveDraft(
    id: string,
    dto: SaveRegistrationDraftDto,
    ctx: VerifiedTenantContext,
  ) {
    return this.runner(ctx)(async (tx) => {
      const reg = await tx.studentRegistration.findUnique({ where: { id } });
      if (!reg) throw new NotFoundException('Registration not found');
      if (reg.status === RegistrationStatus.REGISTERED || reg.status === RegistrationStatus.CANCELLED) {
        throw new BadRequestException(`Cannot edit registration in status ${reg.status}`);
      }
      const existingResponses = (reg.formResponses as Record<string, unknown> | null) ?? {};
      const existingConsents = (reg.consentSnapshot as Record<string, unknown> | null) ?? {};
      return tx.studentRegistration.update({
        where: { id },
        data: {
          campusId: dto.campusId ?? undefined,
          academicYearId: dto.academicYearId ?? undefined,
          termId: dto.termId ?? undefined,
          gradeLevelId: dto.gradeLevelId ?? undefined,
          programId: dto.programId ?? undefined,
          formResponses: dto.formResponses
            ? ({ ...existingResponses, ...dto.formResponses } as Prisma.InputJsonValue)
            : undefined,
          consentSnapshot: dto.consentSnapshot
            ? ({ ...existingConsents, ...dto.consentSnapshot } as Prisma.InputJsonValue)
            : undefined,
        },
        include: REGISTRATION_INCLUDE,
      });
    });
  }

  async attachDocument(
    registrationId: string,
    dto: AttachRegistrationDocumentDto,
    ctx: VerifiedTenantContext,
  ) {
    return this.runner(ctx)(async (tx) => {
      const reg = await tx.studentRegistration.findUnique({ where: { id: registrationId } });
      if (!reg) throw new NotFoundException('Registration not found');
      const doc = await tx.document.findUnique({ where: { id: dto.documentId } });
      if (!doc || doc.tenantId !== reg.tenantId) {
        throw new NotFoundException('Document not found in this tenant');
      }

      return tx.studentRegistrationDocument.create({
        data: {
          tenantId: reg.tenantId,
          registrationId: reg.id,
          applicationId: reg.applicationId,
          requirementItemId: dto.requirementItemId ?? null,
          admissionRequirementId: dto.admissionRequirementId ?? null,
          documentId: doc.id,
          label: dto.label.trim(),
          reviewStatus: DocumentReviewStatus.PENDING,
          expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        },
        include: { document: true },
      });
    });
  }

  async verifyDocument(
    registrationId: string,
    regDocId: string,
    dto: VerifyRegistrationDocumentDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    return this.runner(ctx)(async (tx) => {
      const regDoc = await tx.studentRegistrationDocument.findUnique({ where: { id: regDocId } });
      if (!regDoc || regDoc.registrationId !== registrationId) {
        throw new NotFoundException('Registration document not found');
      }
      const updated = await tx.studentRegistrationDocument.update({
        where: { id: regDocId },
        data: {
          reviewStatus: dto.reviewStatus,
          reviewedByUserId: actor.id,
          reviewedAt: new Date(),
          rejectionReason: dto.rejectionReason?.trim() ?? null,
        },
        include: { document: true },
      });
      await tx.document.update({
        where: { id: regDoc.documentId },
        data: {
          verifiedByUserId: actor.id,
          verifiedAt: dto.reviewStatus === DocumentReviewStatus.VERIFIED ? new Date() : null,
          rejectionReason: dto.rejectionReason?.trim() ?? null,
        },
      });
      return updated;
    });
  }

  async assessFees(
    registrationId: string,
    dto: AssessRegistrationFeeDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    return this.runner(ctx)(async (tx) => {
      const reg = await tx.studentRegistration.findUnique({
        where: { id: registrationId },
        include: { configVersion: true, application: true },
      });
      if (!reg) throw new NotFoundException('Registration not found');

      if (!reg.studentId && !reg.applicationId) {
        throw new BadRequestException('Registration must link to a student or application to assess fees');
      }

      // If no student record exists yet, create a preliminary profile only when assessing an invoice
      let studentId = reg.studentId;
      if (!studentId && reg.application) {
        const app = reg.application;
        const placeholderNum = await this.studentsService.generateAdmissionNumber(
          tx,
          reg.tenantId,
          reg.institutionId,
          { campusId: reg.campusId },
        );
        const st = await tx.student.create({
          data: {
            tenantId: reg.tenantId,
            institutionId: reg.institutionId,
            campusId: reg.campusId,
            admissionNumber: placeholderNum,
            firstName: app.firstName,
            middleName: app.middleName,
            lastName: app.lastName,
            dateOfBirth: app.dateOfBirth,
            gender: app.gender,
            email: app.email,
            phone: app.phone,
            address: app.address,
            primaryProgramId: reg.programId,
            status: StudentStatus.ACTIVE,
          },
        });
        studentId = st.id;
        await tx.studentRegistration.update({
          where: { id: reg.id },
          data: { studentId, generatedStudentNumber: placeholderNum },
        });
      }

      let academicYearId = reg.academicYearId;
      if (!academicYearId) {
        const curAy = await tx.academicYear.findFirst({
          where: { tenantId: reg.tenantId, institutionId: reg.institutionId },
          orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
        });
        if (!curAy) throw new BadRequestException('An academic year is required to generate an invoice');
        academicYearId = curAy.id;
      }

      const inst = await tx.institution.findUniqueOrThrow({ where: { id: reg.institutionId } });
      let totalAmount = dto.amount ? Number(dto.amount) : 0;
      const description = dto.description?.trim() || 'Student Registration Fee';

      if (dto.feeStructureId || reg.configVersion?.registrationFeeStructureId) {
        const fsId = dto.feeStructureId ?? reg.configVersion!.registrationFeeStructureId!;
        const feeStruct = await tx.feeStructure.findUnique({ where: { id: fsId } });
        if (feeStruct && !dto.amount) {
          totalAmount = Number(feeStruct.totalAmount);
        }
      }

      if (totalAmount <= 0) {
        // Zero fee -> mark cleared without creating an invoice
        const cleared = await tx.studentRegistration.update({
          where: { id: reg.id },
          data: { feeCleared: true },
          include: REGISTRATION_INCLUDE,
        });
        return { registration: cleared, invoice: null };
      }

      const year = new Date().getFullYear();
      const seq = await nextScopedSequence(tx, reg.tenantId, reg.institutionId, `REG-INV-${year}`);
      const invoiceNumber = `RINV-${year}-${String(seq).padStart(4, '0')}`;

      const invoice = await tx.invoice.create({
        data: {
          tenantId: reg.tenantId,
          institutionId: reg.institutionId,
          studentId: studentId!,
          academicYearId,
          termId: reg.termId,
          feeStructureId: dto.feeStructureId ?? reg.configVersion?.registrationFeeStructureId ?? null,
          invoiceNumber,
          currency: inst.currency,
          subtotal: totalAmount.toFixed(2),
          discountTotal: '0.00',
          totalAmount: totalAmount.toFixed(2),
          paidAmount: '0.00',
          balance: totalAmount.toFixed(2),
          status: InvoiceStatus.ISSUED,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          notes: `Assessed for registration ${reg.id}`,
          items: {
            create: [
              {
                description,
                quantity: 1,
                unitAmount: totalAmount.toFixed(2),
                lineTotal: totalAmount.toFixed(2),
              },
            ],
          },
        },
        include: { items: true },
      });

      const updatedReg = await tx.studentRegistration.update({
        where: { id: reg.id },
        data: {
          invoiceId: invoice.id,
          feeCleared: false,
          status: RegistrationStatus.PAYMENT_PENDING,
        },
        include: REGISTRATION_INCLUDE,
      });

      await recordLifecycleTransition(tx, {
        tenantId: reg.tenantId,
        entityType: 'REGISTRATION',
        entityId: reg.id,
        fromStatus: reg.status,
        toStatus: RegistrationStatus.PAYMENT_PENDING,
        actorUserId: actor.id,
        actorEmail: actor.email,
        reason: `Registration invoice ${invoiceNumber} issued (${inst.currency} ${totalAmount.toFixed(2)})`,
      });

      return { registration: updatedReg, invoice };
    });
  }

  async feeOverride(
    registrationId: string,
    dto: FeeOverrideDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    return this.runner(ctx)(async (tx) => {
      const reg = await tx.studentRegistration.findUnique({
        where: { id: registrationId },
        include: { configVersion: true },
      });
      if (!reg) throw new NotFoundException('Registration not found');
      if (reg.configVersion && !reg.configVersion.allowFeeOverride) {
        throw new ForbiddenException('Institutional policy does not allow fee overrides for this level');
      }
      const updated = await tx.studentRegistration.update({
        where: { id: registrationId },
        data: {
          feeCleared: true,
          feeOverrideByUserId: actor.id,
          feeOverrideReason: dto.reason.trim(),
        },
        include: REGISTRATION_INCLUDE,
      });
      await this.auditLogs.record(
        {
          tenantId: reg.tenantId,
          institutionId: reg.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'REGISTRATION.FEE_OVERRIDE_GRANTED',
          resourceType: 'StudentRegistration',
          resourceId: reg.id,
          metadata: { reason: dto.reason.trim() },
        },
        tx,
      );
      return updated;
    });
  }

  async submitRegistration(
    registrationId: string,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    return this.runner(ctx)(async (tx) => {
      const reg = await tx.studentRegistration.findUnique({
        where: { id: registrationId },
        include: { documents: true, invoice: true, configVersion: { include: { items: true } } },
      });
      if (!reg) throw new NotFoundException('Registration not found');

      const hasPendingDocs = reg.documents.some(
        (d) =>
          d.reviewStatus === DocumentReviewStatus.PENDING ||
          d.reviewStatus === DocumentReviewStatus.REJECTED,
      );
      const feeSatisfied = this.evaluatePaymentPolicy(reg);

      const nextStatus = hasPendingDocs
        ? RegistrationStatus.DOCUMENT_VERIFICATION_PENDING
        : !feeSatisfied
          ? RegistrationStatus.PAYMENT_PENDING
          : RegistrationStatus.AWAITING_APPROVAL;

      assertValidRegistrationTransition(reg.status, nextStatus);

      const updated = await tx.studentRegistration.update({
        where: { id: reg.id },
        data: { status: nextStatus, submittedAt: reg.submittedAt ?? new Date() },
        include: REGISTRATION_INCLUDE,
      });
      await recordLifecycleTransition(tx, {
        tenantId: reg.tenantId,
        entityType: 'REGISTRATION',
        entityId: reg.id,
        fromStatus: reg.status,
        toStatus: nextStatus,
        actorUserId: actor.id,
        actorEmail: actor.email,
        reason: 'Registration submitted for verification and approval',
      });
      return updated;
    });
  }

  private evaluatePaymentPolicy(reg: {
    feeCleared: boolean;
    configVersion: {
      paymentPolicy: PaymentPolicyMode;
      minimumDepositAmount: Prisma.Decimal | null;
      minimumDepositPercent: Prisma.Decimal | null;
    } | null;
    invoice: { totalAmount: Prisma.Decimal; paidAmount: Prisma.Decimal; balance: Prisma.Decimal } | null;
  }): boolean {
    if (reg.feeCleared) return true;
    if (!reg.invoice) return true;
    const policy = reg.configVersion?.paymentPolicy ?? PaymentPolicyMode.PARTIAL_ALLOWED;
    if (policy === PaymentPolicyMode.NOT_REQUIRED || policy === PaymentPolicyMode.OVERRIDE_ALLOWED) {
      return true;
    }
    const paid = toCents(reg.invoice.paidAmount);
    const total = toCents(reg.invoice.totalAmount);
    if (policy === PaymentPolicyMode.FULL_REQUIRED) {
      return paid >= total;
    }
    if (policy === PaymentPolicyMode.PARTIAL_ALLOWED) {
      return paid > 0n;
    }
    if (policy === PaymentPolicyMode.MINIMUM_DEPOSIT) {
      const minAmt = reg.configVersion?.minimumDepositAmount
        ? toCents(reg.configVersion.minimumDepositAmount)
        : null;
      const minPct = reg.configVersion?.minimumDepositPercent
        ? Number(reg.configVersion.minimumDepositPercent)
        : null;
      if (minAmt !== null) return paid >= minAmt;
      if (minPct !== null) return Number(paid) >= (Number(total) * minPct) / 100;
      return paid > 0n;
    }
    return false;
  }

  /**
   * Approves registration (idempotent) and atomically assigns a permanent student
   * number via `student_number_sequences`. Preserves existing student numbers for
   * returning students. Does NOT automatically enrol tertiary semesters!
   */
  async approveRegistration(
    registrationId: string,
    dto: ApproveRegistrationDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    return this.runner(ctx)(async (tx) => {
      const reg = await tx.studentRegistration.findUnique({
        where: { id: registrationId },
        include: {
          application: true,
          student: true,
          invoice: true,
          configVersion: true,
          documents: true,
          approvals: { orderBy: { sequence: 'asc' } },
        },
      });
      if (!reg) throw new NotFoundException('Registration not found');

      if (reg.status === RegistrationStatus.REGISTERED) {
        return reg; // Idempotent
      }

      if (!this.evaluatePaymentPolicy(reg)) {
        throw new BadRequestException(
          'Registration payment policy requirements are not yet met. Record a payment or grant an authorised fee override.',
        );
      }

      const rejectedDoc = reg.documents.find((d) => d.reviewStatus === DocumentReviewStatus.REJECTED);
      if (rejectedDoc) {
        throw new BadRequestException(
          `Cannot approve registration while document "${rejectedDoc.label}" is rejected`,
        );
      }

      // Mark pending approval stages as APPROVED
      await tx.studentRegistrationApproval.updateMany({
        where: { tenantId: reg.tenantId, registrationId: reg.id, status: 'PENDING' },
        data: {
          status: 'APPROVED',
          actorUserId: actor.id,
          reason: dto.reason?.trim() ?? 'Approved',
          decidedAt: new Date(),
        },
      });

      let studentId = reg.studentId;
      let studentNumber = reg.student?.admissionNumber ?? reg.generatedStudentNumber ?? null;

      if (!studentId) {
        if (!reg.application) {
          throw new BadRequestException(
            'Registration must have either an existing student or an accepted admission application',
          );
        }
        const app = reg.application;
        studentNumber = dto.customStudentNumber?.trim()
          ? dto.customStudentNumber.trim().toUpperCase()
          : await this.studentsService.generateAdmissionNumber(tx, reg.tenantId, reg.institutionId, {
              campusId: reg.campusId,
            });

        const createdStudent = await tx.student.create({
          data: {
            tenantId: reg.tenantId,
            institutionId: reg.institutionId,
            campusId: reg.campusId,
            admissionNumber: studentNumber,
            firstName: app.firstName,
            middleName: app.middleName,
            lastName: app.lastName,
            preferredName: app.preferredName,
            dateOfBirth: app.dateOfBirth,
            gender: app.gender,
            nationality: app.nationality,
            placeOfBirth: app.placeOfBirth,
            birthCertificateNumber: app.birthCertificateNumber,
            nrcNumber: app.nrcNumber,
            passportNumber: app.passportNumber,
            email: app.email,
            phone: app.phone,
            address: app.address,
            previousSchool: app.previousSchool,
            previousAcademicYear: app.previousAcademicYear,
            previousGradeOrProgram: app.previousGradeOrProgram,
            lastCompletedQualification: app.previousQualification,
            primaryProgramId: reg.programId ?? app.programId,
            admissionCategory: app.applicantType,
            registrationDate: new Date(),
            emergencyContactName: app.guardianName,
            emergencyContactPhone: app.guardianPhone,
            emergencyContactRelation: app.guardianRelationship,
            status: StudentStatus.ACTIVE,
          },
        });
        studentId = createdStudent.id;

        // Link guardian from application
        const parts = app.guardianName.trim().split(/\s+/);
        const gFirst = parts[0] || app.guardianName;
        const gLast = parts.slice(1).join(' ') || gFirst;
        let guardian = await tx.guardian.findFirst({
          where: { tenantId: reg.tenantId, institutionId: reg.institutionId, phone: app.guardianPhone },
        });
        if (!guardian) {
          guardian = await tx.guardian.create({
            data: {
              tenantId: reg.tenantId,
              institutionId: reg.institutionId,
              firstName: gFirst,
              lastName: gLast,
              phone: app.guardianPhone,
              email: app.guardianEmail,
              address: app.address,
            },
          });
        }
        await tx.studentGuardian.upsert({
          where: {
            tenantId_studentId_guardianId: {
              tenantId: reg.tenantId,
              studentId: createdStudent.id,
              guardianId: guardian.id,
            },
          },
          update: {},
          create: {
            tenantId: reg.tenantId,
            studentId: createdStudent.id,
            guardianId: guardian.id,
            relationship: app.guardianRelationship,
            isPrimary: true,
            isFinanciallyResponsible: true,
            isEmergencyContact: true,
            canPickup: true,
          },
        });

        await tx.admissionApplication.update({
          where: { id: app.id },
          data: { convertedStudentId: createdStudent.id },
        });
      }

      const updated = await tx.studentRegistration.update({
        where: { id: reg.id },
        data: {
          studentId,
          generatedStudentNumber: studentNumber,
          feeCleared: true,
          status: RegistrationStatus.REGISTERED,
          completedAt: new Date(),
        },
        include: REGISTRATION_INCLUDE,
      });

      await recordLifecycleTransition(tx, {
        tenantId: reg.tenantId,
        entityType: 'REGISTRATION',
        entityId: reg.id,
        fromStatus: reg.status,
        toStatus: RegistrationStatus.REGISTERED,
        actorUserId: actor.id,
        actorEmail: actor.email,
        reason: dto.reason?.trim() ?? `Registration approved — student number ${studentNumber}`,
      });

      await this.auditLogs.record(
        {
          tenantId: reg.tenantId,
          institutionId: reg.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'REGISTRATION.APPROVED',
          resourceType: 'StudentRegistration',
          resourceId: reg.id,
          metadata: { studentId, studentNumber, registrationType: reg.registrationType },
        },
        tx,
      );

      return updated;
    });
  }

  async cancelRegistration(
    registrationId: string,
    dto: CancelRegistrationDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    return this.runner(ctx)(async (tx) => {
      const reg = await tx.studentRegistration.findUnique({ where: { id: registrationId } });
      if (!reg) throw new NotFoundException('Registration not found');
      assertValidRegistrationTransition(reg.status, RegistrationStatus.CANCELLED);

      const updated = await tx.studentRegistration.update({
        where: { id: registrationId },
        data: { status: RegistrationStatus.CANCELLED, cancelledReason: dto.reason.trim() },
        include: REGISTRATION_INCLUDE,
      });
      await recordLifecycleTransition(tx, {
        tenantId: reg.tenantId,
        entityType: 'REGISTRATION',
        entityId: reg.id,
        fromStatus: reg.status,
        toStatus: RegistrationStatus.CANCELLED,
        actorUserId: actor.id,
        actorEmail: actor.email,
        reason: dto.reason.trim(),
      });
      return updated;
    });
  }

  async renderRegistrationPdf(
    registrationId: string,
    ctx: VerifiedTenantContext,
  ): Promise<{ filename: string; buffer: Buffer }> {
    const reg = await this.runner(ctx)(async (tx) => {
      const r = await tx.studentRegistration.findUnique({
        where: { id: registrationId },
        include: {
          ...REGISTRATION_INCLUDE,
          institution: true,
        },
      });
      if (!r) throw new NotFoundException('Registration not found');
      return r;
    });

    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 45 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const primary = reg.institution.primaryColor || '#173B65';
      doc.rect(0, 0, doc.page.width, 86).fill(primary);
      doc.fillColor('#FFFFFF').fontSize(18).font('Helvetica-Bold').text(reg.institution.name.toUpperCase(), 45, 22);
      doc.fontSize(10).font('Helvetica').text('OFFICIAL STUDENT REGISTRATION SUMMARY', 45, 48);

      doc.fillColor('#172033').fontSize(11).font('Helvetica-Bold').text('Registration Details', 45, 110);
      doc.fontSize(10).font('Helvetica');
      const fullName = reg.student
        ? `${reg.student.firstName} ${reg.student.lastName}`
        : reg.application
          ? `${reg.application.firstName} ${reg.application.lastName}`
          : '—';
      doc.text(`Student Name: ${fullName}`, 45, 132);
      doc.text(`Student Number: ${reg.generatedStudentNumber ?? reg.student?.admissionNumber ?? 'Pending'}`, 45, 148);
      doc.text(`Registration Type: ${reg.registrationType}`, 45, 164);
      doc.text(`Status: ${reg.status}`, 45, 180);
      doc.text(`Campus: ${reg.campus?.name ?? '—'}`, 45, 196);
      doc.text(`Academic Year: ${reg.academicYear?.name ?? '—'}`, 45, 212);
      doc.text(`Programme / Grade: ${reg.program?.name ?? reg.gradeLevel?.name ?? '—'}`, 45, 228);
      doc.text(`Fee Clearance: ${reg.feeCleared ? 'CLEARED' : 'PENDING'}`, 45, 244);
      doc.text(`Completed At: ${reg.completedAt ? reg.completedAt.toISOString().slice(0, 10) : '—'}`, 45, 260);

      doc.font('Helvetica-Bold').text('Submitted Documents', 45, 292);
      let y = 312;
      doc.font('Helvetica');
      for (const d of reg.documents) {
        doc.text(`• ${d.label} — ${d.reviewStatus}`, 52, y);
        y += 16;
      }
      if (reg.documents.length === 0) {
        doc.text('• No documents attached yet', 52, y);
      }
      doc.end();
    });

    const safeNum = (reg.generatedStudentNumber ?? reg.id.slice(0, 8)).replace(/[^A-Za-z0-9_-]/g, '_');
    return { filename: `ZAMEDU-Registration-${safeNum}.pdf`, buffer };
  }

  // ==========================================================================
  // ACADEMIC ENROLMENTS (ANNUAL + TERTIARY SEMESTER) & COURSE REGISTRATION
  // ==========================================================================

  async listEnrollments(
    ctx: VerifiedTenantContext,
    query: {
      institutionId?: string;
      academicYearId?: string;
      termId?: string;
      campusId?: string;
      gradeLevelId?: string;
      programId?: string;
      studentId?: string;
      status?: EnrollmentStatus;
    },
  ) {
    const where: Prisma.EnrollmentWhereInput = {};
    if (query.academicYearId) where.academicYearId = query.academicYearId;
    if (query.termId) where.termId = query.termId;
    if (query.campusId) where.campusId = query.campusId;
    if (query.gradeLevelId) where.gradeLevelId = query.gradeLevelId;
    if (query.programId) where.programId = query.programId;
    if (query.studentId) where.studentId = query.studentId;
    if (query.status) where.status = query.status;

    const include = {
      student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
      academicYear: { select: { id: true, name: true, code: true } },
      term: { select: { id: true, name: true, code: true } },
      campus: { select: { id: true, name: true, code: true } },
      gradeLevel: { select: { id: true, name: true, code: true } },
      program: { select: { id: true, name: true, code: true } },
      classGroup: { select: { id: true, name: true, code: true } },
      stream: { select: { id: true, name: true, code: true } },
      courseRegistrations: {
        include: {
          courseOffering: {
            include: { course: { select: { id: true, code: true, name: true, creditValue: true } } },
          },
        },
      },
    };

    if (ctx.isPlatformScope && !ctx.tenantId) {
      if (query.institutionId) where.institutionId = query.institutionId;
      return this.prisma.withPlatformContext((tx) =>
        tx.enrollment.findMany({ where, include, orderBy: { createdAt: 'desc' }, take: 200 }),
      );
    }
    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    where.tenantId = ctx.tenantId;
    const instId = query.institutionId ?? ctx.institutionId ?? undefined;
    if (instId) where.institutionId = instId;
    return this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.enrollment.findMany({ where, include, orderBy: { createdAt: 'desc' }, take: 200 }),
    );
  }

  async createEnrollment(
    dto: CreateAcademicEnrollmentDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    return this.runner(ctx)(async (tx) => {
      const student = await tx.student.findUnique({ where: { id: dto.studentId } });
      if (!student) throw new NotFoundException('Student not found');

      const existing = await tx.enrollment.findFirst({
        where: {
          tenantId: student.tenantId,
          studentId: student.id,
          academicYearId: dto.academicYearId,
          termId: dto.termId ?? null,
        },
      });
      if (existing) {
        throw new ConflictException(
          dto.termId
            ? 'Student is already enrolled for this semester/term'
            : 'Student is already enrolled for this academic year',
        );
      }

      const status = dto.status ?? EnrollmentStatus.ACTIVE;
      const enrollment = await tx.enrollment.create({
        data: {
          tenantId: student.tenantId,
          institutionId: student.institutionId,
          studentId: student.id,
          academicYearId: dto.academicYearId,
          termId: dto.termId ?? null,
          campusId: dto.campusId,
          gradeLevelId: dto.gradeLevelId,
          programId: dto.programId ?? student.primaryProgramId,
          classGroupId: dto.classGroupId ?? null,
          streamId: dto.streamId ?? null,
          registrationId: dto.registrationId ?? null,
          entryType: dto.entryType ?? RegistrationType.NEW_ADMISSION,
          studyMode: dto.studyMode ?? null,
          intakeLabel: dto.intakeLabel ?? null,
          selectedSubjectIds: (dto.selectedSubjectIds ?? Prisma.JsonNull) as Prisma.InputJsonValue,
          status,
          activatedAt: status === EnrollmentStatus.ACTIVE ? new Date() : null,
        },
        include: {
          student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
          academicYear: { select: { id: true, name: true, code: true } },
          term: { select: { id: true, name: true, code: true } },
          gradeLevel: { select: { id: true, name: true, code: true } },
          program: { select: { id: true, name: true, code: true } },
          classGroup: { select: { id: true, name: true, code: true } },
        },
      });

      await recordLifecycleTransition(tx, {
        tenantId: student.tenantId,
        entityType: 'ENROLMENT',
        entityId: enrollment.id,
        fromStatus: null,
        toStatus: status,
        actorUserId: actor.id,
        actorEmail: actor.email,
        reason: dto.termId ? 'Semester enrolment created' : 'Academic year enrolment created',
      });
      return enrollment;
    });
  }

  async updateEnrollmentStatus(
    enrollmentId: string,
    dto: UpdateEnrollmentStatusDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    return this.runner(ctx)(async (tx) => {
      const existing = await tx.enrollment.findUnique({ where: { id: enrollmentId } });
      if (!existing) throw new NotFoundException('Enrollment not found');
      assertValidEnrollmentTransition(existing.status, dto.status);
      const updated = await tx.enrollment.update({
        where: { id: enrollmentId },
        data: {
          status: dto.status,
          statusReason: dto.reason?.trim() ?? existing.statusReason,
          activatedAt:
            dto.status === EnrollmentStatus.ACTIVE && !existing.activatedAt
              ? new Date()
              : existing.activatedAt,
        },
      });
      await recordLifecycleTransition(tx, {
        tenantId: existing.tenantId,
        entityType: 'ENROLMENT',
        entityId: existing.id,
        fromStatus: existing.status,
        toStatus: dto.status,
        actorUserId: actor.id,
        actorEmail: actor.email,
        reason: dto.reason?.trim() ?? null,
      });
      return updated;
    });
  }

  async assignSubjects(
    enrollmentId: string,
    dto: AssignEnrollmentSubjectsDto,
    ctx: VerifiedTenantContext,
  ) {
    return this.runner(ctx)(async (tx) => {
      const existing = await tx.enrollment.findUnique({ where: { id: enrollmentId } });
      if (!existing) throw new NotFoundException('Enrollment not found');
      return tx.enrollment.update({
        where: { id: enrollmentId },
        data: { selectedSubjectIds: dto.subjectIds as Prisma.InputJsonValue },
      });
    });
  }

  async listCourseOfferings(
    ctx: VerifiedTenantContext,
    query: { institutionId?: string; academicYearId?: string; termId?: string },
  ) {
    const where: Prisma.CourseOfferingWhereInput = {};
    if (query.academicYearId) where.academicYearId = query.academicYearId;
    if (query.termId) where.termId = query.termId;

    const include = {
      course: { include: { program: { select: { id: true, name: true, code: true } } } },
      academicYear: { select: { id: true, name: true, code: true } },
      term: { select: { id: true, name: true, code: true } },
      campus: { select: { id: true, name: true, code: true } },
      instructor: { select: { id: true, firstName: true, lastName: true } },
      _count: { select: { registrations: true } },
    };

    if (ctx.isPlatformScope && !ctx.tenantId) {
      if (query.institutionId) where.institutionId = query.institutionId;
      return this.prisma.withPlatformContext((tx) => tx.courseOffering.findMany({ where, include }));
    }
    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    where.tenantId = ctx.tenantId;
    const instId = query.institutionId ?? ctx.institutionId ?? undefined;
    if (instId) where.institutionId = instId;
    return this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.courseOffering.findMany({ where, include }),
    );
  }

  async createCourseOffering(dto: CreateCourseOfferingDto, ctx: VerifiedTenantContext) {
    const scope = await this.resolveScope(ctx, dto.institutionId);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const course = await tx.course.findUnique({ where: { id: dto.courseId }, include: { program: true } });
      if (!course || course.tenantId !== scope.tenantId) {
        throw new NotFoundException('Course not found');
      }
      return tx.courseOffering.create({
        data: {
          tenantId: scope.tenantId,
          institutionId: course.program.institutionId,
          courseId: course.id,
          academicYearId: dto.academicYearId,
          termId: dto.termId ?? null,
          campusId: dto.campusId ?? null,
          instructorId: dto.instructorId ?? null,
          capacity: dto.capacity ?? null,
        },
        include: {
          course: { include: { program: { select: { id: true, name: true, code: true } } } },
          academicYear: { select: { id: true, name: true, code: true } },
          term: { select: { id: true, name: true, code: true } },
          campus: { select: { id: true, name: true, code: true } },
        },
      });
    });
  }

  async registerCourse(
    enrollmentId: string,
    dto: RegisterCourseDto,
    ctx: VerifiedTenantContext,
  ) {
    return this.runner(ctx)(async (tx) => {
      const enroll = await tx.enrollment.findUnique({ where: { id: enrollmentId } });
      if (!enroll) throw new NotFoundException('Enrollment not found');
      const offering = await tx.courseOffering.findUnique({
        where: { id: dto.courseOfferingId },
        include: { course: true },
      });
      if (!offering || offering.tenantId !== enroll.tenantId) {
        throw new NotFoundException('Course offering not found');
      }

      const dup = await tx.studentCourseRegistration.findUnique({
        where: {
          tenantId_enrollmentId_courseOfferingId: {
            tenantId: enroll.tenantId,
            enrollmentId: enroll.id,
            courseOfferingId: offering.id,
          },
        },
      });
      if (dup && dup.status !== CourseRegistrationStatus.DROPPED) {
        throw new ConflictException('Student is already registered for this course offering');
      }

      if (dup && dup.status === CourseRegistrationStatus.DROPPED) {
        return tx.studentCourseRegistration.update({
          where: { id: dup.id },
          data: {
            status: dto.status ?? CourseRegistrationStatus.REGISTERED,
            exemptionReason: dto.exemptionReason?.trim() ?? null,
            droppedAt: null,
          },
          include: { courseOffering: { include: { course: true } } },
        });
      }

      return tx.studentCourseRegistration.create({
        data: {
          tenantId: enroll.tenantId,
          enrollmentId: enroll.id,
          studentId: enroll.studentId,
          courseOfferingId: offering.id,
          status: dto.status ?? CourseRegistrationStatus.REGISTERED,
          creditValue: offering.course.creditValue,
          exemptionReason: dto.exemptionReason?.trim() ?? null,
        },
        include: { courseOffering: { include: { course: true } } },
      });
    });
  }

  async dropCourse(enrollmentId: string, regId: string, ctx: VerifiedTenantContext) {
    return this.runner(ctx)(async (tx) => {
      const existing = await tx.studentCourseRegistration.findUnique({ where: { id: regId } });
      if (!existing || existing.enrollmentId !== enrollmentId) {
        throw new NotFoundException('Course registration not found');
      }
      return tx.studentCourseRegistration.update({
        where: { id: regId },
        data: { status: CourseRegistrationStatus.DROPPED, droppedAt: new Date() },
      });
    });
  }

  // ==========================================================================
  // STUDENT TRANSFERS & MOVEMENT (PRESERVES STUDENT NUMBER & ACADEMIC HISTORY)
  // ==========================================================================

  async listTransfers(
    ctx: VerifiedTenantContext,
    query: { institutionId?: string; studentId?: string },
  ) {
    const where: Prisma.StudentTransferRecordWhereInput = {};
    if (query.studentId) where.studentId = query.studentId;
    const include = {
      student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
      fromCampus: { select: { id: true, name: true } },
      toCampus: { select: { id: true, name: true } },
      fromGradeLevel: { select: { id: true, name: true } },
      toGradeLevel: { select: { id: true, name: true } },
      fromProgram: { select: { id: true, name: true } },
      toProgram: { select: { id: true, name: true } },
    };
    if (ctx.isPlatformScope && !ctx.tenantId) {
      if (query.institutionId) where.institutionId = query.institutionId;
      return this.prisma.withPlatformContext((tx) =>
        tx.studentTransferRecord.findMany({ where, include, orderBy: { createdAt: 'desc' } }),
      );
    }
    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    where.tenantId = ctx.tenantId;
    const instId = query.institutionId ?? ctx.institutionId ?? undefined;
    if (instId) where.institutionId = instId;
    return this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.studentTransferRecord.findMany({ where, include, orderBy: { createdAt: 'desc' } }),
    );
  }

  async createTransfer(
    studentId: string,
    dto: CreateStudentTransferDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    return this.runner(ctx)(async (tx) => {
      const student = await tx.student.findUnique({
        where: { id: studentId },
        include: {
          enrollments: {
            where: { status: EnrollmentStatus.ACTIVE },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      });
      if (!student) throw new NotFoundException('Student not found');
      const activeEnroll = student.enrollments[0];

      const transfer = await tx.studentTransferRecord.create({
        data: {
          tenantId: student.tenantId,
          institutionId: student.institutionId,
          studentId: student.id,
          transferType: dto.transferType,
          status: 'PENDING',
          fromCampusId: student.campusId,
          toCampusId: dto.toCampusId ?? null,
          fromGradeLevelId: activeEnroll?.gradeLevelId ?? null,
          toGradeLevelId: dto.toGradeLevelId ?? null,
          fromClassGroupId: activeEnroll?.classGroupId ?? null,
          toClassGroupId: dto.toClassGroupId ?? null,
          fromProgramId: student.primaryProgramId,
          toProgramId: dto.toProgramId ?? null,
          externalInstitutionName: dto.externalInstitutionName?.trim() ?? null,
          consentDocumentId: dto.consentDocumentId ?? null,
          effectiveDate: new Date(dto.effectiveDate),
          reason: dto.reason.trim(),
        },
      });

      await recordLifecycleTransition(tx, {
        tenantId: student.tenantId,
        entityType: 'TRANSFER',
        entityId: transfer.id,
        fromStatus: null,
        toStatus: 'PENDING',
        actorUserId: actor.id,
        actorEmail: actor.email,
        reason: dto.reason.trim(),
        metadata: { transferType: dto.transferType },
      });

      return transfer;
    });
  }

  async approveTransfer(
    studentId: string,
    transferId: string,
    dto: ApproveTransferDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    return this.runner(ctx)(async (tx) => {
      const transfer = await tx.studentTransferRecord.findUnique({ where: { id: transferId } });
      if (!transfer || transfer.studentId !== studentId) {
        throw new NotFoundException('Transfer record not found');
      }
      if (transfer.status !== 'PENDING') {
        throw new BadRequestException(`Transfer is already ${transfer.status}`);
      }

      const approve = dto.approve !== false;
      const updated = await tx.studentTransferRecord.update({
        where: { id: transferId },
        data: {
          status: approve ? 'APPROVED' : 'REJECTED',
          approvedByUserId: actor.id,
          approvedAt: new Date(),
        },
      });

      if (approve) {
        // Student number is NEVER regenerated on transfer
        const studentUpdate: Prisma.StudentUpdateInput = {};
        if (transfer.toCampusId) studentUpdate.campus = { connect: { id: transfer.toCampusId } };
        if (transfer.toProgramId) studentUpdate.primaryProgram = { connect: { id: transfer.toProgramId } };

        if (transfer.transferType === TransferType.TRANSFER_OUT) {
          studentUpdate.status = StudentStatus.TRANSFERRED;
          studentUpdate.statusReason = transfer.reason;
          studentUpdate.statusChangedAt = new Date();
          await tx.enrollment.updateMany({
            where: { tenantId: transfer.tenantId, studentId, status: EnrollmentStatus.ACTIVE },
            data: { status: EnrollmentStatus.TRANSFERRED },
          });
        } else if (transfer.transferType === TransferType.WITHDRAWAL) {
          studentUpdate.status = StudentStatus.WITHDRAWN;
          studentUpdate.statusReason = transfer.reason;
          studentUpdate.statusChangedAt = new Date();
          await tx.enrollment.updateMany({
            where: { tenantId: transfer.tenantId, studentId, status: EnrollmentStatus.ACTIVE },
            data: { status: EnrollmentStatus.WITHDRAWN },
          });
        } else if (transfer.transferType === TransferType.READMISSION) {
          studentUpdate.status = StudentStatus.ACTIVE;
          studentUpdate.statusReason = transfer.reason;
          studentUpdate.statusChangedAt = new Date();
        } else {
          // Class/campus/grade/programme change updates current active enrolment while keeping history
          const enrollUpdate: Prisma.EnrollmentUncheckedUpdateManyInput = {};
          if (transfer.toCampusId) enrollUpdate.campusId = transfer.toCampusId;
          if (transfer.toGradeLevelId) enrollUpdate.gradeLevelId = transfer.toGradeLevelId;
          if (transfer.toClassGroupId) enrollUpdate.classGroupId = transfer.toClassGroupId;
          if (transfer.toProgramId) enrollUpdate.programId = transfer.toProgramId;
          if (Object.keys(enrollUpdate).length > 0) {
            await tx.enrollment.updateMany({
              where: { tenantId: transfer.tenantId, studentId, status: EnrollmentStatus.ACTIVE },
              data: enrollUpdate,
            });
          }
        }

        if (Object.keys(studentUpdate).length > 0) {
          await tx.student.update({ where: { id: studentId }, data: studentUpdate });
        }
      }

      await recordLifecycleTransition(tx, {
        tenantId: transfer.tenantId,
        entityType: 'TRANSFER',
        entityId: transfer.id,
        fromStatus: 'PENDING',
        toStatus: updated.status,
        actorUserId: actor.id,
        actorEmail: actor.email,
        reason: dto.notes?.trim() ?? transfer.reason,
      });

      await this.auditLogs.record(
        {
          tenantId: transfer.tenantId,
          institutionId: transfer.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: approve ? 'STUDENT.TRANSFER_APPROVED' : 'STUDENT.TRANSFER_REJECTED',
          resourceType: 'StudentTransferRecord',
          resourceId: transfer.id,
          metadata: { studentId, transferType: transfer.transferType },
        },
        tx,
      );

      return updated;
    });
  }

  // ==========================================================================
  // REPORTING & ANALYTICS (JSON + CSV)
  // ==========================================================================

  async getReport(ctx: VerifiedTenantContext, institutionId?: string) {
    const scopeInstId = institutionId ?? ctx.institutionId ?? undefined;
    const baseWhere = (tenantId?: string) => ({
      ...(tenantId ? { tenantId } : {}),
      ...(scopeInstId ? { institutionId: scopeInstId } : {}),
    });

    const queryFn = async (tx: Prisma.TransactionClient, tenantId?: string) => {
      const w = baseWhere(tenantId);
      const [apps, regs, enrollments, regDocs, transfers, courseRegs] = await Promise.all([
        tx.admissionApplication.findMany({
          where: w,
          include: {
            campus: { select: { name: true } },
            educationLevel: { select: { name: true } },
          },
        }),
        tx.studentRegistration.findMany({ where: w }),
        tx.enrollment.findMany({
          where: w,
          include: {
            gradeLevel: { select: { name: true } },
            program: { select: { name: true } },
          },
        }),
        tx.studentRegistrationDocument.findMany({
          where: {
            ...(tenantId ? { tenantId } : {}),
            reviewStatus: { in: [DocumentReviewStatus.PENDING, DocumentReviewStatus.REJECTED] },
          },
        }),
        tx.studentTransferRecord.findMany({ where: w }),
        tx.studentCourseRegistration.findMany({
          where: {
            ...(tenantId ? { tenantId } : {}),
            status: CourseRegistrationStatus.REGISTERED,
          },
          include: { courseOffering: { include: { course: { select: { code: true, name: true } } } } },
        }),
      ]);

      const countBy = (items: string[]) => {
        const m = new Map<string, number>();
        for (const k of items) m.set(k, (m.get(k) ?? 0) + 1);
        return Array.from(m.entries()).map(([k, count]) => ({ key: k, count }));
      };

      const courseMap = new Map<string, { courseCode: string; courseName: string; count: number }>();
      for (const cr of courseRegs) {
        const c = cr.courseOffering.course;
        const entry = courseMap.get(c.code) ?? { courseCode: c.code, courseName: c.name, count: 0 };
        entry.count += 1;
        courseMap.set(c.code, entry);
      }

      return {
        totals: {
          applicationsReceived: apps.length,
          applicationsApproved: apps.filter((a) =>
            ([AdmissionStatus.APPROVED, AdmissionStatus.OFFER_ISSUED, AdmissionStatus.OFFER_ACCEPTED, AdmissionStatus.ENROLLED] as string[]).includes(a.status),
          ).length,
          applicationsRejected: apps.filter((a) => a.status === AdmissionStatus.REJECTED).length,
          applicationsPending: apps.filter((a) =>
            ([AdmissionStatus.DRAFT, AdmissionStatus.SUBMITTED, AdmissionStatus.UNDER_REVIEW, AdmissionStatus.DOCUMENTS_PENDING, AdmissionStatus.ASSESSMENT_PENDING] as string[]).includes(a.status),
          ).length,
          newRegistrations: regs.filter((r) => r.registrationType === RegistrationType.NEW_ADMISSION).length,
          returningRegistrations: regs.filter((r) => r.registrationType === RegistrationType.RETURNING_STUDENT).length,
          activeEnrolments: enrollments.filter((e) => e.status === EnrollmentStatus.ACTIVE).length,
          incompleteDocuments: regDocs.length,
          outstandingRegistrationFees: regs.filter((r) => !r.feeCleared && r.status !== RegistrationStatus.CANCELLED).length,
          transfersAndWithdrawals: transfers.length,
        },
        applicationsByStatus: countBy(apps.map((a) => a.status)).map((x) => ({ status: x.key, count: x.count })),
        applicationsByEducationLevel: countBy(apps.map((a) => a.educationLevel?.name ?? 'General')).map((x) => ({ level: x.key, count: x.count })),
        applicationsByCampus: countBy(apps.map((a) => a.campus?.name ?? 'Unassigned')).map((x) => ({ campus: x.key, count: x.count })),
        enrolmentsByGradeLevel: countBy(enrollments.map((e) => e.gradeLevel.name)).map((x) => ({ gradeLevel: x.key, count: x.count })),
        enrolmentsByProgram: countBy(enrollments.filter((e) => e.program).map((e) => e.program!.name)).map((x) => ({ program: x.key, count: x.count })),
        courseEnrolments: Array.from(courseMap.values()),
      };
    };

    if (ctx.isPlatformScope && !ctx.tenantId) {
      return this.prisma.withPlatformContext((tx) => queryFn(tx));
    }
    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    return this.prisma.withTenantContext(ctx.tenantId, (tx) => queryFn(tx, ctx.tenantId!));
  }
}
