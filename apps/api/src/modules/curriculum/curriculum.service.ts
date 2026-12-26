import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  CreateCourseDto,
  CreateCurriculumDto,
  CreateCurriculumVersionDto,
  CreateProgramDto,
} from './dto/curriculum.dto';

@Injectable()
export class CurriculumService {
  constructor(
    private readonly prisma: PrismaService,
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
    if (!tenantId) {
      throw new BadRequestException('Tenant context or institutionId is required');
    }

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

  async listCurricula(ctx: VerifiedTenantContext, institutionId?: string) {
    if (ctx.isPlatformScope && !ctx.tenantId && !institutionId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.curriculum.findMany({
          orderBy: { name: 'asc' },
          include: { versions: { orderBy: { createdAt: 'desc' } } },
        }),
      );
    }
    const scope = await this.resolveInstitution(ctx, institutionId);
    return this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.curriculum.findMany({
        where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
        orderBy: { name: 'asc' },
        include: { versions: { orderBy: { createdAt: 'desc' } } },
      }),
    );
  }

  async createCurriculum(
    dto: CreateCurriculumDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const { tenantId, institutionId } = await this.resolveInstitution(ctx, dto.institutionId);
    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const dup = await tx.curriculum.findFirst({ where: { tenantId, institutionId, code } });
      if (dup) throw new ConflictException(`Curriculum code "${code}" already exists`);

      const curr = await tx.curriculum.create({
        data: {
          tenantId,
          institutionId,
          name: dto.name.trim(),
          code,
          description: dto.description || null,
        },
        include: { versions: true },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'CURRICULUM.CREATED',
          resourceType: 'Curriculum',
          resourceId: curr.id,
          metadata: { code },
        },
        tx,
      );
      return curr;
    });
  }

  async createVersion(
    curriculumId: string,
    dto: CreateCurriculumVersionDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const c = await this.prisma.withPlatformContext((tx) =>
        tx.curriculum.findUnique({ where: { id: curriculumId } }),
      );
      if (!c) throw new NotFoundException('Curriculum not found');
      tenantId = c.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const c = await tx.curriculum.findUnique({ where: { id: curriculumId } });
      if (!c || c.tenantId !== tenantId) throw new NotFoundException('Curriculum not found');

      const ver = await tx.curriculumVersion.create({
        data: {
          tenantId,
          curriculumId: c.id,
          versionLabel: dto.versionLabel.trim(),
          effectiveFrom: dto.effectiveFrom ? new Date(dto.effectiveFrom) : null,
          learningAreas: dto.learningAreas ?? [],
          learningOutcomes: dto.learningOutcomes ?? [],
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: c.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'CURRICULUM_VERSION.CREATED',
          resourceType: 'CurriculumVersion',
          resourceId: ver.id,
          metadata: { curriculumId: c.id, versionLabel: ver.versionLabel },
        },
        tx,
      );
      return ver;
    });
  }

  async listPrograms(ctx: VerifiedTenantContext, institutionId?: string) {
    if (ctx.isPlatformScope && !ctx.tenantId && !institutionId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.program.findMany({
          orderBy: { name: 'asc' },
          include: { courses: { orderBy: [{ semesterNumber: 'asc' }, { code: 'asc' }] } },
        }),
      );
    }
    const scope = await this.resolveInstitution(ctx, institutionId);
    return this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.program.findMany({
        where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
        orderBy: { name: 'asc' },
        include: { courses: { orderBy: [{ semesterNumber: 'asc' }, { code: 'asc' }] } },
      }),
    );
  }

  async createProgram(dto: CreateProgramDto, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    const { tenantId, institutionId } = await this.resolveInstitution(ctx, dto.institutionId);
    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const dup = await tx.program.findFirst({ where: { tenantId, institutionId, code } });
      if (dup) throw new ConflictException(`Programme code "${code}" already exists`);

      const prog = await tx.program.create({
        data: {
          tenantId,
          institutionId,
          name: dto.name.trim(),
          code,
          awardLevel: dto.awardLevel.trim(),
          durationYears: dto.durationYears ?? 3,
        },
        include: { courses: true },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'PROGRAM.CREATED',
          resourceType: 'Program',
          resourceId: prog.id,
          metadata: { code },
        },
        tx,
      );
      return prog;
    });
  }

  async createCourse(
    programId: string,
    dto: CreateCourseDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const p = await this.prisma.withPlatformContext((tx) =>
        tx.program.findUnique({ where: { id: programId } }),
      );
      if (!p) throw new NotFoundException('Programme not found');
      tenantId = p.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const p = await tx.program.findUnique({ where: { id: programId } });
      if (!p || p.tenantId !== tenantId) throw new NotFoundException('Programme not found');

      const course = await tx.course.create({
        data: {
          tenantId,
          programId: p.id,
          name: dto.name.trim(),
          code,
          creditValue: dto.creditValue ?? 3,
          semesterNumber: dto.semesterNumber ?? 1,
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: p.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'COURSE.CREATED',
          resourceType: 'Course',
          resourceId: course.id,
          metadata: { programId: p.id, code },
        },
        tx,
      );
      return course;
    });
  }
}
