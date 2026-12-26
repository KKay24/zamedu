import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AcademicYearStatus } from '@prisma/client';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  CreateAcademicYearDto,
  CreateClassGroupDto,
  CreateEducationLevelDto,
  CreateGradeLevelDto,
  CreateStreamDto,
  CreateSubjectDto,
  CreateTermDto,
} from './dto/academics.dto';

@Injectable()
export class AcademicsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private async resolveScope(
    ctx: VerifiedTenantContext,
    requestedInstitutionId?: string,
  ): Promise<{ tenantId: string; institutionId?: string }> {
    const instId = requestedInstitutionId ?? ctx.institutionId ?? undefined;

    if (ctx.tenantId) {
      if (instId) {
        const inst = await this.prisma.withTenantContext(ctx.tenantId, (tx) =>
          tx.institution.findUnique({ where: { id: instId } }),
        );
        if (!inst || inst.tenantId !== ctx.tenantId) {
          throw new ForbiddenException('Institution does not belong to the active tenant');
        }
      }
      return { tenantId: ctx.tenantId, institutionId: instId };
    }

    if (ctx.isPlatformScope && instId) {
      const inst = await this.prisma.withPlatformContext((tx) =>
        tx.institution.findUnique({ where: { id: instId } }),
      );
      if (!inst) {
        throw new NotFoundException('Institution not found');
      }
      return { tenantId: inst.tenantId, institutionId: inst.id };
    }

    throw new BadRequestException(
      'Please provide X-Tenant-Id header or institutionId query/body parameter',
    );
  }

  private async resolveRequiredInstitution(
    ctx: VerifiedTenantContext,
    requestedInstitutionId?: string,
  ): Promise<{ tenantId: string; institutionId: string }> {
    const scope = await this.resolveScope(ctx, requestedInstitutionId);
    if (scope.institutionId) {
      return { tenantId: scope.tenantId, institutionId: scope.institutionId };
    }
    // If tenant has exactly one institution, default to it cleanly
    const institutions = await this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.institution.findMany({ where: { tenantId: scope.tenantId }, take: 2 }),
    );
    if (institutions.length === 1) {
      return { tenantId: scope.tenantId, institutionId: institutions[0].id };
    }
    throw new BadRequestException('institutionId is required when tenant has multiple institutions');
  }

  // ---------------- ACADEMIC YEARS & TERMS ----------------

  async listAcademicYears(ctx: VerifiedTenantContext, institutionId?: string) {
    if (ctx.isPlatformScope && !ctx.tenantId && !institutionId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.academicYear.findMany({
          orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
          include: {
            terms: { orderBy: { sequence: 'asc' } },
            _count: { select: { enrollments: true, classGroups: true } },
          },
        }),
      );
    }

    const scope = await this.resolveScope(ctx, institutionId);
    return this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.academicYear.findMany({
        where: {
          tenantId: scope.tenantId,
          ...(scope.institutionId ? { institutionId: scope.institutionId } : {}),
        },
        orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
        include: {
          terms: { orderBy: { sequence: 'asc' } },
          _count: { select: { enrollments: true, classGroups: true } },
        },
      }),
    );
  }

  async createAcademicYear(
    dto: CreateAcademicYearDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const { tenantId, institutionId } = await this.resolveRequiredInstitution(
      ctx,
      dto.institutionId,
    );
    const code = dto.code.trim().toUpperCase();

    if (new Date(dto.endDate) <= new Date(dto.startDate)) {
      throw new BadRequestException('Academic year endDate must be after startDate');
    }

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const duplicate = await tx.academicYear.findFirst({
        where: { tenantId, institutionId, code },
      });
      if (duplicate) {
        throw new ConflictException(`Academic year code "${code}" already exists`);
      }

      if (dto.isCurrent) {
        await tx.academicYear.updateMany({
          where: { tenantId, institutionId, isCurrent: true },
          data: { isCurrent: false },
        });
      }

      const year = await tx.academicYear.create({
        data: {
          tenantId,
          institutionId,
          name: dto.name.trim(),
          code,
          startDate: new Date(dto.startDate),
          endDate: new Date(dto.endDate),
          isCurrent: Boolean(dto.isCurrent),
          status: dto.status ?? AcademicYearStatus.ACTIVE,
        },
        include: { terms: true },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'ACADEMIC_YEAR.CREATED',
          resourceType: 'AcademicYear',
          resourceId: year.id,
          metadata: { name: year.name, code: year.code },
        },
        tx,
      );

      return year;
    });
  }

  async createTerm(
    academicYearId: string,
    dto: CreateTermDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    if (new Date(dto.endDate) <= new Date(dto.startDate)) {
      throw new BadRequestException('Term endDate must be after startDate');
    }

    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const ay = await this.prisma.withPlatformContext((tx) =>
        tx.academicYear.findUnique({ where: { id: academicYearId } }),
      );
      if (!ay) throw new NotFoundException('Academic year not found');
      tenantId = ay.tenantId;
    }
    if (!tenantId) {
      throw new ForbiddenException('Active tenant context is required');
    }

    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const ay = await tx.academicYear.findUnique({ where: { id: academicYearId } });
      if (!ay || ay.tenantId !== tenantId) {
        throw new NotFoundException('Academic year not found');
      }

      const dup = await tx.term.findFirst({
        where: { tenantId, academicYearId: ay.id, code },
      });
      if (dup) {
        throw new ConflictException(`Term code "${code}" already exists in this academic year`);
      }

      if (dto.isCurrent) {
        await tx.term.updateMany({
          where: { tenantId, academicYearId: ay.id, isCurrent: true },
          data: { isCurrent: false },
        });
      }

      const term = await tx.term.create({
        data: {
          tenantId,
          institutionId: ay.institutionId,
          academicYearId: ay.id,
          name: dto.name.trim(),
          code,
          sequence: dto.sequence ?? 1,
          startDate: new Date(dto.startDate),
          endDate: new Date(dto.endDate),
          isCurrent: Boolean(dto.isCurrent),
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: ay.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'TERM.CREATED',
          resourceType: 'Term',
          resourceId: term.id,
          metadata: { academicYearId: ay.id, name: term.name },
        },
        tx,
      );

      return term;
    });
  }

  // ---------------- EDUCATION LEVELS & GRADE LEVELS ----------------

  async listEducationLevels(ctx: VerifiedTenantContext, institutionId?: string) {
    if (ctx.isPlatformScope && !ctx.tenantId && !institutionId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.educationLevel.findMany({
          orderBy: [{ sequence: 'asc' }, { name: 'asc' }],
          include: { gradeLevels: { orderBy: { sequence: 'asc' } } },
        }),
      );
    }

    const scope = await this.resolveScope(ctx, institutionId);
    return this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.educationLevel.findMany({
        where: {
          tenantId: scope.tenantId,
          ...(scope.institutionId ? { institutionId: scope.institutionId } : {}),
        },
        orderBy: [{ sequence: 'asc' }, { name: 'asc' }],
        include: { gradeLevels: { orderBy: { sequence: 'asc' } } },
      }),
    );
  }

  async createEducationLevel(
    dto: CreateEducationLevelDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const { tenantId, institutionId } = await this.resolveRequiredInstitution(
      ctx,
      dto.institutionId,
    );
    const code = dto.code.trim().toUpperCase();

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const dup = await tx.educationLevel.findFirst({ where: { tenantId, institutionId, code } });
      if (dup) {
        throw new ConflictException(`Education level code "${code}" already exists`);
      }

      const level = await tx.educationLevel.create({
        data: {
          tenantId,
          institutionId,
          name: dto.name.trim(),
          code,
          sequence: dto.sequence ?? 1,
          description: dto.description || null,
        },
        include: { gradeLevels: true },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'EDUCATION_LEVEL.CREATED',
          resourceType: 'EducationLevel',
          resourceId: level.id,
          metadata: { name: level.name, code: level.code },
        },
        tx,
      );

      return level;
    });
  }

  async createGradeLevel(
    dto: CreateGradeLevelDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const lvl = await this.prisma.withPlatformContext((tx) =>
        tx.educationLevel.findUnique({ where: { id: dto.educationLevelId } }),
      );
      if (!lvl) throw new NotFoundException('Education level not found');
      tenantId = lvl.tenantId;
    }
    if (!tenantId) {
      throw new ForbiddenException('Active tenant context is required');
    }

    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const level = await tx.educationLevel.findUnique({ where: { id: dto.educationLevelId } });
      if (!level || level.tenantId !== tenantId) {
        throw new ForbiddenException('Education level does not belong to this tenant');
      }

      const dup = await tx.gradeLevel.findFirst({
        where: { tenantId, institutionId: level.institutionId, code },
      });
      if (dup) {
        throw new ConflictException(`Grade level code "${code}" already exists`);
      }

      const grade = await tx.gradeLevel.create({
        data: {
          tenantId,
          institutionId: level.institutionId,
          educationLevelId: level.id,
          name: dto.name.trim(),
          code,
          sequence: dto.sequence ?? 1,
        },
        include: { educationLevel: { select: { id: true, name: true, code: true } } },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: level.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'GRADE_LEVEL.CREATED',
          resourceType: 'GradeLevel',
          resourceId: grade.id,
          metadata: { name: grade.name, code: grade.code },
        },
        tx,
      );

      return grade;
    });
  }

  // ---------------- CLASS GROUPS & STREAMS ----------------

  async listClassGroups(
    ctx: VerifiedTenantContext,
    query: { institutionId?: string; academicYearId?: string; gradeLevelId?: string },
  ) {
    if (ctx.isPlatformScope && !ctx.tenantId && !query.institutionId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.classGroup.findMany({
          where: {
            ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
            ...(query.gradeLevelId ? { gradeLevelId: query.gradeLevelId } : {}),
          },
          orderBy: [{ name: 'asc' }],
          include: {
            campus: { select: { id: true, name: true, code: true } },
            gradeLevel: { select: { id: true, name: true, code: true } },
            academicYear: { select: { id: true, name: true, code: true } },
            streams: { orderBy: { name: 'asc' } },
            _count: { select: { enrollments: true } },
          },
        }),
      );
    }

    const scope = await this.resolveScope(ctx, query.institutionId);
    return this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.classGroup.findMany({
        where: {
          tenantId: scope.tenantId,
          ...(scope.institutionId ? { institutionId: scope.institutionId } : {}),
          ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
          ...(query.gradeLevelId ? { gradeLevelId: query.gradeLevelId } : {}),
        },
        orderBy: [{ name: 'asc' }],
        include: {
          campus: { select: { id: true, name: true, code: true } },
          gradeLevel: { select: { id: true, name: true, code: true } },
          academicYear: { select: { id: true, name: true, code: true } },
          streams: { orderBy: { name: 'asc' } },
          _count: { select: { enrollments: true } },
        },
      }),
    );
  }

  async createClassGroup(
    dto: CreateClassGroupDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const ay = await this.prisma.withPlatformContext((tx) =>
        tx.academicYear.findUnique({ where: { id: dto.academicYearId } }),
      );
      if (!ay) throw new NotFoundException('Academic year not found');
      tenantId = ay.tenantId;
    }
    if (!tenantId) {
      throw new ForbiddenException('Active tenant context is required');
    }

    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const [ay, campus, grade] = await Promise.all([
        tx.academicYear.findUnique({ where: { id: dto.academicYearId } }),
        tx.campus.findUnique({ where: { id: dto.campusId } }),
        tx.gradeLevel.findUnique({ where: { id: dto.gradeLevelId } }),
      ]);

      if (!ay || !campus || !grade) {
        throw new ForbiddenException(
          'Academic year, campus, and grade level must exist within the active tenant',
        );
      }

      if (ay.institutionId !== campus.institutionId || ay.institutionId !== grade.institutionId) {
        throw new BadRequestException(
          'Academic year, campus, and grade level must belong to the same institution',
        );
      }

      const dup = await tx.classGroup.findFirst({
        where: { tenantId, academicYearId: ay.id, campusId: campus.id, code },
      });
      if (dup) {
        throw new ConflictException(`Class code "${code}" already exists for this campus and year`);
      }

      const classGroup = await tx.classGroup.create({
        data: {
          tenantId,
          institutionId: ay.institutionId,
          campusId: campus.id,
          academicYearId: ay.id,
          gradeLevelId: grade.id,
          name: dto.name.trim(),
          code,
          capacity: dto.capacity ?? null,
        },
        include: {
          campus: { select: { id: true, name: true, code: true } },
          gradeLevel: { select: { id: true, name: true, code: true } },
          academicYear: { select: { id: true, name: true, code: true } },
          streams: true,
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: ay.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'CLASS_GROUP.CREATED',
          resourceType: 'ClassGroup',
          resourceId: classGroup.id,
          metadata: { name: classGroup.name, code: classGroup.code },
        },
        tx,
      );

      return classGroup;
    });
  }

  async createStream(
    classGroupId: string,
    dto: CreateStreamDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const cg = await this.prisma.withPlatformContext((tx) =>
        tx.classGroup.findUnique({ where: { id: classGroupId } }),
      );
      if (!cg) throw new NotFoundException('Class group not found');
      tenantId = cg.tenantId;
    }
    if (!tenantId) {
      throw new ForbiddenException('Active tenant context is required');
    }

    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const cg = await tx.classGroup.findUnique({ where: { id: classGroupId } });
      if (!cg || cg.tenantId !== tenantId) {
        throw new NotFoundException('Class group not found');
      }

      const dup = await tx.stream.findFirst({
        where: { tenantId, classGroupId: cg.id, code },
      });
      if (dup) {
        throw new ConflictException(`Stream code "${code}" already exists in this class`);
      }

      const stream = await tx.stream.create({
        data: {
          tenantId,
          institutionId: cg.institutionId,
          classGroupId: cg.id,
          name: dto.name.trim(),
          code,
          capacity: dto.capacity ?? null,
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: cg.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'STREAM.CREATED',
          resourceType: 'Stream',
          resourceId: stream.id,
          metadata: { classGroupId: cg.id, name: stream.name },
        },
        tx,
      );

      return stream;
    });
  }

  // ---------------- SUBJECTS ----------------

  async listSubjects(ctx: VerifiedTenantContext, institutionId?: string) {
    if (ctx.isPlatformScope && !ctx.tenantId && !institutionId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.subject.findMany({
          orderBy: [{ name: 'asc' }],
          include: { educationLevel: { select: { id: true, name: true, code: true } } },
        }),
      );
    }

    const scope = await this.resolveScope(ctx, institutionId);
    return this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.subject.findMany({
        where: {
          tenantId: scope.tenantId,
          ...(scope.institutionId ? { institutionId: scope.institutionId } : {}),
        },
        orderBy: [{ name: 'asc' }],
        include: { educationLevel: { select: { id: true, name: true, code: true } } },
      }),
    );
  }

  async createSubject(
    dto: CreateSubjectDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const { tenantId, institutionId } = await this.resolveRequiredInstitution(
      ctx,
      dto.institutionId,
    );
    const code = dto.code.trim().toUpperCase();

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const dup = await tx.subject.findFirst({ where: { tenantId, institutionId, code } });
      if (dup) {
        throw new ConflictException(`Subject code "${code}" already exists`);
      }

      const subject = await tx.subject.create({
        data: {
          tenantId,
          institutionId,
          educationLevelId: dto.educationLevelId || null,
          name: dto.name.trim(),
          code,
          department: dto.department || null,
          isCore: dto.isCore ?? true,
          creditValue: dto.creditValue !== undefined ? dto.creditValue : null,
        },
        include: { educationLevel: { select: { id: true, name: true, code: true } } },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'SUBJECT.CREATED',
          resourceType: 'Subject',
          resourceId: subject.id,
          metadata: { name: subject.name, code: subject.code },
        },
        tx,
      );

      return subject;
    });
  }
}
