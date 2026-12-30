import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AdmissionStatus,
  DocumentOwnerType,
  DocumentReviewStatus,
  EnrollmentStatus,
  Gender,
  OfferStatus,
  Prisma,
  RegistrationStatus,
  RegistrationType,
} from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import PDFDocument from 'pdfkit';
import { PERMISSIONS } from '@zamedu/types';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { StudentsService } from '../students/students.service';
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
import {
  assertValidAdmissionTransition,
  nextScopedSequence,
  recordLifecycleTransition,
} from './workflow-transitions';

const APPLICATION_INCLUDE = {
  campus: { select: { id: true, name: true, code: true } },
  academicYear: { select: { id: true, name: true, code: true } },
  educationLevel: { select: { id: true, name: true, code: true } },
  targetGradeLevel: { select: { id: true, name: true, code: true } },
  program: { select: { id: true, name: true, code: true } },
  formVersion: {
    select: {
      id: true,
      name: true,
      educationLevelCode: true,
      versionNumber: true,
      requirements: { orderBy: { sequence: 'asc' as const } },
    },
  },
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
  offers: {
    orderBy: { createdAt: 'desc' as const },
    include: {
      program: { select: { id: true, name: true, code: true } },
      gradeLevel: { select: { id: true, name: true, code: true } },
      campus: { select: { id: true, name: true, code: true } },
      academicYear: { select: { id: true, name: true, code: true } },
    },
  },
  reviews: { orderBy: { createdAt: 'desc' as const } },
  documents: {
    include: { document: true },
    orderBy: { createdAt: 'desc' as const },
  },
  registrations: {
    select: { id: true, status: true, generatedStudentNumber: true, completedAt: true },
  },
} satisfies Prisma.AdmissionApplicationInclude;

