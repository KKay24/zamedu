import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AssessmentStatus, Prisma } from '@prisma/client';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  CreateAssessmentDto,
  CreateGradingScaleDto,
  SubmitMarksDto,
  TransitionAssessmentStatusDto,
} from './dto/assessments.dto';

export function resolveGradeBand(
  percentage: number,
  bands: {
    grade: string;
    minScore: unknown;
    maxScore: unknown;
    gradePoint: unknown;
    remark: string | null;
  }[],
) {
  const sorted = [...bands].sort((a, b) => Number(b.minScore) - Number(a.minScore));
  for (const b of sorted) {
    const min = Number(b.minScore);
    const max = Number(b.maxScore);
    if (percentage >= min && percentage <= max + 0.009) {
      return {
        grade: b.grade,
        gradePoint: b.gradePoint !== null && b.gradePoint !== undefined ? Number(b.gradePoint) : null,
        remark: b.remark ?? '',
      };
    }
  }
  const lowest = sorted[sorted.length - 1];
  return lowest
    ? {
        grade: lowest.grade,
        gradePoint:
          lowest.gradePoint !== null && lowest.gradePoint !== undefined
            ? Number(lowest.gradePoint)
            : null,
        remark: lowest.remark ?? '',
      }
    : { grade: 'N/A', gradePoint: null, remark: '' };
}

@Injectable()
export class AssessmentsService {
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
    if (!tenantId) throw new BadRequestException('Tenant context or institutionId is required');

