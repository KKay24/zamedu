import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssessmentStatus,
  AttendanceStatus,
  EnrollmentStatus,
  Prisma,
  PromotionStatus,
} from '@prisma/client';
import PDFDocument from 'pdfkit';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { resolveGradeBand } from '../assessments/assessments.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  GenerateReportCardsDto,
  PromoteStudentsDto,
  UpdateReportCardDto,
} from './dto/report-cards.dto';

@Injectable()
export class ReportCardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async list(
    ctx: VerifiedTenantContext,
    query: {
      institutionId?: string;
      academicYearId?: string;
      termId?: string;
      classGroupId?: string;
    },
  ) {
    const include = {
      student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
      academicYear: { select: { id: true, name: true } },
      term: { select: { id: true, name: true } },
      classGroup: { select: { id: true, name: true } },
    };

    if (ctx.isPlatformScope && !ctx.tenantId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.reportCard.findMany({
          where: {
            ...(query.institutionId ? { institutionId: query.institutionId } : {}),
            ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
            ...(query.termId ? { termId: query.termId } : {}),
            ...(query.classGroupId ? { classGroupId: query.classGroupId } : {}),
          },
          include,
          orderBy: [{ classRank: 'asc' }, { overallAverage: 'desc' }],
        }),
      );
    }

    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    const instId = query.institutionId ?? ctx.institutionId ?? undefined;
    return this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.reportCard.findMany({
        where: {
          tenantId: ctx.tenantId!,
          ...(instId ? { institutionId: instId } : {}),
          ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
          ...(query.termId ? { termId: query.termId } : {}),
          ...(query.classGroupId ? { classGroupId: query.classGroupId } : {}),
        },
        include,
        orderBy: [{ classRank: 'asc' }, { overallAverage: 'desc' }],
      }),
    );
  }

  async generateForClass(
    dto: GenerateReportCardsDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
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
      const cg = await tx.classGroup.findUnique({ where: { id: dto.classGroupId } });
      if (!cg) throw new NotFoundException('Class group not found');

      // Find all published assessments for this class & term
      const publishedAssessments = await tx.assessment.findMany({
        where: {
          tenantId,
          academicYearId: dto.academicYearId,
          termId: dto.termId,
          classGroupId: cg.id,
          status: AssessmentStatus.PUBLISHED,
        },
        include: {
          subject: true,
          gradingScale: { include: { bands: { orderBy: { minScore: 'desc' } } } },
          results: true,
        },
      });

      if (publishedAssessments.length === 0) {
        throw new BadRequestException(
          'No PUBLISHED assessments exist for this class and term yet. Publish at least one assessment first.',
        );
      }

      // Collect all students who have results or active enrolment in this class
      const enrollments = await tx.enrollment.findMany({
        where: {
          tenantId,
          academicYearId: dto.academicYearId,
          classGroupId: cg.id,
        },
        select: { studentId: true },
      });

      const studentIdSet = new Set<string>(enrollments.map((e) => e.studentId));
      for (const a of publishedAssessments) {
        for (const r of a.results) {
          studentIdSet.add(r.studentId);
        }
      }

      const defaultScale =
        publishedAssessments[0].gradingScale ??
        (await tx.gradingScale.findFirst({
          where: { tenantId, institutionId: cg.institutionId },
          include: { bands: { orderBy: { minScore: 'desc' } } },
        }));

      // Build computed summaries per student
      const summaries: {
        studentId: string;
        overallAverage: number;
        overallGrade: string;
        attendancePresent: number;
        attendanceTotal: number;
        subjectsSnapshot: {
          subjectCode: string;
          subjectName: string;
          percentage: number;
          grade: string;
          remark: string;
          teacherComment: string | null;
        }[];
      }[] = [];

      for (const studentId of studentIdSet) {
        const subjectRows: {
          subjectCode: string;
          subjectName: string;
          percentage: number;
          grade: string;
          remark: string;
          teacherComment: string | null;
        }[] = [];

        for (const a of publishedAssessments) {
          const result = a.results.find((r) => r.studentId === studentId);
          if (result) {
            subjectRows.push({
              subjectCode: a.subject.code,
              subjectName: a.subject.name,
              percentage: Number(result.percentage),
              grade: result.grade ?? 'N/A',
              remark: result.remark ?? '',
              teacherComment: result.teacherComment,
            });
          }
        }

        if (subjectRows.length === 0) continue;

        const avg =
          Math.round(
            (subjectRows.reduce((s, r) => s + r.percentage, 0) / subjectRows.length) * 100,
          ) / 100;

        const band = defaultScale
          ? resolveGradeBand(avg, defaultScale.bands)
          : { grade: 'N/A', remark: '' };

        const attRecords = await tx.attendanceRecord.findMany({
          where: {
            tenantId,
            studentId,
            session: { academicYearId: dto.academicYearId, termId: dto.termId },
          },
          select: { status: true },
        });
        const attendanceTotal = attRecords.length;
        const attendancePresent = attRecords.filter(
          (r) => r.status === AttendanceStatus.PRESENT || r.status === AttendanceStatus.LATE,
        ).length;

        summaries.push({
          studentId,
          overallAverage: avg,
          overallGrade: band.grade,
          attendancePresent,
          attendanceTotal,
          subjectsSnapshot: subjectRows,
        });
      }

      // Sort descending by average to compute class rank
      summaries.sort((a, b) => b.overallAverage - a.overallAverage);
      const totalStudents = summaries.length;

      const createdCards = [];
      for (let i = 0; i < summaries.length; i++) {
        const s = summaries[i];
        const card = await tx.reportCard.upsert({
          where: {
            tenantId_studentId_academicYearId_termId: {
              tenantId,
              studentId: s.studentId,
              academicYearId: dto.academicYearId,
              termId: dto.termId,
            },
          },
          update: {
            classGroupId: cg.id,
            overallAverage: s.overallAverage.toFixed(2),
            overallGrade: s.overallGrade,
            classRank: i + 1,
            totalStudents,
            attendancePresent: s.attendancePresent,
            attendanceTotal: s.attendanceTotal,
            classTeacherComment: dto.classTeacherComment ?? undefined,
            headteacherComment: dto.headteacherComment ?? undefined,
            subjectsSnapshot: s.subjectsSnapshot,
            gradingScaleSnapshot: defaultScale
              ? { scaleName: defaultScale.name, bands: defaultScale.bands }
              : Prisma.JsonNull,
            publishedAt: new Date(),
          },
          create: {
            tenantId,
            institutionId: cg.institutionId,
            studentId: s.studentId,
            academicYearId: dto.academicYearId,
            termId: dto.termId,
            classGroupId: cg.id,
            overallAverage: s.overallAverage.toFixed(2),
            overallGrade: s.overallGrade,
            classRank: i + 1,
            totalStudents,
            attendancePresent: s.attendancePresent,
            attendanceTotal: s.attendanceTotal,
            classTeacherComment:
              dto.classTeacherComment ?? 'Good progress throughout the term. Keep working diligently.',
            headteacherComment:
              dto.headteacherComment ?? 'Well done. Maintain focus and discipline.',
            promotionStatus: PromotionStatus.PENDING,
            subjectsSnapshot: s.subjectsSnapshot,
            gradingScaleSnapshot: defaultScale
              ? { scaleName: defaultScale.name, bands: defaultScale.bands }
              : Prisma.JsonNull,
            publishedAt: new Date(),
          },
          include: {
            student: {
              select: { id: true, admissionNumber: true, firstName: true, lastName: true },
            },
            academicYear: { select: { id: true, name: true } },
            term: { select: { id: true, name: true } },
            classGroup: { select: { id: true, name: true } },
          },
        });
        createdCards.push(card);
      }

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: cg.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'REPORT_CARDS.GENERATED',
          resourceType: 'ReportCard',
          metadata: { classGroupId: cg.id, termId: dto.termId, count: createdCards.length },
        },
        tx,
      );

      return createdCards;
    });
  }

  async updateComments(
    id: string,
    dto: UpdateReportCardDto,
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
      const existing = await tx.reportCard.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('Report card not found');

      const updated = await tx.reportCard.update({
        where: { id },
        data: {
          classTeacherComment: dto.classTeacherComment,
          headteacherComment: dto.headteacherComment,
          promotionStatus: dto.promotionStatus,
        },
        include: {
          student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
          academicYear: { select: { id: true, name: true } },
          term: { select: { id: true, name: true } },
          classGroup: { select: { id: true, name: true } },
        },
      });

      await this.auditLogs.record(
        {
          tenantId: existing.tenantId,
          institutionId: existing.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'REPORT_CARD.UPDATED',
          resourceType: 'ReportCard',
          resourceId: existing.id,
        },
        tx,
      );

      return updated;
    });
  }

  async renderPdfBuffer(id: string, ctx: VerifiedTenantContext): Promise<{ filename: string; buffer: Buffer }> {
    const runner =
      ctx.isPlatformScope && !ctx.tenantId
        ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withPlatformContext(fn)
        : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withTenantContext(ctx.tenantId!, fn);

    const card = await runner((tx) =>
      tx.reportCard.findUnique({
        where: { id },
        include: {
          institution: true,
          student: { include: { campus: true } },
          academicYear: true,
          term: true,
          classGroup: { include: { gradeLevel: true } },
        },
      }),
    );

    if (!card) throw new NotFoundException('Report card not found');

    const subjects = (card.subjectsSnapshot as unknown as {
      subjectCode: string;
      subjectName: string;
      percentage: number;
      grade: string;
      remark: string;
      teacherComment?: string | null;
    }[]) ?? [];

    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 45 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const primaryColor = card.institution.primaryColor || '#173B65';

      // Institution Header Banner
      doc.rect(0, 0, doc.page.width, 95).fill(primaryColor);
      doc
        .fillColor('#FFFFFF')
        .fontSize(20)
        .font('Helvetica-Bold')
        .text(card.institution.name.toUpperCase(), 45, 24);
      doc
        .fontSize(10)
        .font('Helvetica')
        .text(
          card.institution.motto || 'OFFICIAL ACADEMIC REPORT CARD',
          45,
          50,
        );
      doc
        .fontSize(9)
        .text(
          [card.institution.address, card.institution.city, card.institution.countryCode]
            .filter(Boolean)
            .join(', '),
          45,
          66,
        );

      // Title
      doc
        .fillColor('#172033')
        .fontSize(14)
        .font('Helvetica-Bold')
        .text('STUDENT ACADEMIC REPORT CARD', 45, 115);

      // Student Details Box
      doc
        .roundedRect(45, 140, doc.page.width - 90, 74, 6)
        .strokeColor('#CBD5E1')
        .stroke();

      doc.fontSize(9.5).font('Helvetica-Bold').fillColor('#173B65');
      doc.text('Student Name:', 58, 152);
      doc.text('Admission No:', 58, 170);
      doc.text('Class / Grade:', 58, 188);

      doc.text('Academic Year:', 310, 152);
      doc.text('Term / Period:', 310, 170);
      doc.text('Attendance:', 310, 188);

      doc.font('Helvetica').fillColor('#172033');
      doc.text(`${card.student.firstName} ${card.student.lastName}`, 140, 152);
      doc.text(card.student.admissionNumber, 140, 170);
      doc.text(
        `${card.classGroup.name} (${card.classGroup.gradeLevel.name})`,
        140,
        188,
      );

      doc.text(card.academicYear.name, 395, 152);
      doc.text(card.term.name, 395, 170);
      const attPct =
        card.attendanceTotal > 0
          ? `${Math.round((card.attendancePresent / card.attendanceTotal) * 100)}%`
          : 'N/A';
      doc.text(`${card.attendancePresent}/${card.attendanceTotal} (${attPct})`, 395, 188);

      // Subject Results Table
      let y = 236;
      doc.rect(45, y, doc.page.width - 90, 24).fill('#F1F5F9');
      doc.fillColor('#173B65').font('Helvetica-Bold').fontSize(9.5);
      doc.text('Code', 55, y + 7);
      doc.text('Subject', 115, y + 7);
      doc.text('Score (%)', 300, y + 7);
      doc.text('Grade', 370, y + 7);
      doc.text('Remark', 430, y + 7);

      y += 28;
      doc.font('Helvetica').fontSize(9.5).fillColor('#172033');
      for (const subj of subjects) {
        doc.text(subj.subjectCode, 55, y);
        doc.text(subj.subjectName, 115, y, { width: 175 });
        doc.text(`${subj.percentage.toFixed(1)}%`, 300, y);
        doc.font('Helvetica-Bold').text(subj.grade, 370, y);
        doc.font('Helvetica').text(subj.remark || '—', 430, y, { width: 110 });
        y += 22;
        doc
          .moveTo(45, y - 4)
          .lineTo(doc.page.width - 45, y - 4)
          .strokeColor('#E2E8F0')
          .stroke();
      }

      // Overall Summary Bar
      y += 12;
      doc.roundedRect(45, y, doc.page.width - 90, 46, 6).fill('#F8FAFC').stroke('#CBD5E1');
      doc.fillColor('#173B65').font('Helvetica-Bold').fontSize(10);
      doc.text(`Overall Average: ${Number(card.overallAverage).toFixed(2)}%`, 60, y + 15);
      doc.text(`Overall Grade: ${card.overallGrade ?? 'N/A'}`, 230, y + 15);
      doc.text(
        `Class Position: ${card.classRank ?? '—'} / ${card.totalStudents ?? '—'}`,
        375,
        y + 15,
      );

      // Comments & Promotion
      y += 68;
      doc.fillColor('#173B65').font('Helvetica-Bold').fontSize(10).text('Class Teacher Remarks:', 45, y);
      doc
        .fillColor('#172033')
        .font('Helvetica')
        .fontSize(9.5)
        .text(card.classTeacherComment || '—', 45, y + 16, { width: doc.page.width - 90 });

      y += 52;
      doc.fillColor('#173B65').font('Helvetica-Bold').fontSize(10).text('Headteacher Remarks:', 45, y);
      doc
        .fillColor('#172033')
        .font('Helvetica')
        .fontSize(9.5)
        .text(card.headteacherComment || '—', 45, y + 16, { width: doc.page.width - 90 });

      y += 52;
      doc
        .fillColor('#0D9488')
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(`Promotion Status: ${card.promotionStatus}`, 45, y);

      // Footer
      doc
        .fillColor('#64748B')
        .font('Helvetica')
        .fontSize(8)
        .text(
          `Generated by ZAMEDU Education Management Platform · ${new Date().toISOString().slice(0, 10)}`,
          45,
          doc.page.height - 45,
          { align: 'center', width: doc.page.width - 90 },
        );

      doc.end();
    });

    const safeAdm = card.student.admissionNumber.replace(/[^A-Za-z0-9_-]/g, '_');
    return {
      filename: `ZAMEDU-ReportCard-${safeAdm}-${card.term.code}.pdf`,
      buffer,
    };
  }

  async promoteStudents(
    dto: PromoteStudentsDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    if (dto.sourceAcademicYearId === dto.targetAcademicYearId) {
      throw new BadRequestException(
        'Target academic year must be different from source academic year',
      );
    }

    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const ay = await this.prisma.withPlatformContext((tx) =>
        tx.academicYear.findUnique({ where: { id: dto.targetAcademicYearId } }),
      );
      if (!ay) throw new NotFoundException('Target academic year not found');
      tenantId = ay.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const [sourceAy, targetAy, campus, grade] = await Promise.all([
        tx.academicYear.findUnique({ where: { id: dto.sourceAcademicYearId } }),
        tx.academicYear.findUnique({ where: { id: dto.targetAcademicYearId } }),
        tx.campus.findUnique({ where: { id: dto.targetCampusId } }),
        tx.gradeLevel.findUnique({ where: { id: dto.targetGradeLevelId } }),
      ]);

      if (
        !sourceAy ||
        !targetAy ||
        !campus ||
        !grade ||
        sourceAy.institutionId !== targetAy.institutionId ||
        targetAy.institutionId !== campus.institutionId ||
        targetAy.institutionId !== grade.institutionId
      ) {
        throw new ForbiddenException(
          'Academic years, campus, and grade level must belong to the same institution',
        );
      }

      const newEnrollments = [];

      for (const studentId of dto.studentIds) {
        const student = await tx.student.findUnique({ where: { id: studentId } });
        if (!student || student.institutionId !== targetAy.institutionId) {
          throw new ForbiddenException('One or more students do not belong to this institution');
        }

        // Locate source enrolment for academic history lineage
        const sourceEnroll = await tx.enrollment.findFirst({
          where: { tenantId, studentId, academicYearId: sourceAy.id, termId: null },
          select: { id: true },
        });

        // Mark source academic year enrolment as PROMOTED
        await tx.enrollment.updateMany({
          where: {
            tenantId,
            studentId,
            academicYearId: sourceAy.id,
            status: EnrollmentStatus.ACTIVE,
          },
          data: { status: EnrollmentStatus.PROMOTED },
        });

        // Update report cards in source year to PROMOTED
        await tx.reportCard.updateMany({
          where: { tenantId, studentId, academicYearId: sourceAy.id },
          data: { promotionStatus: PromotionStatus.PROMOTED },
        });

        // Create (or update) annual enrolment in target academic year (respecting partial unique index)
        const existingTarget = await tx.enrollment.findFirst({
          where: { tenantId, studentId, academicYearId: targetAy.id, termId: null },
        });

        const enrollment = existingTarget
          ? await tx.enrollment.update({
              where: { id: existingTarget.id },
              data: {
                campusId: campus.id,
                gradeLevelId: grade.id,
                classGroupId: dto.targetClassGroupId || null,
                streamId: dto.targetStreamId || null,
                sourceEnrollmentId: sourceEnroll?.id ?? existingTarget.sourceEnrollmentId,
                status: EnrollmentStatus.ACTIVE,
                activatedAt: new Date(),
              },
            })
          : await tx.enrollment.create({
              data: {
                tenantId,
                institutionId: targetAy.institutionId,
                studentId,
                academicYearId: targetAy.id,
                campusId: campus.id,
                gradeLevelId: grade.id,
                classGroupId: dto.targetClassGroupId || null,
                streamId: dto.targetStreamId || null,
                sourceEnrollmentId: sourceEnroll?.id ?? null,
                entryType: 'RETURNING_STUDENT',
                status: EnrollmentStatus.ACTIVE,
                activatedAt: new Date(),
              },
            });
        newEnrollments.push(enrollment);
      }

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: targetAy.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'STUDENTS.PROMOTED',
          resourceType: 'Enrollment',
          metadata: {
            sourceAcademicYearId: sourceAy.id,
            targetAcademicYearId: targetAy.id,
            targetGradeLevelId: grade.id,
            promotedCount: newEnrollments.length,
          },
        },
        tx,
      );

      return { promotedCount: newEnrollments.length, enrollments: newEnrollments };
    });
  }
}