@Injectable()
export class AdmissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly studentsService: StudentsService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private async resolveTenantScope(ctx: VerifiedTenantContext, institutionId?: string) {
    let tenantId = ctx.tenantId;
    let resolvedInstId = institutionId ?? ctx.institutionId ?? undefined;
    if (!tenantId && ctx.isPlatformScope && resolvedInstId) {
      const inst = await this.prisma.withPlatformContext((tx) =>
        tx.institution.findUnique({ where: { id: resolvedInstId } }),
      );
      if (!inst) throw new NotFoundException('Institution not found');
      tenantId = inst.tenantId;
      resolvedInstId = inst.id;
    }
    if (!tenantId) {
      throw new BadRequestException('Tenant context or institutionId is required');
    }
    return { tenantId, institutionId: resolvedInstId };
  }

  private runner(ctx: VerifiedTenantContext) {
    return ctx.isPlatformScope && !ctx.tenantId
      ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
          this.prisma.withPlatformContext(fn)
      : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
          this.prisma.withTenantContext(ctx.tenantId!, fn);
  }

  // ==========================================================================
  // VERSIONED ADMISSION FORM DEFINITIONS
  // ==========================================================================

  async listFormVersions(
    ctx: VerifiedTenantContext,
    query: { institutionId?: string; educationLevelCode?: string },
  ) {
    const where: Prisma.AdmissionFormVersionWhereInput = {};
    if (query.educationLevelCode) {
      where.educationLevelCode = query.educationLevelCode.toUpperCase();
    }
    if (ctx.isPlatformScope && !ctx.tenantId) {
      if (query.institutionId) where.institutionId = query.institutionId;
      return this.prisma.withPlatformContext((tx) =>
        tx.admissionFormVersion.findMany({
          where,
          include: { requirements: { orderBy: { sequence: 'asc' } } },
          orderBy: [{ educationLevelCode: 'asc' }, { versionNumber: 'desc' }],
        }),
      );
    }
    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    where.tenantId = ctx.tenantId;
    const instId = query.institutionId ?? ctx.institutionId ?? undefined;
    if (instId) where.institutionId = instId;
    return this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.admissionFormVersion.findMany({
        where,
        include: { requirements: { orderBy: { sequence: 'asc' } } },
        orderBy: [{ educationLevelCode: 'asc' }, { versionNumber: 'desc' }],
      }),
    );
  }

  async createFormVersion(
    dto: CreateAdmissionFormVersionDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveTenantScope(ctx, dto.institutionId);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      let institutionId = scope.institutionId;
      if (!institutionId) {
        const list = await tx.institution.findMany({ where: { tenantId: scope.tenantId }, take: 2 });
        if (list.length !== 1) throw new BadRequestException('institutionId is required');
        institutionId = list[0].id;
      }

      const levelCode = dto.educationLevelCode.trim().toUpperCase();
      const latest = await tx.admissionFormVersion.findFirst({
        where: { tenantId: scope.tenantId, institutionId, educationLevelCode: levelCode },
        orderBy: { versionNumber: 'desc' },
        select: { versionNumber: true },
      });
      const versionNumber = (latest?.versionNumber ?? 0) + 1;

      const created = await tx.admissionFormVersion.create({
        data: {
          tenantId: scope.tenantId,
          institutionId,
          educationLevelCode: levelCode,
          name: dto.name.trim(),
          versionNumber,
          personalFieldsConfig: (dto.personalFieldsConfig ?? Prisma.JsonNull) as Prisma.InputJsonValue,
          customQuestions: (dto.customQuestions ?? []) as Prisma.InputJsonValue,
          consentForms: (dto.consentForms ?? []) as Prisma.InputJsonValue,
          subjectCombinationRules: (dto.subjectCombinationRules ?? Prisma.JsonNull) as Prisma.InputJsonValue,
          eligibilityRules: (dto.eligibilityRules ?? Prisma.JsonNull) as Prisma.InputJsonValue,
          requirements: dto.requirements?.length
            ? {
                create: dto.requirements.map((r, i) => ({
                  code: r.code.trim().toUpperCase(),
                  label: r.label.trim(),
                  category: (r.category ?? 'DOCUMENT').toUpperCase(),
                  description: r.description ?? null,
                  isRequired: r.isRequired ?? true,
                  acceptedMimeTypes: (r.acceptedMimeTypes ?? ['application/pdf', 'image/jpeg', 'image/png']) as Prisma.InputJsonValue,
                  maxSizeBytes: r.maxSizeBytes ?? 5 * 1024 * 1024,
                  expiresInDays: r.expiresInDays ?? null,
                  sequence: r.sequence ?? i + 1,
                  config: (r.config ?? Prisma.JsonNull) as Prisma.InputJsonValue,
                })),
              }
            : undefined,
        },
        include: { requirements: { orderBy: { sequence: 'asc' } } },
      });

      await this.auditLogs.record(
        {
          tenantId: scope.tenantId,
          institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'ADMISSION_FORM_VERSION.CREATED',
          resourceType: 'AdmissionFormVersion',
          resourceId: created.id,
          metadata: { levelCode, versionNumber },
        },
        tx,
      );

      return created;
    });
  }

  async publishFormVersion(id: string, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    return this.runner(ctx)(async (tx) => {
      const form = await tx.admissionFormVersion.findUnique({ where: { id } });
      if (!form) throw new NotFoundException('Admission form version not found');
      const updated = await tx.admissionFormVersion.update({
        where: { id },
        data: { isPublished: true, publishedAt: new Date() },
        include: { requirements: { orderBy: { sequence: 'asc' } } },
      });
      await this.auditLogs.record(
        {
          tenantId: form.tenantId,
          institutionId: form.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'ADMISSION_FORM_VERSION.PUBLISHED',
          resourceType: 'AdmissionFormVersion',
          resourceId: form.id,
          metadata: { levelCode: form.educationLevelCode, versionNumber: form.versionNumber },
        },
        tx,
      );
      return updated;
    });
  }

  // ==========================================================================
  // APPLICATIONS LIST, DETAIL, CREATE, PUBLIC SUBMIT, DRAFT UPDATE, SUBMIT
  // ==========================================================================

  private isAdmissionsStaff(ctx: VerifiedTenantContext): boolean {
    return (
      ctx.isPlatformScope ||
      ctx.permissions.has(PERMISSIONS.ADMISSIONS_MANAGE) ||
      ctx.permissions.has(PERMISSIONS.ADMISSIONS_APPLICATION_REVIEW) ||
      ctx.permissions.has(PERMISSIONS.ADMISSIONS_APPLICATION_APPROVE) ||
      ctx.permissions.has(PERMISSIONS.ADMISSIONS_APPLICATION_REJECT) ||
      ctx.permissions.has(PERMISSIONS.STUDENTS_REGISTRATION_CONFIGURE)
    );
  }

  private async buildSelfScopedAdmissionWhere(
    tx: Prisma.TransactionClient,
    tenantId: string,
    actor: AuthenticatedUser,
  ): Promise<Prisma.AdmissionApplicationWhereInput> {
    const [guardians, students] = await Promise.all([
      tx.guardian.findMany({
        where: { tenantId, userId: actor.id },
        select: { phone: true, email: true },
      }),
      tx.student.findMany({
        where: { tenantId, userId: actor.id },
        select: { id: true, email: true },
      }),
    ]);

    const matchers: Prisma.AdmissionApplicationWhereInput[] = [];
    if (actor.email) {
      matchers.push({ guardianEmail: { equals: actor.email, mode: 'insensitive' } });
    }
    for (const g of guardians) {
      if (g.phone) matchers.push({ guardianPhone: g.phone });
      if (g.email) matchers.push({ guardianEmail: { equals: g.email, mode: 'insensitive' } });
    }
    for (const s of students) {
      matchers.push({ convertedStudentId: s.id });
      if (s.email) matchers.push({ guardianEmail: { equals: s.email, mode: 'insensitive' } });
    }
    return matchers.length > 0 ? { OR: matchers } : { id: '00000000-0000-0000-0000-000000000000' };
  }

  async findAll(
    ctx: VerifiedTenantContext,
    query: {
      search?: string;
      status?: AdmissionStatus;
      institutionId?: string;
      campusId?: string;
      educationLevelId?: string;
      programId?: string;
      page?: number;
      limit?: number;
    },
    actor?: AuthenticatedUser,
  ) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.AdmissionApplicationWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.campusId) where.campusId = query.campusId;
    if (query.educationLevelId) where.educationLevelId = query.educationLevelId;
    if (query.programId) where.programId = query.programId;
    if (query.search) {
      where.OR = [
        { applicationNumber: { contains: query.search, mode: 'insensitive' } },
        { firstName: { contains: query.search, mode: 'insensitive' } },
        { lastName: { contains: query.search, mode: 'insensitive' } },
        { guardianName: { contains: query.search, mode: 'insensitive' } },
        { guardianPhone: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (ctx.isPlatformScope && !ctx.tenantId) {
      if (query.institutionId) where.institutionId = query.institutionId;
      const [data, total] = await this.prisma.withPlatformContext(async (tx) => [
        await tx.admissionApplication.findMany({
          where,
          include: APPLICATION_INCLUDE,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        await tx.admissionApplication.count({ where }),
      ]);
      return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
    }

    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    where.tenantId = ctx.tenantId;
    const instId = query.institutionId ?? ctx.institutionId ?? undefined;
    if (instId) where.institutionId = instId;

    const [data, total] = await this.prisma.withTenantContext(ctx.tenantId, async (tx) => {
      let effectiveWhere: Prisma.AdmissionApplicationWhereInput = where;
      if (actor && !this.isAdmissionsStaff(ctx)) {
        const selfScope = await this.buildSelfScopedAdmissionWhere(tx, ctx.tenantId!, actor);
        effectiveWhere = { AND: [where, selfScope] };
      }
      return [
        await tx.admissionApplication.findMany({
          where: effectiveWhere,
          include: APPLICATION_INCLUDE,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        await tx.admissionApplication.count({ where: effectiveWhere }),
      ];
    });

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string, ctx: VerifiedTenantContext, actor?: AuthenticatedUser) {
    return this.runner(ctx)(async (tx) => {
      const app = await tx.admissionApplication.findUnique({
        where: { id },
        include: APPLICATION_INCLUDE,
      });
      if (!app) throw new NotFoundException('Admission application not found');
      if (actor && !this.isAdmissionsStaff(ctx)) {
        const selfScope = await this.buildSelfScopedAdmissionWhere(tx, app.tenantId, actor);
        const allowed = await tx.admissionApplication.findFirst({
          where: { id: app.id, AND: [selfScope] },
          select: { id: true },
        });
        if (!allowed) {
          throw new ForbiddenException('You are not authorised to view this admission application');
        }
      }
      const history = await tx.lifecycleStatusHistory.findMany({
        where: { tenantId: app.tenantId, entityType: 'ADMISSION', entityId: app.id },
        orderBy: { createdAt: 'desc' },
      });
      return { ...app, history };
    });
  }

  async create(
    dto: CreateAdmissionApplicationDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser | null,
  ) {
    const scope = await this.resolveTenantScope(ctx, dto.institutionId);
    return this.createForTenant(scope.tenantId, scope.institutionId, dto, actor);
  }

  async getPublicInstitutionInfo(institutionSlug: string) {
    const inst = await this.prisma.withPlatformContext(async (tx) => {
      const found = await tx.institution.findFirst({
        where: { slug: institutionSlug, isActive: true },
        select: {
          id: true,
          tenantId: true,
          name: true,
          code: true,
          slug: true,
          type: true,
          motto: true,
          email: true,
          phone: true,
          address: true,
          city: true,
          primaryColor: true,
          secondaryColor: true,
          logoUrl: true,
          currency: true,
          settings: true,
          tenant: { select: { slug: true } },
        },
      });
      if (!found) return null;

      const [campuses, academicYears, gradeLevels, programs] = await Promise.all([
        tx.campus.findMany({
          where: { tenantId: found.tenantId, institutionId: found.id, isActive: true },
          select: { id: true, name: true, code: true },
          orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }],
        }),
        tx.academicYear.findMany({
          where: { tenantId: found.tenantId, institutionId: found.id },
          select: { id: true, name: true, code: true, isCurrent: true },
          orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
        }),
        tx.gradeLevel.findMany({
          where: { tenantId: found.tenantId, institutionId: found.id },
          select: { id: true, name: true, code: true, sequence: true },
          orderBy: { sequence: 'asc' },
        }),
        tx.program.findMany({
          where: { tenantId: found.tenantId, institutionId: found.id },
          select: { id: true, name: true, code: true, awardLevel: true, durationYears: true },
          orderBy: { name: 'asc' },
        }),
      ]);

      const settingsObj = (found.settings as Record<string, unknown> | null) ?? {};
      const admissionsCfg = (settingsObj.admissions as Record<string, unknown> | null) ?? {};
      const applicationFee =
        typeof admissionsCfg.applicationFee === 'number' || typeof admissionsCfg.applicationFee === 'string'
          ? Number(admissionsCfg.applicationFee)
          : null;
      const paymentInstructions =
        typeof admissionsCfg.procedure === 'string' ? admissionsCfg.procedure : null;

      return {
        name: found.name,
        code: found.code,
        slug: found.slug,
        tenantSlug: found.tenant.slug,
        type: found.type,
        motto: found.motto,
        email: found.email,
        phone: found.phone,
        address: found.address,
        city: found.city,
        primaryColor: found.primaryColor,
        secondaryColor: found.secondaryColor,
        logoUrl: found.logoUrl,
        currency: found.currency,
        applicationFee,
        paymentInstructions,
        campuses,
        academicYears,
        gradeLevels,
        programs,
      };
    });

    if (!inst) {
      throw new NotFoundException('Institution not found or not accepting online applications');
    }
    return inst;
  }

  async createPublic(institutionSlug: string, dto: CreateAdmissionApplicationDto) {
    const inst = await this.prisma.withPlatformContext((tx) =>
      tx.institution.findFirst({ where: { slug: institutionSlug, isActive: true } }),
    );
    if (!inst) {
      throw new NotFoundException('Institution not found or not accepting applications');
    }
    return this.createForTenant(inst.tenantId, inst.id, { ...dto, saveAsDraft: false }, null);
  }

  private async createForTenant(
    tenantId: string,
    requestedInstId: string | undefined,
    dto: CreateAdmissionApplicationDto,
    actor: AuthenticatedUser | null,
  ) {
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      let institutionId = requestedInstId;
      if (!institutionId) {
        const institutions = await tx.institution.findMany({ where: { tenantId }, take: 2 });
        if (institutions.length !== 1) throw new BadRequestException('institutionId is required');
        institutionId = institutions[0].id;
      } else {
        const inst = await tx.institution.findUnique({ where: { id: institutionId } });
        if (!inst || inst.tenantId !== tenantId) {
          throw new ForbiddenException('Institution does not belong to the active tenant');
        }
      }

      const inst = await tx.institution.findUniqueOrThrow({ where: { id: institutionId } });

      // Pin active published form version (never silently alter submitted applications later)
      let formVersionId = dto.formVersionId ?? null;
      if (!formVersionId) {
        const levelCode = inst.type;
        const publishedForm = await tx.admissionFormVersion.findFirst({
          where: {
            tenantId,
            institutionId,
            isPublished: true,
            educationLevelCode: { in: [levelCode, 'ALL'] },
          },
          orderBy: { versionNumber: 'desc' },
          select: { id: true },
        });
        formVersionId = publishedForm?.id ?? null;
      }

      const year = new Date().getFullYear();
      const seq = await nextScopedSequence(tx, tenantId, institutionId, `APP-${year}`);
      const applicationNumber = `APP-${year}-${String(seq).padStart(4, '0')}`;
      const initialStatus = dto.saveAsDraft ? AdmissionStatus.DRAFT : AdmissionStatus.SUBMITTED;

      const sanitizedPayment = dto.paymentSubmission
        ? {
            method: String(dto.paymentSubmission.method ?? 'PAY_AT_CAMPUS').slice(0, 40),
            reference: dto.paymentSubmission.reference
              ? String(dto.paymentSubmission.reference).trim().slice(0, 120)
              : null,
            payerName: dto.paymentSubmission.payerName
              ? String(dto.paymentSubmission.payerName).trim().slice(0, 140)
              : null,
            payerPhone: dto.paymentSubmission.payerPhone
              ? String(dto.paymentSubmission.payerPhone).trim().slice(0, 40)
              : null,
            amountDeclared: dto.paymentSubmission.amountDeclared
              ? String(dto.paymentSubmission.amountDeclared).trim().slice(0, 30)
              : null,
            submittedAt: new Date().toISOString(),
            // Never treat a client-submitted payment reference as proof of settlement!
            verificationStatus: 'PENDING_VERIFICATION',
          }
        : undefined;

      const mergedCustomResponses: Record<string, unknown> = {
        ...(dto.customResponses ?? {}),
        ...(sanitizedPayment ? { paymentSubmission: sanitizedPayment } : {}),
      };

      const application = await tx.admissionApplication.create({
        data: {
          tenantId,
          institutionId,
          campusId: dto.campusId || null,
          academicYearId: dto.academicYearId || null,
          educationLevelId: dto.educationLevelId || null,
          targetGradeLevelId: dto.targetGradeLevelId || null,
          programId: dto.programId || null,
          formVersionId,
          applicationNumber,
          applicantType: dto.applicantType ?? 'NEW',
          firstName: dto.firstName.trim(),
          middleName: dto.middleName?.trim() || null,
          lastName: dto.lastName.trim(),
          preferredName: dto.preferredName?.trim() || null,
          dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
          gender: dto.gender ?? Gender.UNSPECIFIED,
          nationality: dto.nationality?.trim() || null,
          placeOfBirth: dto.placeOfBirth?.trim() || null,
          birthCertificateNumber: dto.birthCertificateNumber?.trim() || null,
          nrcNumber: dto.nrcNumber?.trim() || null,
          passportNumber: dto.passportNumber?.trim() || null,
          email: dto.email?.trim().toLowerCase() || null,
          phone: dto.phone?.trim() || null,
          address: dto.address?.trim() || null,
          previousSchool: dto.previousSchool?.trim() || null,
          previousAcademicYear: dto.previousAcademicYear?.trim() || null,
          previousGradeOrProgram: dto.previousGradeOrProgram?.trim() || null,
          previousQualification: dto.previousQualification?.trim() || null,
          previousExamBoard: dto.previousExamBoard?.trim() || null,
          previousExamYear: dto.previousExamYear ?? null,
          previousExamResults: (dto.previousExamResults ?? Prisma.JsonNull) as Prisma.InputJsonValue,
          studyMode: dto.studyMode?.trim() || null,
          intakeLabel: dto.intakeLabel?.trim() || null,
          entryRoute: dto.entryRoute?.trim() || null,
          sponsorshipType: dto.sponsorshipType?.trim() || null,
          subjectPreferences: (dto.subjectPreferences ?? Prisma.JsonNull) as Prisma.InputJsonValue,
          customResponses:
            Object.keys(mergedCustomResponses).length > 0
              ? (mergedCustomResponses as Prisma.InputJsonValue)
              : (Prisma.JsonNull as unknown as Prisma.InputJsonValue),
          consentSnapshot: (dto.consentSnapshot ?? Prisma.JsonNull) as Prisma.InputJsonValue,
          guardianName: dto.guardianName.trim(),
          guardianRelationship: dto.guardianRelationship?.trim() || 'Parent',
          guardianPhone: dto.guardianPhone.trim(),
          guardianEmail: dto.guardianEmail?.trim().toLowerCase() || null,
          admissionFeeAmount: dto.admissionFeeAmount ?? null,
          status: initialStatus,
          submittedAt: initialStatus === AdmissionStatus.SUBMITTED ? new Date() : null,
        },
        include: APPLICATION_INCLUDE,
      });

      // Persist uploaded supporting documents privately into .private-storage + documents table
      if (dto.documents && dto.documents.length > 0) {
        const allowedMimes = new Set([
          'application/pdf',
          'image/png',
          'image/jpeg',
          'image/webp',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ]);
        const storageRoot = path.resolve(process.cwd(), '.private-storage');
        for (const docInput of dto.documents.slice(0, 8)) {
          const mime = docInput.mimeType.trim().toLowerCase();
          if (!allowedMimes.has(mime)) {
            throw new BadRequestException(
              `File type "${mime}" is not permitted for "${docInput.label}". Allowed: PDF, PNG, JPEG, WEBP, DOCX.`,
            );
          }
          const bytes = Buffer.from(docInput.contentBase64, 'base64');
          if (bytes.byteLength === 0 || bytes.byteLength > 5 * 1024 * 1024) {
            throw new BadRequestException(
              `Document "${docInput.label}" must be between 1 byte and 5 MB.`,
            );
          }
          const safeName =
            docInput.fileName
              .replace(/^.*[/\\]/, '')
              .replace(/[^a-zA-Z0-9._-]/g, '_')
              .replace(/^\.+/, '')
              .slice(0, 160) || 'document.bin';
          const storageKey = `tenants/${tenantId}/${institutionId}/admission/${application.id}/${randomUUID()}-${safeName}`;
          const fullPath = path.resolve(storageRoot, storageKey);
          if (!fullPath.startsWith(storageRoot + path.sep)) {
            throw new ForbiddenException('Invalid document path');
          }
          fs.mkdirSync(path.dirname(fullPath), { recursive: true });
          fs.writeFileSync(fullPath, bytes);
          const checksum = createHash('sha256').update(bytes).digest('hex');

          const doc = await tx.document.create({
            data: {
              tenantId,
              institutionId,
              ownerType: DocumentOwnerType.ADMISSION,
              ownerId: application.id,
              fileName: safeName,
              mimeType: mime,
              sizeBytes: bytes.byteLength,
              storageProvider: process.env.OBJECT_STORAGE_PROVIDER || 'LOCAL_PRIVATE',
              storageKey,
              storageAccessScope: 'PRIVATE',
              sha256Checksum: checksum,
              uploadedByUserId: actor?.id ?? null,
              isConfidential: true,
            },
          });

          await tx.studentRegistrationDocument.create({
            data: {
              tenantId,
              applicationId: application.id,
              documentId: doc.id,
              label: docInput.label.trim().slice(0, 150),
              reviewStatus: DocumentReviewStatus.PENDING,
            },
          });
        }
      }

      await recordLifecycleTransition(tx, {
        tenantId,
        entityType: 'ADMISSION',
        entityId: application.id,
        fromStatus: null,
        toStatus: initialStatus,
        actorUserId: actor?.id ?? null,
        actorEmail: actor?.email ?? dto.guardianEmail ?? null,
        reason: initialStatus === AdmissionStatus.DRAFT ? 'Application saved as draft' : 'Application submitted',
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId,
          actorUserId: actor?.id ?? undefined,
          actorEmail: actor?.email ?? dto.guardianEmail ?? 'public-applicant',
          action: initialStatus === AdmissionStatus.DRAFT ? 'ADMISSION.DRAFT_SAVED' : 'ADMISSION.SUBMITTED',
          resourceType: 'AdmissionApplication',
          resourceId: application.id,
          metadata: { applicationNumber: application.applicationNumber, publicSubmission: !actor },
        },
        tx,
      );

      return application;
    });
  }

  async updateDraft(
    id: string,
    dto: UpdateAdmissionDraftDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    return this.runner(ctx)(async (tx) => {
      const existing = await tx.admissionApplication.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('Admission application not found');
      if (
        existing.status !== AdmissionStatus.DRAFT &&
        existing.status !== AdmissionStatus.DOCUMENTS_PENDING
      ) {
        throw new BadRequestException(
          `Only DRAFT or DOCUMENTS_PENDING applications can be edited (current: ${existing.status})`,
        );
      }
      return tx.admissionApplication.update({
        where: { id },
        data: {
          campusId: dto.campusId ?? undefined,
          academicYearId: dto.academicYearId ?? undefined,
          targetGradeLevelId: dto.targetGradeLevelId ?? undefined,
          programId: dto.programId ?? undefined,
          firstName: dto.firstName?.trim(),
          lastName: dto.lastName?.trim(),
          previousSchool: dto.previousSchool?.trim(),
          nrcNumber: dto.nrcNumber?.trim(),
          birthCertificateNumber: dto.birthCertificateNumber?.trim(),
          passportNumber: dto.passportNumber?.trim(),
          studyMode: dto.studyMode?.trim(),
          intakeLabel: dto.intakeLabel?.trim(),
          subjectPreferences: dto.subjectPreferences
            ? (dto.subjectPreferences as Prisma.InputJsonValue)
            : undefined,
          customResponses: dto.customResponses
            ? (dto.customResponses as Prisma.InputJsonValue)
            : undefined,
          consentSnapshot: dto.consentSnapshot
            ? (dto.consentSnapshot as Prisma.InputJsonValue)
            : undefined,
        },
        include: APPLICATION_INCLUDE,
      });
    });
  }

  async submitDraft(id: string, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    return this.runner(ctx)(async (tx) => {
      const existing = await tx.admissionApplication.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('Admission application not found');
      assertValidAdmissionTransition(existing.status, AdmissionStatus.SUBMITTED);

      const updated = await tx.admissionApplication.update({
        where: { id },
        data: { status: AdmissionStatus.SUBMITTED, submittedAt: new Date() },
        include: APPLICATION_INCLUDE,
      });
      await recordLifecycleTransition(tx, {
        tenantId: existing.tenantId,
        entityType: 'ADMISSION',
        entityId: existing.id,
        fromStatus: existing.status,
        toStatus: AdmissionStatus.SUBMITTED,
        actorUserId: actor.id,
        actorEmail: actor.email,
        reason: 'Draft submitted for review',
      });
      return updated;
    });
  }

  // ==========================================================================
  // REVIEWS (DOCUMENT CHECK / INTERVIEW / ENTRANCE EXAM) & DECISIONS
  // ==========================================================================

  async addReview(
    applicationId: string,
    dto: CreateAdmissionReviewDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    return this.runner(ctx)(async (tx) => {
      const app = await tx.admissionApplication.findUnique({ where: { id: applicationId } });
      if (!app) throw new NotFoundException('Admission application not found');

      const review = await tx.admissionReview.create({
        data: {
          tenantId: app.tenantId,
          applicationId: app.id,
          stage: dto.stage.trim().toUpperCase(),
          score: dto.score ?? null,
          maxScore: dto.maxScore ?? null,
          outcome: dto.outcome.trim().toUpperCase(),
          notes: dto.notes?.trim() ?? null,
          scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
          completedAt: dto.completedAt ? new Date(dto.completedAt) : new Date(),
          reviewerUserId: actor.id,
        },
      });

      await this.auditLogs.record(
        {
          tenantId: app.tenantId,
          institutionId: app.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'ADMISSION.REVIEW_RECORDED',
          resourceType: 'AdmissionApplication',
          resourceId: app.id,
          metadata: { stage: review.stage, outcome: review.outcome, score: dto.score ?? null },
        },
        tx,
      );

      return review;
    });
  }

  async review(
    id: string,
    dto: ReviewAdmissionDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    if (dto.status === AdmissionStatus.ENROLLED) {
      throw new BadRequestException(
        'Use the offer/registration workflow (or legacy /convert endpoint) to register an approved applicant',
      );
    }

    return this.runner(ctx)(async (tx) => {
      const existing = await tx.admissionApplication.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('Admission application not found');
      if (existing.status === AdmissionStatus.ENROLLED) {
        throw new ConflictException('Application has already been converted to a student');
      }

      assertValidAdmissionTransition(existing.status, dto.status);

      const updated = await tx.admissionApplication.update({
        where: { id },
        data: {
          status: dto.status,
          reviewNotes: dto.reviewNotes?.trim() ?? existing.reviewNotes,
          admissionFeePaid:
            dto.admissionFeePaid !== undefined ? dto.admissionFeePaid : existing.admissionFeePaid,
          deferredUntil: dto.deferredUntil ? new Date(dto.deferredUntil) : existing.deferredUntil,
          reviewedByUserId: actor.id,
          reviewedAt: new Date(),
        },
        include: APPLICATION_INCLUDE,
      });

      await recordLifecycleTransition(tx, {
        tenantId: existing.tenantId,
        entityType: 'ADMISSION',
        entityId: existing.id,
        fromStatus: existing.status,
        toStatus: dto.status,
        actorUserId: actor.id,
        actorEmail: actor.email,
        reason: dto.reviewNotes?.trim() ?? null,
      });

      await this.auditLogs.record(
        {
          tenantId: existing.tenantId,
          institutionId: existing.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: `ADMISSION.${dto.status}`,
          resourceType: 'AdmissionApplication',
          resourceId: existing.id,
          metadata: { applicationNumber: existing.applicationNumber, reviewNotes: dto.reviewNotes },
        },
        tx,
      );

      return updated;
    });
  }

  // ==========================================================================
  // FORMAL OFFER LETTERS (SEPARATE FROM REGISTRATION & ENROLMENT)
  // ==========================================================================

  async issueOffer(
    applicationId: string,
    dto: CreateAdmissionOfferDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    return this.runner(ctx)(async (tx) => {
      const app = await tx.admissionApplication.findUnique({ where: { id: applicationId } });
      if (!app) throw new NotFoundException('Admission application not found');
      if (
        app.status !== AdmissionStatus.APPROVED &&
        app.status !== AdmissionStatus.OFFER_ISSUED
      ) {
        throw new BadRequestException(
          `Offers can only be issued for APPROVED applications (current: ${app.status})`,
        );
      }

      const year = new Date().getFullYear();
      const seq = await nextScopedSequence(tx, app.tenantId, app.institutionId, `OFR-${year}`);
      const offerNumber = `OFR-${year}-${String(seq).padStart(4, '0')}`;

      const offer = await tx.admissionOffer.create({
        data: {
          tenantId: app.tenantId,
          institutionId: app.institutionId,
          applicationId: app.id,
          offerNumber,
          programId: dto.programId ?? app.programId ?? null,
          gradeLevelId: dto.gradeLevelId ?? app.targetGradeLevelId ?? null,
          campusId: dto.campusId ?? app.campusId ?? null,
          academicYearId: dto.academicYearId ?? app.academicYearId ?? null,
          termId: dto.termId ?? null,
          studyMode: dto.studyMode ?? app.studyMode ?? null,
          intakeLabel: dto.intakeLabel ?? app.intakeLabel ?? null,
          conditions: dto.conditions?.trim() ?? null,
          status: OfferStatus.ISSUED,
          expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        },
        include: {
          program: { select: { id: true, name: true, code: true } },
          gradeLevel: { select: { id: true, name: true, code: true } },
          campus: { select: { id: true, name: true, code: true } },
          academicYear: { select: { id: true, name: true, code: true } },
        },
      });

      if (app.status !== AdmissionStatus.OFFER_ISSUED) {
        await tx.admissionApplication.update({
          where: { id: app.id },
          data: { status: AdmissionStatus.OFFER_ISSUED },
        });
        await recordLifecycleTransition(tx, {
          tenantId: app.tenantId,
          entityType: 'ADMISSION',
          entityId: app.id,
          fromStatus: app.status,
          toStatus: AdmissionStatus.OFFER_ISSUED,
          actorUserId: actor.id,
          actorEmail: actor.email,
          reason: `Offer letter ${offerNumber} issued`,
        });
      }

      await this.auditLogs.record(
        {
          tenantId: app.tenantId,
          institutionId: app.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'ADMISSION.OFFER_ISSUED',
          resourceType: 'AdmissionOffer',
          resourceId: offer.id,
          metadata: { applicationId: app.id, offerNumber },
        },
        tx,
      );

      return offer;
    });
  }

  /**
   * Accepting an offer transitions AdmissionStatus to OFFER_ACCEPTED and creates
   * a StudentRegistration in REGISTRATION_PENDING. It does NOT create an active
   * academic Enrollment — preserving the 3-stage separation rule.
   */
  async respondToOffer(
    applicationId: string,
    offerId: string,
    dto: RespondAdmissionOfferDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    return this.runner(ctx)(async (tx) => {
      const app = await tx.admissionApplication.findUnique({ where: { id: applicationId } });
      if (!app) throw new NotFoundException('Admission application not found');
      const offer = await tx.admissionOffer.findUnique({ where: { id: offerId } });
      if (!offer || offer.applicationId !== app.id) {
        throw new NotFoundException('Admission offer not found');
      }

      // Idempotent guard on repeated acceptance
      if (dto.response === 'ACCEPT' && offer.status === OfferStatus.ACCEPTED) {
        const existingReg = await tx.studentRegistration.findFirst({
          where: { tenantId: app.tenantId, applicationId: app.id },
        });
        return { offer, registration: existingReg, alreadyProcessed: true };
      }

      if (offer.status !== OfferStatus.ISSUED) {
        throw new BadRequestException(`Offer is already in terminal state: ${offer.status}`);
      }

      if (dto.response === 'ACCEPT') {
        const updatedOffer = await tx.admissionOffer.update({
          where: { id: offer.id },
          data: {
            status: OfferStatus.ACCEPTED,
            respondedAt: new Date(),
            respondedByUserId: actor.id,
          },
        });

        await tx.admissionApplication.update({
          where: { id: app.id },
          data: { status: AdmissionStatus.OFFER_ACCEPTED },
        });

        await recordLifecycleTransition(tx, {
          tenantId: app.tenantId,
          entityType: 'ADMISSION',
          entityId: app.id,
          fromStatus: app.status,
          toStatus: AdmissionStatus.OFFER_ACCEPTED,
          actorUserId: actor.id,
          actorEmail: actor.email,
          reason: `Offer ${offer.offerNumber} accepted`,
        });

        const inst = await tx.institution.findUniqueOrThrow({ where: { id: app.institutionId } });
        const activeRegConfig = await tx.registrationConfiguration.findFirst({
          where: {
            tenantId: app.tenantId,
            institutionId: app.institutionId,
            isPublished: true,
            educationLevelCode: { in: [inst.type, 'ALL'] },
          },
          orderBy: { versionNumber: 'desc' },
        });

        const existingReg = await tx.studentRegistration.findFirst({
          where: { tenantId: app.tenantId, applicationId: app.id },
        });

        const registration =
          existingReg ??
          (await tx.studentRegistration.create({
            data: {
              tenantId: app.tenantId,
              institutionId: app.institutionId,
              applicationId: app.id,
              configVersionId: activeRegConfig?.id ?? null,
              registrationType: RegistrationType.NEW_ADMISSION,
              academicYearId: offer.academicYearId ?? app.academicYearId,
              termId: offer.termId ?? null,
              campusId: offer.campusId ?? app.campusId,
              educationLevelId: app.educationLevelId,
              gradeLevelId: offer.gradeLevelId ?? app.targetGradeLevelId,
              programId: offer.programId ?? app.programId,
              status: RegistrationStatus.REGISTRATION_PENDING,
              approvals:
                Array.isArray(activeRegConfig?.approvalStages) &&
                (activeRegConfig.approvalStages as any[]).length > 0
                  ? {
                      create: (activeRegConfig.approvalStages as any[]).map((st, idx) => ({
                        stageName: String(st.name ?? `Stage ${idx + 1}`),
                        sequence: Number(st.sequence ?? idx + 1),
                        status: 'PENDING',
                      })),
                    }
                  : {
                      create: [{ stageName: 'Registrar Final Approval', sequence: 1, status: 'PENDING' }],
                    },
            },
            include: { approvals: true },
          }));

        if (!existingReg) {
          await recordLifecycleTransition(tx, {
            tenantId: app.tenantId,
            entityType: 'REGISTRATION',
            entityId: registration.id,
            fromStatus: null,
            toStatus: RegistrationStatus.REGISTRATION_PENDING,
            actorUserId: actor.id,
            actorEmail: actor.email,
            reason: `Initiated from accepted offer ${offer.offerNumber}`,
          });
        }

        return { offer: updatedOffer, registration, alreadyProcessed: false };
      }

      if (dto.response === 'DECLINE') {
        const updatedOffer = await tx.admissionOffer.update({
          where: { id: offer.id },
          data: {
            status: OfferStatus.DECLINED,
            declineReason: dto.reason?.trim() ?? null,
            respondedAt: new Date(),
            respondedByUserId: actor.id,
          },
        });
        await tx.admissionApplication.update({
          where: { id: app.id },
          data: { status: AdmissionStatus.OFFER_DECLINED },
        });
        await recordLifecycleTransition(tx, {
          tenantId: app.tenantId,
          entityType: 'ADMISSION',
          entityId: app.id,
          fromStatus: app.status,
          toStatus: AdmissionStatus.OFFER_DECLINED,
          actorUserId: actor.id,
          actorEmail: actor.email,
          reason: dto.reason?.trim() ?? 'Offer declined',
        });
        return { offer: updatedOffer, registration: null };
      }

      // DEFER
      const updatedOffer = await tx.admissionOffer.update({
        where: { id: offer.id },
        data: {
          status: OfferStatus.DEFERRED,
          deferUntilDate: dto.deferUntilDate ? new Date(dto.deferUntilDate) : null,
          respondedAt: new Date(),
          respondedByUserId: actor.id,
        },
      });
      await tx.admissionApplication.update({
        where: { id: app.id },
        data: {
          status: AdmissionStatus.DEFERRED,
          deferredUntil: dto.deferUntilDate ? new Date(dto.deferUntilDate) : null,
        },
      });
      await recordLifecycleTransition(tx, {
        tenantId: app.tenantId,
        entityType: 'ADMISSION',
        entityId: app.id,
        fromStatus: app.status,
        toStatus: AdmissionStatus.DEFERRED,
        actorUserId: actor.id,
        actorEmail: actor.email,
        reason: dto.reason?.trim() ?? 'Admission offer deferred',
      });
      return { offer: updatedOffer, registration: null };
    });
  }

  async renderOfferLetterPdf(
    applicationId: string,
    offerId: string,
    ctx: VerifiedTenantContext,
  ): Promise<{ filename: string; buffer: Buffer }> {
    const data = await this.runner(ctx)(async (tx) => {
      const offer = await tx.admissionOffer.findUnique({
        where: { id: offerId },
        include: {
          institution: true,
          application: true,
          program: true,
          gradeLevel: true,
          campus: true,
          academicYear: true,
        },
      });
      if (!offer || offer.applicationId !== applicationId) {
        throw new NotFoundException('Admission offer not found');
      }
      return offer;
    });

    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const primary = data.institution.primaryColor || '#173B65';
      doc.rect(0, 0, doc.page.width, 96).fill(primary);
      doc.fillColor('#FFFFFF').fontSize(20).font('Helvetica-Bold').text(data.institution.name.toUpperCase(), 50, 26);
      doc.fontSize(10).font('Helvetica').text(data.institution.motto || 'OFFICIAL OFFER OF ADMISSION', 50, 52);
      doc.fontSize(9).text([data.institution.address, data.institution.city, data.institution.countryCode].filter(Boolean).join(', '), 50, 68);

      doc.fillColor('#172033').fontSize(14).font('Helvetica-Bold').text('OFFER OF ADMISSION', 50, 125);
      doc.fontSize(10).font('Helvetica').text(`Offer Reference: ${data.offerNumber}`, 50, 150);
      doc.text(`Application Number: ${data.application.applicationNumber}`, 50, 166);
      doc.text(`Date Issued: ${data.issuedAt.toISOString().slice(0, 10)}`, 50, 182);
      if (data.expiresAt) {
        doc.text(`Offer Valid Until: ${data.expiresAt.toISOString().slice(0, 10)}`, 50, 198);
      }

      doc.fontSize(11).font('Helvetica-Bold').text(`Dear ${data.application.firstName} ${data.application.lastName},`, 50, 232);
      doc.font('Helvetica').fontSize(10.5).text(
        `We are pleased to offer you admission to ${data.institution.name}${data.campus ? ` (${data.campus.name})` : ''}.`,
        50,
        256,
        { width: doc.page.width - 100 },
      );

      let y = 294;
      if (data.program) {
        doc.text(`Programme: ${data.program.name} (${data.program.code})`, 50, y);
        y += 18;
      }
      if (data.gradeLevel) {
        doc.text(`Grade / Level: ${data.gradeLevel.name}`, 50, y);
        y += 18;
      }
      if (data.academicYear) {
        doc.text(`Academic Year: ${data.academicYear.name}`, 50, y);
        y += 18;
      }
      if (data.studyMode) {
        doc.text(`Study Mode: ${data.studyMode}`, 50, y);
        y += 18;
      }
      if (data.intakeLabel) {
        doc.text(`Intake: ${data.intakeLabel}`, 50, y);
        y += 18;
      }
      if (data.conditions) {
        y += 12;
        doc.font('Helvetica-Bold').text('Conditions of Offer:', 50, y);
        y += 16;
        doc.font('Helvetica').text(data.conditions, 50, y, { width: doc.page.width - 100 });
        y += 48;
      }

      y += 20;
      doc.font('Helvetica').fontSize(10).text(
        'Please note: Acceptance of this offer initiates the official Student Registration process. Academic enrolment and course/class allocation are completed separately upon registration clearance.',
        50,
        y,
        { width: doc.page.width - 100 },
      );
      doc.end();
    });

    return { filename: `ZAMEDU-Offer-${data.offerNumber}.pdf`, buffer };
  }

  // ==========================================================================
  // LEGACY COMPATIBILITY BRIDGE (/admissions/:id/convert)
  // Creates Student + Guardian + StudentRegistration (REGISTERED) + optional Enrollment
  // ==========================================================================

  async convertToStudent(
    id: string,
    dto: ConvertAdmissionDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const appRow = await this.prisma.withPlatformContext((tx) =>
        tx.admissionApplication.findUnique({ where: { id } }),
      );
      if (!appRow) throw new NotFoundException('Admission application not found');
      tenantId = appRow.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const appRow = await tx.admissionApplication.findUnique({ where: { id } });
      if (!appRow || appRow.tenantId !== tenantId) {
        throw new NotFoundException('Admission application not found');
      }

      if (appRow.status === AdmissionStatus.ENROLLED || appRow.convertedStudentId) {
        throw new ConflictException('Application has already been converted into a student');
      }
      if (
        appRow.status !== AdmissionStatus.APPROVED &&
        appRow.status !== AdmissionStatus.OFFER_ACCEPTED
      ) {
        throw new BadRequestException(
          'Only APPROVED or OFFER_ACCEPTED applications can be converted into student records',
        );
      }

      const campusId = dto.campusId ?? appRow.campusId ?? null;
      const academicYearId = dto.academicYearId ?? appRow.academicYearId ?? null;
      const gradeLevelId = dto.gradeLevelId ?? appRow.targetGradeLevelId ?? null;

      const admissionNumber = dto.admissionNumber?.trim()
        ? dto.admissionNumber.trim().toUpperCase()
        : await this.studentsService.generateAdmissionNumber(tx, tenantId, appRow.institutionId, {
            campusId,
          });

      const student = await tx.student.create({
        data: {
          tenantId,
          institutionId: appRow.institutionId,
          campusId,
          admissionNumber,
          firstName: appRow.firstName,
          middleName: appRow.middleName,
          lastName: appRow.lastName,
          preferredName: appRow.preferredName,
          dateOfBirth: appRow.dateOfBirth,
          gender: appRow.gender,
          nationality: appRow.nationality,
          placeOfBirth: appRow.placeOfBirth,
          birthCertificateNumber: appRow.birthCertificateNumber,
          nrcNumber: appRow.nrcNumber,
          passportNumber: appRow.passportNumber,
          email: appRow.email,
          phone: appRow.phone,
          address: appRow.address,
          previousSchool: appRow.previousSchool,
          previousAcademicYear: appRow.previousAcademicYear,
          previousGradeOrProgram: appRow.previousGradeOrProgram,
          lastCompletedQualification: appRow.previousQualification,
          primaryProgramId: appRow.programId,
          admissionCategory: appRow.applicantType,
          registrationDate: new Date(),
          emergencyContactName: appRow.guardianName,
          emergencyContactPhone: appRow.guardianPhone,
          emergencyContactRelation: appRow.guardianRelationship,
        },
      });

      const nameParts = appRow.guardianName.trim().split(/\s+/);
      const guardianFirst = nameParts[0] || appRow.guardianName;
      const guardianLast = nameParts.slice(1).join(' ') || guardianFirst;

      let guardian = await tx.guardian.findFirst({
        where: { tenantId, institutionId: appRow.institutionId, phone: appRow.guardianPhone },
      });

      if (!guardian) {
        guardian = await tx.guardian.create({
          data: {
            tenantId,
            institutionId: appRow.institutionId,
            firstName: guardianFirst,
            lastName: guardianLast,
            phone: appRow.guardianPhone,
            email: appRow.guardianEmail,
            address: appRow.address,
          },
        });
      }

      await tx.studentGuardian.create({
        data: {
          tenantId,
          studentId: student.id,
          guardianId: guardian.id,
          relationship: appRow.guardianRelationship,
          isPrimary: true,
          isFinanciallyResponsible: true,
          isEmergencyContact: true,
          canPickup: true,
        },
      });

      const registration = await tx.studentRegistration.create({
        data: {
          tenantId,
          institutionId: appRow.institutionId,
          applicationId: appRow.id,
          studentId: student.id,
          registrationType: RegistrationType.NEW_ADMISSION,
          academicYearId,
          campusId,
          educationLevelId: appRow.educationLevelId,
          gradeLevelId,
          programId: appRow.programId,
          status: RegistrationStatus.REGISTERED,
          generatedStudentNumber: student.admissionNumber,
          feeCleared: appRow.admissionFeePaid,
          submittedAt: new Date(),
          completedAt: new Date(),
        },
      });

      if (academicYearId && campusId && gradeLevelId) {
        await tx.enrollment.create({
          data: {
            tenantId,
            institutionId: appRow.institutionId,
            studentId: student.id,
            academicYearId,
            campusId,
            gradeLevelId,
            programId: appRow.programId,
            registrationId: registration.id,
            entryType: RegistrationType.NEW_ADMISSION,
            classGroupId: dto.classGroupId || null,
            streamId: dto.streamId || null,
            status: EnrollmentStatus.ACTIVE,
            activatedAt: new Date(),
          },
        });
      }

      const updatedApp = await tx.admissionApplication.update({
        where: { id: appRow.id },
        data: {
          status: AdmissionStatus.ENROLLED,
          convertedStudentId: student.id,
        },
        include: APPLICATION_INCLUDE,
      });

      await recordLifecycleTransition(tx, {
        tenantId,
        entityType: 'ADMISSION',
        entityId: appRow.id,
        fromStatus: appRow.status,
        toStatus: AdmissionStatus.ENROLLED,
        actorUserId: actor.id,
        actorEmail: actor.email,
        reason: `Legacy atomic conversion to student ${student.admissionNumber}`,
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: appRow.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'ADMISSION.CONVERTED_TO_STUDENT',
          resourceType: 'AdmissionApplication',
          resourceId: appRow.id,
          metadata: {
            applicationNumber: appRow.applicationNumber,
            studentId: student.id,
            admissionNumber: student.admissionNumber,
            registrationId: registration.id,
          },
        },
        tx,
      );

      return { application: updatedApp, student, registration };
    });
  }
}
