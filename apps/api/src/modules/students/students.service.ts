import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EnrollmentStatus, Gender, Prisma, StudentStatus } from '@prisma/client';
import { PERMISSIONS } from '@zamedu/types';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import {
  CreateEnrollmentDto,
  CreateStudentDto,
  ImportStudentsCsvDto,
  LinkGuardianDto,
  TransitionStudentStatusDto,
  UpdateStudentDto,
} from './dto/students.dto';

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  private validatePhotoUrl(raw?: string | null): string | null | undefined {
    if (raw === undefined) return undefined;
    if (raw === null || raw.trim() === '') return null;
    const val = raw.trim();
    const isDataImage = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(val);
    const isHttpsUrl = /^https:\/\/[^\s]+$/i.test(val) && val.length <= 500;
    if (!isDataImage && !isHttpsUrl) {
      throw new BadRequestException(
        'Invalid photo format. Only JPEG, PNG, or WEBP images (or https:// URLs) are permitted.',
      );
    }
    if (val.length > 700_000) {
      throw new BadRequestException('Image exceeds the 500 KB maximum size after compression.');
    }
    return val;
  }

  private sanitizeStudent(student: any, ctx: VerifiedTenantContext) {
    const canViewMedical =
      ctx.permissions.has(PERMISSIONS.STUDENT_MEDICAL_READ) ||
      ctx.permissions.has(PERMISSIONS.STUDENTS_MEDICAL_VIEW);
    if (canViewMedical) {
      return student;
    }
    const {
      bloodGroup: _bg,
      allergies: _al,
      medicalNotes: _mn,
      medicationInfo: _mi,
      specialEducationalNeeds: _sen,
      dietaryRequirements: _dr,
      safeguardingNotes: _sn,
      welfareProfile: _wp,
      emergencyContactName: _ecn,
      emergencyContactPhone: _ecp,
      emergencyContactRelation: _ecr,
      ...rest
    } = student;
    return rest;
  }

  /**
   * Concurrency-safe student number generation backed by PostgreSQL row-level atomic
   * upsert on `student_number_sequences`.
   * Supported template tokens: {INST}, {CAMPUS}, {YEAR}, {SEQ}, {SEQ:4}
   */
  async generateAdmissionNumber(
    tx: Prisma.TransactionClient,
    tenantId: string,
    institutionId: string,
    options?: { campusId?: string | null; year?: number; formatOverride?: string },
  ): Promise<string> {
    const inst = await tx.institution.findUniqueOrThrow({ where: { id: institutionId } });
    const year = options?.year ?? new Date().getFullYear();

    let campusCode = '';
    if (options?.campusId) {
      const campus = await tx.campus.findUnique({
        where: { id: options.campusId },
        select: { code: true },
      });
      campusCode = campus?.code?.toUpperCase() ?? '';
    }

    const settings = (inst.settings as Record<string, any> | null) ?? {};
    const cfg = await tx.registrationConfiguration.findFirst({
      where: { tenantId, institutionId, isPublished: true },
      orderBy: { publishedAt: 'desc' },
      select: { studentNumberFormat: true, studentNumberPadding: true },
    });

    const template =
      options?.formatOverride ??
      settings?.studentNumbering?.format ??
      cfg?.studentNumberFormat ??
      '{INST}-{YEAR}-{SEQ:4}';

    const usesCampus = template.includes('{CAMPUS}') && Boolean(campusCode);
    const scopeKey = usesCampus ? `STU-${campusCode}-${year}` : `STU-ALL-${year}`;

    const rows = await tx.$queryRaw<Array<{ last_value: number }>>`
      INSERT INTO student_number_sequences (id, tenant_id, institution_id, scope_key, last_value, updated_at)
      VALUES (gen_random_uuid(), ${tenantId}::uuid, ${institutionId}::uuid, ${scopeKey}, 1, NOW())
      ON CONFLICT (tenant_id, institution_id, scope_key)
      DO UPDATE SET last_value = student_number_sequences.last_value + 1, updated_at = NOW()
      RETURNING last_value
    `;
    let seq = Number(rows[0]?.last_value ?? 1);

    const buildCandidate = (n: number) =>
      template
        .replace('{INST}', inst.code.toUpperCase())
        .replace('{CAMPUS}', campusCode || 'MAIN')
        .replace('{YEAR}', String(year))
        .replace(/\{SEQ(?::(\d+))?\}/, (_m: string, pad: string | undefined) =>
          String(n).padStart(pad ? Number(pad) : (cfg?.studentNumberPadding ?? 4), '0'),
        );

    while (true) {
      const candidate = buildCandidate(seq);
      const exists = await tx.student.findFirst({
        where: { tenantId, institutionId, admissionNumber: candidate },
        select: { id: true },
      });
      if (!exists) return candidate;
      const bumped = await tx.$queryRaw<Array<{ last_value: number }>>`
        UPDATE student_number_sequences
        SET last_value = last_value + 1, updated_at = NOW()
        WHERE tenant_id = ${tenantId}::uuid AND institution_id = ${institutionId}::uuid AND scope_key = ${scopeKey}
        RETURNING last_value
      `;
      seq = Number(bumped[0]?.last_value ?? seq + 1);
    }
  }

  async findAll(
    ctx: VerifiedTenantContext,
    query: {
      search?: string;
      status?: StudentStatus;
      institutionId?: string;
      gradeLevelId?: string;
      classGroupId?: string;
      page?: number;
      limit?: number;
    },
  ) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.StudentWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.search) {
      where.OR = [
        { firstName: { contains: query.search, mode: 'insensitive' } },
        { lastName: { contains: query.search, mode: 'insensitive' } },
        { admissionNumber: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.gradeLevelId || query.classGroupId) {
      where.enrollments = {
        some: {
          status: EnrollmentStatus.ACTIVE,
          ...(query.gradeLevelId ? { gradeLevelId: query.gradeLevelId } : {}),
          ...(query.classGroupId ? { classGroupId: query.classGroupId } : {}),
        },
      };
    }

    const include: Prisma.StudentInclude = {
      campus: { select: { id: true, name: true, code: true } },
      institution: {
        select: {
          id: true,
          name: true,
          code: true,
          primaryColor: true,
          secondaryColor: true,
          motto: true,
        },
      },
      enrollments: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: {
          academicYear: { select: { id: true, name: true, code: true } },
          gradeLevel: { select: { id: true, name: true, code: true } },
          classGroup: { select: { id: true, name: true, code: true } },
          stream: { select: { id: true, name: true, code: true } },
          campus: { select: { id: true, name: true, code: true } },
        },
      },
      guardians: {
        include: { guardian: true },
        orderBy: { isPrimary: 'desc' },
      },
    };

    if (ctx.isPlatformScope && !ctx.tenantId) {
      if (query.institutionId) where.institutionId = query.institutionId;
      const [rows, total] = await this.prisma.withPlatformContext(async (tx) => {
        const list = await tx.student.findMany({
          where,
          include,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        });
        const count = await tx.student.count({ where });
        return [list, count] as const;
      });
      return {
        data: rows.map((s) => this.sanitizeStudent(s, ctx)),
        meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      };
    }

    if (!ctx.tenantId) {
      throw new ForbiddenException('Active tenant context is required');
    }

    where.tenantId = ctx.tenantId;
    const instId = query.institutionId ?? ctx.institutionId ?? undefined;
    if (instId) where.institutionId = instId;

    const [rows, total] = await this.prisma.withTenantContext(ctx.tenantId, async (tx) => {
      const list = await tx.student.findMany({
        where,
        include,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      });
      const count = await tx.student.count({ where });
      return [list, count] as const;
    });

    return {
      data: rows.map((s) => this.sanitizeStudent(s, ctx)),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: string, ctx: VerifiedTenantContext) {
    const runner =
      ctx.isPlatformScope && !ctx.tenantId
        ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withPlatformContext(fn)
        : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withTenantContext(ctx.tenantId!, fn);

    const student = await runner((tx) =>
      tx.student.findUnique({
        where: { id },
        include: {
          campus: { select: { id: true, name: true, code: true } },
          institution: {
            select: {
              id: true,
              name: true,
              code: true,
              primaryColor: true,
              secondaryColor: true,
              motto: true,
            },
          },
          guardians: {
            include: { guardian: true },
            orderBy: { isPrimary: 'desc' },
          },
          enrollments: {
            orderBy: { createdAt: 'desc' },
            include: {
              academicYear: { select: { id: true, name: true, code: true } },
              campus: { select: { id: true, name: true, code: true } },
              gradeLevel: { select: { id: true, name: true, code: true } },
              classGroup: { select: { id: true, name: true, code: true } },
              stream: { select: { id: true, name: true, code: true } },
            },
          },
        },
      }),
    );

    if (!student) {
      throw new NotFoundException('Student not found');
    }

    return this.sanitizeStudent(student, ctx);
  }

  async create(dto: CreateStudentDto, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    let tenantId = ctx.tenantId;
    let institutionId = dto.institutionId ?? ctx.institutionId ?? undefined;

    if (!tenantId && ctx.isPlatformScope && institutionId) {
      const inst = await this.prisma.withPlatformContext((tx) =>
        tx.institution.findUnique({ where: { id: institutionId } }),
      );
      if (!inst) throw new NotFoundException('Institution not found');
      tenantId = inst.tenantId;
    }
    if (!tenantId) {
      throw new BadRequestException('Tenant context or institutionId is required');
    }

    // Enforce SaaS subscription student quota before registration
    await this.subscriptions.assertWithinQuota(tenantId, 'STUDENT', 1);

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      if (!institutionId) {
        const institutions = await tx.institution.findMany({ where: { tenantId }, take: 2 });
        if (institutions.length !== 1) {
          throw new BadRequestException('institutionId is required');
        }
        institutionId = institutions[0].id;
      } else {
        const inst = await tx.institution.findUnique({ where: { id: institutionId } });
        if (!inst || inst.tenantId !== tenantId) {
          throw new ForbiddenException('Institution does not belong to the active tenant');
        }
      }

      if (dto.campusId) {
        const campus = await tx.campus.findUnique({ where: { id: dto.campusId } });
        if (!campus || campus.institutionId !== institutionId) {
          throw new ForbiddenException('Campus does not belong to this institution');
        }
      }

      const admissionNumber = dto.admissionNumber?.trim()
        ? dto.admissionNumber.trim().toUpperCase()
        : await this.generateAdmissionNumber(tx, tenantId, institutionId);

      const dup = await tx.student.findFirst({
        where: { tenantId, institutionId, admissionNumber },
      });
      if (dup) {
        throw new ConflictException(`Admission number "${admissionNumber}" is already in use`);
      }

      const student = await tx.student.create({
        data: {
          tenantId,
          institutionId,
          campusId: dto.campusId || null,
          admissionNumber,
          firstName: dto.firstName.trim(),
          middleName: dto.middleName?.trim() || null,
          lastName: dto.lastName.trim(),
          dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
          gender: dto.gender ?? Gender.UNSPECIFIED,
          email: dto.email?.trim().toLowerCase() || null,
          phone: dto.phone?.trim() || null,
          address: dto.address?.trim() || null,
          photoUrl: this.validatePhotoUrl(dto.photoUrl) ?? null,
          previousSchool: dto.previousSchool?.trim() || null,
          bloodGroup: dto.bloodGroup?.trim() || null,
          allergies: dto.allergies?.trim() || null,
          medicalNotes: dto.medicalNotes?.trim() || null,
          emergencyContactName: dto.emergencyContactName?.trim() || null,
          emergencyContactPhone: dto.emergencyContactPhone?.trim() || null,
          emergencyContactRelation: dto.emergencyContactRelation?.trim() || null,
        },
        include: {
          campus: { select: { id: true, name: true, code: true } },
          institution: {
            select: {
              id: true,
              name: true,
              code: true,
              primaryColor: true,
              secondaryColor: true,
              motto: true,
            },
          },
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'STUDENT.REGISTERED',
          resourceType: 'Student',
          resourceId: student.id,
          metadata: {
            admissionNumber: student.admissionNumber,
            name: `${student.firstName} ${student.lastName}`,
          },
        },
        tx,
      );

      return this.sanitizeStudent(student, ctx);
    });
  }

  async update(
    id: string,
    dto: UpdateStudentDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const runner =
      ctx.isPlatformScope && !ctx.tenantId
        ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withPlatformContext(fn)
        : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withTenantContext(ctx.tenantId!, fn);

    return runner(async (tx) => {
      const existing = await tx.student.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('Student not found');

      const updated = await tx.student.update({
        where: { id },
        data: {
          campusId: dto.campusId,
          firstName: dto.firstName?.trim(),
          middleName: dto.middleName?.trim(),
          lastName: dto.lastName?.trim(),
          dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
          gender: dto.gender,
          email: dto.email?.trim().toLowerCase(),
          phone: dto.phone?.trim(),
          address: dto.address?.trim(),
          photoUrl: this.validatePhotoUrl(dto.photoUrl),
          previousSchool: dto.previousSchool?.trim(),
          bloodGroup: dto.bloodGroup?.trim(),
          allergies: dto.allergies?.trim(),
          medicalNotes: dto.medicalNotes?.trim(),
          emergencyContactName: dto.emergencyContactName?.trim(),
          emergencyContactPhone: dto.emergencyContactPhone?.trim(),
          emergencyContactRelation: dto.emergencyContactRelation?.trim(),
        },
      });

      await this.auditLogs.record(
        {
          tenantId: updated.tenantId,
          institutionId: updated.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'STUDENT.UPDATED',
          resourceType: 'Student',
          resourceId: updated.id,
          metadata: { admissionNumber: updated.admissionNumber },
        },
        tx,
      );

      return this.sanitizeStudent(updated, ctx);
    });
  }

  async transitionStatus(
    id: string,
    dto: TransitionStudentStatusDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const runner =
      ctx.isPlatformScope && !ctx.tenantId
        ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withPlatformContext(fn)
        : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withTenantContext(ctx.tenantId!, fn);

    return runner(async (tx) => {
      const existing = await tx.student.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('Student not found');

      const updated = await tx.student.update({
        where: { id },
        data: {
          status: dto.status,
          statusReason: dto.reason.trim(),
          statusChangedAt: new Date(),
        },
      });

      // Keep active enrolments synchronized when transferring or withdrawing
      if (dto.status === StudentStatus.TRANSFERRED || dto.status === StudentStatus.WITHDRAWN) {
        await tx.enrollment.updateMany({
          where: {
            tenantId: existing.tenantId,
            studentId: existing.id,
            status: EnrollmentStatus.ACTIVE,
          },
          data: {
            status:
              dto.status === StudentStatus.TRANSFERRED
                ? EnrollmentStatus.TRANSFERRED
                : EnrollmentStatus.WITHDRAWN,
          },
        });
      }

      await this.auditLogs.record(
        {
          tenantId: existing.tenantId,
          institutionId: existing.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'STUDENT.STATUS_CHANGED',
          resourceType: 'Student',
          resourceId: existing.id,
          metadata: {
            fromStatus: existing.status,
            toStatus: dto.status,
            reason: dto.reason.trim(),
          },
        },
        tx,
      );

      return this.sanitizeStudent(updated, ctx);
    });
  }

  async linkGuardian(
    studentId: string,
    dto: LinkGuardianDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const st = await this.prisma.withPlatformContext((tx) =>
        tx.student.findUnique({ where: { id: studentId } }),
      );
      if (!st) throw new NotFoundException('Student not found');
      tenantId = st.tenantId;
    }
    if (!tenantId) {
      throw new ForbiddenException('Active tenant context is required');
    }

    await this.prisma.withTenantContext(tenantId, async (tx) => {
      const student = await tx.student.findUnique({ where: { id: studentId } });
      if (!student || student.tenantId !== tenantId) {
        throw new NotFoundException('Student not found');
      }

      let guardianId = dto.guardianId;
      if (guardianId) {
        const guardian = await tx.guardian.findUnique({ where: { id: guardianId } });
        if (!guardian || guardian.tenantId !== tenantId) {
          throw new ForbiddenException('Guardian does not belong to this tenant');
        }
      } else {
        if (!dto.firstName || !dto.lastName || !dto.phone) {
          throw new BadRequestException(
            'Provide either an existing guardianId or firstName, lastName, and phone to create one',
          );
        }
        const created = await tx.guardian.create({
          data: {
            tenantId,
            institutionId: student.institutionId,
            firstName: dto.firstName.trim(),
            lastName: dto.lastName.trim(),
            phone: dto.phone.trim(),
            email: dto.email?.trim().toLowerCase() || null,
            occupation: dto.occupation?.trim() || null,
          },
        });
        guardianId = created.id;
      }

      if (dto.isPrimary) {
        await tx.studentGuardian.updateMany({
          where: { tenantId, studentId: student.id, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      await tx.studentGuardian.upsert({
        where: {
          tenantId_studentId_guardianId: { tenantId, studentId: student.id, guardianId },
        },
        update: {
          relationship: dto.relationship.trim(),
          isPrimary: Boolean(dto.isPrimary),
          isFinanciallyResponsible: dto.isFinanciallyResponsible ?? true,
          canPickup: dto.canPickup ?? true,
        },
        create: {
          tenantId,
          studentId: student.id,
          guardianId,
          relationship: dto.relationship.trim(),
          isPrimary: Boolean(dto.isPrimary),
          isFinanciallyResponsible: dto.isFinanciallyResponsible ?? true,
          canPickup: dto.canPickup ?? true,
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: student.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'STUDENT.GUARDIAN_LINKED',
          resourceType: 'Student',
          resourceId: student.id,
          metadata: { guardianId, relationship: dto.relationship },
        },
        tx,
      );
    });

    return this.findOne(studentId, ctx);
  }

  async enroll(
    studentId: string,
    dto: CreateEnrollmentDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const st = await this.prisma.withPlatformContext((tx) =>
        tx.student.findUnique({ where: { id: studentId } }),
      );
      if (!st) throw new NotFoundException('Student not found');
      tenantId = st.tenantId;
    }
    if (!tenantId) {
      throw new ForbiddenException('Active tenant context is required');
    }

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const student = await tx.student.findUnique({ where: { id: studentId } });
      if (!student || student.tenantId !== tenantId) {
        throw new NotFoundException('Student not found');
      }

      const [ay, campus, grade] = await Promise.all([
        tx.academicYear.findUnique({ where: { id: dto.academicYearId } }),
        tx.campus.findUnique({ where: { id: dto.campusId } }),
        tx.gradeLevel.findUnique({ where: { id: dto.gradeLevelId } }),
      ]);

      if (
        !ay ||
        !campus ||
        !grade ||
        ay.institutionId !== student.institutionId ||
        campus.institutionId !== student.institutionId ||
        grade.institutionId !== student.institutionId
      ) {
        throw new ForbiddenException(
          'Academic year, campus, and grade level must belong to the student institution',
        );
      }

      if (dto.classGroupId) {
        const cg = await tx.classGroup.findUnique({ where: { id: dto.classGroupId } });
        if (!cg || cg.institutionId !== student.institutionId) {
          throw new ForbiddenException('Class group does not belong to this institution');
        }
      }

      if (dto.streamId) {
        const stream = await tx.stream.findUnique({ where: { id: dto.streamId } });
        if (!stream || stream.institutionId !== student.institutionId) {
          throw new ForbiddenException('Stream does not belong to this institution');
        }
      }

      const existing = await tx.enrollment.findFirst({
        where: {
          tenantId,
          studentId: student.id,
          academicYearId: ay.id,
          termId: null,
        },
      });
      if (existing) {
        throw new ConflictException('Student is already enrolled for this academic year');
      }

      const enrollment = await tx.enrollment.create({
        data: {
          tenantId,
          institutionId: student.institutionId,
          studentId: student.id,
          academicYearId: ay.id,
          campusId: campus.id,
          gradeLevelId: grade.id,
          classGroupId: dto.classGroupId || null,
          streamId: dto.streamId || null,
          status: EnrollmentStatus.ACTIVE,
        },
        include: {
          academicYear: { select: { id: true, name: true, code: true } },
          campus: { select: { id: true, name: true, code: true } },
          gradeLevel: { select: { id: true, name: true, code: true } },
          classGroup: { select: { id: true, name: true, code: true } },
          stream: { select: { id: true, name: true, code: true } },
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: student.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'STUDENT.ENROLLED',
          resourceType: 'Enrollment',
          resourceId: enrollment.id,
          metadata: {
            studentId: student.id,
            academicYearId: ay.id,
            gradeLevelId: grade.id,
            classGroupId: dto.classGroupId ?? null,
          },
        },
        tx,
      );

      return enrollment;
    });
  }

  async importCsv(
    dto: ImportStudentsCsvDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    let institutionId = dto.institutionId ?? ctx.institutionId ?? undefined;

    if (!tenantId && ctx.isPlatformScope && institutionId) {
      const inst = await this.prisma.withPlatformContext((tx) =>
        tx.institution.findUnique({ where: { id: institutionId } }),
      );
      if (!inst) throw new NotFoundException('Institution not found');
      tenantId = inst.tenantId;
    }
    if (!tenantId) {
      throw new BadRequestException('Tenant context or institutionId is required');
    }

    const lines = dto.csvContent
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length < 2) {
      throw new BadRequestException(
        'CSV must include a header row and at least one student data row',
      );
    }

    // Enforce SaaS subscription student quota for the actual number of imported rows
    await this.subscriptions.assertWithinQuota(tenantId, 'STUDENT', lines.length - 1);

    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
    const idx = (name: string) => headers.indexOf(name);
    const firstNameIdx = idx('firstname');
    const lastNameIdx = idx('lastname');

    if (firstNameIdx === -1 || lastNameIdx === -1) {
      throw new BadRequestException('CSV header must include "firstName" and "lastName" columns');
    }

    const middleNameIdx = idx('middlename');
    const admIdx = idx('admissionnumber');
    const dobIdx = idx('dateofbirth');
    const genderIdx = idx('gender');
    const emailIdx = idx('email');
    const phoneIdx = idx('phone');
    const addressIdx = idx('address');
    const prevSchoolIdx = idx('previousschool');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      if (!institutionId) {
        const institutions = await tx.institution.findMany({ where: { tenantId }, take: 2 });
        if (institutions.length !== 1) {
          throw new BadRequestException('institutionId is required');
        }
        institutionId = institutions[0].id;
      } else {
        const inst = await tx.institution.findUnique({ where: { id: institutionId } });
        if (!inst || inst.tenantId !== tenantId) {
          throw new ForbiddenException('Institution does not belong to the active tenant');
        }
      }

      const errors: { row: number; message: string }[] = [];
      const createdAdmissionNumbers: string[] = [];

      for (let r = 1; r < lines.length; r++) {
        const cols = parseCsvLine(lines[r]);
        const rowNum = r + 1;
        const firstName = cols[firstNameIdx]?.trim();
        const lastName = cols[lastNameIdx]?.trim();

        if (!firstName || !lastName) {
          errors.push({ row: rowNum, message: 'Missing required firstName or lastName' });
          continue;
        }

        const rawGender = genderIdx >= 0 ? cols[genderIdx]?.trim().toUpperCase() : '';
        const gender: Gender =
          rawGender === 'MALE' || rawGender === 'M'
            ? Gender.MALE
            : rawGender === 'FEMALE' || rawGender === 'F'
              ? Gender.FEMALE
              : rawGender === 'OTHER'
                ? Gender.OTHER
                : Gender.UNSPECIFIED;

        let dob: Date | null = null;
        if (dobIdx >= 0 && cols[dobIdx]) {
          const parsed = new Date(cols[dobIdx]);
          if (Number.isNaN(parsed.getTime())) {
            errors.push({ row: rowNum, message: `Invalid dateOfBirth "${cols[dobIdx]}"` });
            continue;
          }
          dob = parsed;
        }

        const rawAdm = admIdx >= 0 && cols[admIdx] ? cols[admIdx].trim().toUpperCase() : null;
        if (rawAdm) {
          const dup = await tx.student.findFirst({
            where: { tenantId, institutionId, admissionNumber: rawAdm },
            select: { id: true },
          });
          if (dup) {
            errors.push({ row: rowNum, message: `Duplicate admission number "${rawAdm}"` });
            continue;
          }
        }

        const admissionNumber =
          rawAdm ?? (await this.generateAdmissionNumber(tx, tenantId, institutionId));

        await tx.student.create({
          data: {
            tenantId,
            institutionId,
            campusId: dto.campusId || null,
            admissionNumber,
            firstName,
            middleName: middleNameIdx >= 0 && cols[middleNameIdx] ? cols[middleNameIdx] : null,
            lastName,
            dateOfBirth: dob,
            gender,
            email: emailIdx >= 0 && cols[emailIdx] ? cols[emailIdx].toLowerCase() : null,
            phone: phoneIdx >= 0 && cols[phoneIdx] ? cols[phoneIdx] : null,
            address: addressIdx >= 0 && cols[addressIdx] ? cols[addressIdx] : null,
            previousSchool:
              prevSchoolIdx >= 0 && cols[prevSchoolIdx] ? cols[prevSchoolIdx] : null,
          },
        });
        createdAdmissionNumbers.push(admissionNumber);
      }

      await this.auditLogs.record(
        {
          tenantId,
          institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'STUDENT.BULK_CSV_IMPORT',
          resourceType: 'Student',
          metadata: {
            totalRows: lines.length - 1,
            importedCount: createdAdmissionNumbers.length,
            failedCount: errors.length,
          },
        },
        tx,
      );

      return {
        totalRows: lines.length - 1,
        importedCount: createdAdmissionNumbers.length,
        failedCount: errors.length,
        createdAdmissionNumbers,
        errors,
      };
    });
  }
}