    if (!institutionId) {
      const list = await this.prisma.withTenantContext(tenantId, (tx) =>
        tx.institution.findMany({ where: { tenantId }, take: 2 }),
      );
      if (list.length !== 1) throw new BadRequestException('institutionId is required');
      institutionId = list[0].id;
    }
    return { tenantId, institutionId };
  }

  async listGradingScales(ctx: VerifiedTenantContext, institutionId?: string) {
    if (ctx.isPlatformScope && !ctx.tenantId && !institutionId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.gradingScale.findMany({
          include: { bands: { orderBy: { minScore: 'desc' } } },
          orderBy: { name: 'asc' },
        }),
      );
    }
    const scope = await this.resolveInstitution(ctx, institutionId);
    return this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.gradingScale.findMany({
        where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
        include: { bands: { orderBy: { minScore: 'desc' } } },
        orderBy: { name: 'asc' },
      }),
    );
  }

  async createGradingScale(
    dto: CreateGradingScaleDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const { tenantId, institutionId } = await this.resolveInstitution(ctx, dto.institutionId);
    const code = dto.code.trim().toUpperCase();

    for (const band of dto.bands) {
      if (band.maxScore < band.minScore) {
        throw new BadRequestException(
          `Grade band "${band.grade}" maxScore must be >= minScore`,
        );
      }
    }

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const dup = await tx.gradingScale.findFirst({ where: { tenantId, institutionId, code } });
      if (dup) throw new ConflictException(`Grading scale code "${code}" already exists`);

      if (dto.isDefault) {
        await tx.gradingScale.updateMany({
          where: { tenantId, institutionId, isDefault: true },
          data: { isDefault: false },
        });
      }

      const scale = await tx.gradingScale.create({
        data: {
          tenantId,
          institutionId,
          name: dto.name.trim(),
          code,
          description: dto.description?.trim() || null,
          isDefault: Boolean(dto.isDefault),
          bands: {
            create: dto.bands.map((b) => ({
              grade: b.grade.trim(),
              minScore: b.minScore.toFixed(2),
              maxScore: b.maxScore.toFixed(2),
              gradePoint: b.gradePoint !== undefined ? b.gradePoint.toFixed(2) : null,
              remark: b.remark?.trim() || null,
              isPassing: b.isPassing ?? true,
            })),
          },
        },
        include: { bands: { orderBy: { minScore: 'desc' } } },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'GRADING_SCALE.CREATED',
          resourceType: 'GradingScale',
          resourceId: scale.id,
          metadata: { code, bandCount: dto.bands.length },
        },
        tx,
      );

      return scale;
    });
  }

  async listAssessments(
    ctx: VerifiedTenantContext,
    query: { institutionId?: string; termId?: string; classGroupId?: string },
  ) {
    const include = {
      term: { select: { id: true, name: true } },
      classGroup: { select: { id: true, name: true } },
      subject: { select: { id: true, name: true, code: true } },
      gradingScale: { include: { bands: { orderBy: { minScore: 'desc' as const } } } },
      components: { orderBy: { sequence: 'asc' as const } },
      _count: { select: { results: true } },
    };

    if (ctx.isPlatformScope && !ctx.tenantId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.assessment.findMany({
          where: {
            ...(query.institutionId ? { institutionId: query.institutionId } : {}),
            ...(query.termId ? { termId: query.termId } : {}),
            ...(query.classGroupId ? { classGroupId: query.classGroupId } : {}),
          },
          include,
          orderBy: { createdAt: 'desc' },
        }),
      );
    }

    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    const instId = query.institutionId ?? ctx.institutionId ?? undefined;
    return this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.assessment.findMany({
        where: {
          tenantId: ctx.tenantId!,
          ...(instId ? { institutionId: instId } : {}),
          ...(query.termId ? { termId: query.termId } : {}),
          ...(query.classGroupId ? { classGroupId: query.classGroupId } : {}),
        },
        include,
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  async getAssessment(id: string, ctx: VerifiedTenantContext) {
    const runner =
      ctx.isPlatformScope && !ctx.tenantId
        ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withPlatformContext(fn)
        : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withTenantContext(ctx.tenantId!, fn);

    const assessment = await runner((tx) =>
      tx.assessment.findUnique({
        where: { id },
        include: {
          term: { select: { id: true, name: true } },
          classGroup: { select: { id: true, name: true } },
          subject: { select: { id: true, name: true, code: true } },
          gradingScale: { include: { bands: { orderBy: { minScore: 'desc' } } } },
          components: { orderBy: { sequence: 'asc' } },
          results: {
            include: {
              student: {
                select: { id: true, admissionNumber: true, firstName: true, lastName: true },
              },
            },
            orderBy: { percentage: 'desc' },
          },
        },
      }),
    );
    if (!assessment) throw new NotFoundException('Assessment not found');
    return assessment;
  }

  async createAssessment(
    dto: CreateAssessmentDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const totalWeight = dto.components.reduce((acc, c) => acc + c.weight, 0);
    if (Math.abs(totalWeight - 100) > 0.01) {
      throw new BadRequestException(
        `Assessment component weights must sum to 100 (received ${totalWeight})`,
      );
    }

    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const cg = await this.prisma.withPlatformContext((tx) =>
        tx.classGroup.findUnique({ where: { id: dto.classGroupId } }),
      );
      if (!cg) throw new NotFoundException('Class group not found');
      tenantId = cg.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const [cg, term, subject, scale] = await Promise.all([
        tx.classGroup.findUnique({ where: { id: dto.classGroupId } }),
        tx.term.findUnique({ where: { id: dto.termId } }),
        tx.subject.findUnique({ where: { id: dto.subjectId } }),
        tx.gradingScale.findUnique({ where: { id: dto.gradingScaleId } }),
      ]);

      if (
        !cg ||
        !term ||
        !subject ||
        !scale ||
        cg.institutionId !== term.institutionId ||
        cg.institutionId !== subject.institutionId ||
        cg.institutionId !== scale.institutionId
      ) {
        throw new ForbiddenException(
          'Class group, term, subject, and grading scale must belong to the same institution',
        );
      }

      const assessment = await tx.assessment.create({
        data: {
          tenantId,
          institutionId: cg.institutionId,
          academicYearId: dto.academicYearId,
          termId: term.id,
          classGroupId: cg.id,
          subjectId: subject.id,
          gradingScaleId: scale.id,
          name: dto.name.trim(),
          status: AssessmentStatus.MARKS_ENTRY,
          components: {
            create: dto.components.map((c, idx) => ({
              name: c.name.trim(),
              category: c.category?.trim() || 'EXAM',
              maxScore: c.maxScore.toFixed(2),
              weight: c.weight.toFixed(2),
              sequence: idx + 1,
            })),
          },
        },
        include: {
          components: { orderBy: { sequence: 'asc' } },
          gradingScale: { include: { bands: { orderBy: { minScore: 'desc' } } } },
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: cg.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'ASSESSMENT.CREATED',
          resourceType: 'Assessment',
          resourceId: assessment.id,
          metadata: { name: assessment.name, componentCount: dto.components.length },
        },
        tx,
      );

      return assessment;
    });
  }

  async submitMarks(
    assessmentId: string,
    dto: SubmitMarksDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const a = await this.prisma.withPlatformContext((tx) =>
        tx.assessment.findUnique({ where: { id: assessmentId } }),
      );
      if (!a) throw new NotFoundException('Assessment not found');
      tenantId = a.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    await this.prisma.withTenantContext(tenantId, async (tx) => {
      const assessment = await tx.assessment.findUnique({
        where: { id: assessmentId },
        include: {
          components: { orderBy: { sequence: 'asc' } },
          gradingScale: { include: { bands: { orderBy: { minScore: 'desc' } } } },
        },
      });
      if (!assessment) throw new NotFoundException('Assessment not found');

      if (assessment.status === AssessmentStatus.PUBLISHED) {
        throw new ForbiddenException(
          'Published academic results are locked and cannot be modified directly',
        );
      }

      const totalWeight = assessment.components.reduce((acc, c) => acc + Number(c.weight), 0);

      for (const entry of dto.entries) {
        const student = await tx.student.findUnique({ where: { id: entry.studentId } });
        if (!student || student.institutionId !== assessment.institutionId) {
          throw new ForbiddenException('Student does not belong to this institution');
        }

        let weightedSum = 0;
        const validatedScores: Record<string, number> = {};

        for (const comp of assessment.components) {
          const rawScore = Number(entry.componentScores[comp.id] ?? 0);
          const maxScore = Number(comp.maxScore);
          const weight = Number(comp.weight);

          if (Number.isNaN(rawScore) || rawScore < 0) {
            throw new BadRequestException(
              `Invalid mark for component "${comp.name}": mark cannot be negative`,
            );
          }
          if (rawScore > maxScore) {
            throw new BadRequestException(
              `Mark ${rawScore} exceeds maximum configured score ${maxScore} for "${comp.name}"`,
            );
          }

          validatedScores[comp.id] = rawScore;
          weightedSum += (rawScore / maxScore) * weight;
        }

        const weightedTotal = Math.round(weightedSum * 100) / 100;
        const percentage =
          totalWeight > 0 ? Math.round((weightedTotal / totalWeight) * 10000) / 100 : 0;
        const band = resolveGradeBand(percentage, assessment.gradingScale.bands);

        await tx.assessmentResult.upsert({
          where: {
            tenantId_assessmentId_studentId: {
              tenantId,
              assessmentId: assessment.id,
              studentId: student.id,
            },
          },
          update: {
            componentScores: validatedScores,
            weightedTotal: weightedTotal.toFixed(2),
            percentage: percentage.toFixed(2),
            grade: band.grade,
            gradePoint: band.gradePoint !== null ? band.gradePoint.toFixed(2) : null,
            remark: band.remark,
            teacherComment: entry.teacherComment?.trim() || null,
          },
          create: {
            tenantId,
            assessmentId: assessment.id,
            studentId: student.id,
            componentScores: validatedScores,
            weightedTotal: weightedTotal.toFixed(2),
            percentage: percentage.toFixed(2),
            grade: band.grade,
            gradePoint: band.gradePoint !== null ? band.gradePoint.toFixed(2) : null,
            remark: band.remark,
            teacherComment: entry.teacherComment?.trim() || null,
          },
        });
      }

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: assessment.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'ASSESSMENT.MARKS_SUBMITTED',
          resourceType: 'Assessment',
          resourceId: assessment.id,
          metadata: { studentCount: dto.entries.length },
        },
        tx,
      );
    });

    return this.getAssessment(assessmentId, ctx);
  }

  async transitionStatus(
    assessmentId: string,
    dto: TransitionAssessmentStatusDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const a = await this.prisma.withPlatformContext((tx) =>
        tx.assessment.findUnique({ where: { id: assessmentId } }),
      );
      if (!a) throw new NotFoundException('Assessment not found');
      tenantId = a.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const assessment = await tx.assessment.findUnique({
        where: { id: assessmentId },
        include: {
          gradingScale: { include: { bands: { orderBy: { minScore: 'desc' } } } },
        },
      });
      if (!assessment) throw new NotFoundException('Assessment not found');

      if (assessment.status === AssessmentStatus.PUBLISHED) {
        throw new ForbiddenException('Published assessments cannot change status directly');
      }

      const data: Prisma.AssessmentUpdateInput = { status: dto.status };
      if (dto.status === AssessmentStatus.VERIFIED) {
        data.verifiedByUserId = actor.id;
        data.verifiedAt = new Date();
      } else if (dto.status === AssessmentStatus.APPROVED) {
        data.approvedByUserId = actor.id;
        data.approvedAt = new Date();
      } else if (dto.status === AssessmentStatus.PUBLISHED) {
        // Freeze historical grading scale snapshot when publishing!
        data.publishedAt = new Date();
        data.gradingScaleSnapshot = {
          scaleId: assessment.gradingScale.id,
          scaleCode: assessment.gradingScale.code,
          scaleName: assessment.gradingScale.name,
          bands: assessment.gradingScale.bands.map((b) => ({
            grade: b.grade,
            minScore: Number(b.minScore),
            maxScore: Number(b.maxScore),
            gradePoint: b.gradePoint ? Number(b.gradePoint) : null,
            remark: b.remark,
            isPassing: b.isPassing,
          })),
        };
      }

      const updated = await tx.assessment.update({
        where: { id: assessment.id },
        data,
        include: {
          components: { orderBy: { sequence: 'asc' } },
          gradingScale: { include: { bands: { orderBy: { minScore: 'desc' } } } },
          results: {
            include: {
              student: {
                select: { id: true, admissionNumber: true, firstName: true, lastName: true },
              },
            },
          },
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: assessment.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: `ASSESSMENT.${dto.status}`,
          resourceType: 'Assessment',
          resourceId: assessment.id,
          metadata: { from: assessment.status, to: dto.status },
        },
        tx,
      );

      return updated;
    });
  }
}
