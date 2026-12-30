import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AnnouncementAudience,
  AssessmentStatus,
  AttendanceStatus,
  EnrollmentStatus,
  InvoiceStatus,
  Prisma,
} from '@prisma/client';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { FinanceService } from '../finance/finance.service';
import { fromCents, toCents } from '../finance/money.util';
import { ReportCardsService } from '../report-cards/report-cards.service';
import { SendPortalMessageDto } from './dto/portals.dto';

@Injectable()
export class PortalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reportCardsService: ReportCardsService,
    private readonly financeService: FinanceService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  // =========================================================================
  // GUARDIAN RELATIONSHIP ENFORCEMENT HELPER (SECURITY CRITICAL)
  // =========================================================================

  private async assertGuardianLinkedToStudent(
    tx: Prisma.TransactionClient,
    tenantId: string,
    user: AuthenticatedUser,
    studentId: string,
  ) {
    const link = await tx.studentGuardian.findFirst({
      where: {
        tenantId,
        studentId,
        guardian: { userId: user.id },
      },
      include: {
        guardian: true,
        student: {
          include: {
            institution: true,
            campus: true,
            enrollments: {
              where: { status: EnrollmentStatus.ACTIVE },
              orderBy: { createdAt: 'desc' },
              take: 1,
              include: { gradeLevel: true, classGroup: true },
            },
          },
        },
      },
    });

    if (!link) {
      await this.auditLogs.record(
        {
          tenantId,
          actorUserId: user.id,
          actorEmail: user.email,
          action: 'SECURITY.UNLINKED_GUARDIAN_ACCESS_BLOCKED',
          resourceType: 'Student',
          resourceId: studentId,
        },
        tx,
      );
      throw new ForbiddenException(
        'Access denied: you are not a registered guardian for this student',
      );
    }

    return link;
  }

  // =========================================================================
  // PARENT & GUARDIAN PORTAL
  // =========================================================================

  async getParentLinkedStudents(user: AuthenticatedUser, ctx: VerifiedTenantContext) {
    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(ctx.tenantId, async (tx) => {
      const links = await tx.studentGuardian.findMany({
        where: {
          tenantId: ctx.tenantId!,
          guardian: { userId: user.id },
        },
        include: {
          student: { include: { institution: { select: { name: true } } } },
        },
        orderBy: { isPrimary: 'desc' },
      });

      return links.map((l) => ({
        studentId: l.student.id,
        admissionNumber: l.student.admissionNumber,
        firstName: l.student.firstName,
        lastName: l.student.lastName,
        institutionName: l.student.institution.name,
        relationship: l.relationship,
        isPrimary: l.isPrimary,
      }));
    });
  }

  async getParentStudentOverview(
    studentId: string,
    user: AuthenticatedUser,
    ctx: VerifiedTenantContext,
  ) {
    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');

    const outcome = await this.prisma.withTenantContext(ctx.tenantId, async (tx) => {
      // Check linkage; if unlinked, commit audit event cleanly before throwing outside tx
      const link = await tx.studentGuardian.findFirst({
        where: { tenantId: ctx.tenantId!, studentId, guardian: { userId: user.id } },
        include: {
          student: {
            include: {
              institution: true,
              campus: true,
              enrollments: {
                where: { status: EnrollmentStatus.ACTIVE },
                orderBy: { createdAt: 'desc' },
                take: 1,
                include: { gradeLevel: true, classGroup: true },
              },
            },
          },
        },
      });

      if (!link) {
        await this.auditLogs.record(
          {
            tenantId: ctx.tenantId!,
            actorUserId: user.id,
            actorEmail: user.email,
            action: 'SECURITY.UNLINKED_GUARDIAN_ACCESS_BLOCKED',
            resourceType: 'Student',
            resourceId: studentId,
          },
          tx,
        );
        return { allowed: false as const };
      }

      const st = link.student;
      const [attRecords, results, reportCards, invoices, payments, announcements] =
        await Promise.all([
          tx.attendanceRecord.findMany({
            where: { tenantId: ctx.tenantId!, studentId: st.id },
            include: { session: { select: { sessionDate: true, sessionType: true } } },
            orderBy: { session: { sessionDate: 'desc' } },
            take: 30,
          }),
          tx.assessmentResult.findMany({
            where: {
              tenantId: ctx.tenantId!,
              studentId: st.id,
              assessment: { status: AssessmentStatus.PUBLISHED },
            },
            include: {
              assessment: {
                include: {
                  subject: { select: { name: true, code: true } },
                  term: { select: { name: true } },
                },
              },
            },
            orderBy: { updatedAt: 'desc' },
          }),
          tx.reportCard.findMany({
            where: { tenantId: ctx.tenantId!, studentId: st.id },
            include: {
              academicYear: { select: { id: true, name: true } },
              term: { select: { id: true, name: true } },
              classGroup: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: 'desc' },
          }),
          tx.invoice.findMany({
            where: {
              tenantId: ctx.tenantId!,
              studentId: st.id,
              status: { not: InvoiceStatus.VOID },
            },
            include: { items: true, term: { select: { id: true, name: true } } },
            orderBy: { issuedAt: 'desc' },
          }),
          tx.payment.findMany({
            where: { tenantId: ctx.tenantId!, studentId: st.id },
            include: { allocations: { include: { invoice: { select: { id: true, invoiceNumber: true, totalAmount: true, balance: true } } } } },
            orderBy: { paidAt: 'desc' },
          }),
          tx.announcement.findMany({
            where: {
              tenantId: ctx.tenantId!,
              institutionId: st.institutionId,
              audience: { in: [AnnouncementAudience.ALL, AnnouncementAudience.PARENTS] },
            },
            include: { author: { select: { firstName: true, lastName: true } } },
            orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
            take: 15,
          }),
        ]);

      const totalAtt = attRecords.length;
      const present = attRecords.filter((r) => r.status === AttendanceStatus.PRESENT).length;
      const late = attRecords.filter((r) => r.status === AttendanceStatus.LATE).length;
      const absent = attRecords.filter((r) => r.status === AttendanceStatus.ABSENT).length;
      const excused = attRecords.filter((r) => r.status === AttendanceStatus.EXCUSED).length;
      const attendanceRate =
        totalAtt === 0 ? 0 : Math.round(((present + late) / totalAtt) * 10000) / 100;

      const totalInvoicedCents = invoices.reduce((s, i) => s + toCents(i.totalAmount), 0n);
      const totalPaidCents = invoices.reduce((s, i) => s + toCents(i.paidAmount), 0n);
      const balanceCents = invoices.reduce((s, i) => s + toCents(i.balance), 0n);

      const latestEnroll = st.enrollments[0];

      return {
        allowed: true as const,
        data: {
          student: {
            id: st.id,
            admissionNumber: st.admissionNumber,
            firstName: st.firstName,
            lastName: st.lastName,
            status: st.status,
            institutionName: st.institution.name,
            campusName: st.campus?.name ?? null,
            currentGrade: latestEnroll?.gradeLevel?.name ?? null,
            currentClass: latestEnroll?.classGroup?.name ?? null,
          },
          relationship: link.relationship,
          attendanceSummary: { total: totalAtt, present, late, absent, excused, attendanceRate },
          recentAttendance: attRecords.map((r) => ({
            id: r.id,
            sessionDate: r.session.sessionDate,
            sessionType: r.session.sessionType,
            status: r.status,
            remarks: r.remarks,
          })),
          publishedResults: results.map((r) => ({
            id: r.id,
            assessmentName: r.assessment.name,
            subjectName: r.assessment.subject.name,
            subjectCode: r.assessment.subject.code,
            termName: r.assessment.term.name,
            percentage: r.percentage,
            grade: r.grade,
            remark: r.remark,
            teacherComment: r.teacherComment,
          })),
          reportCards,
          financeSummary: {
            currency: st.institution.currency,
            totalInvoiced: fromCents(totalInvoicedCents),
            totalPaid: fromCents(totalPaidCents),
            outstandingBalance: fromCents(balanceCents),
          },
          invoices,
          payments,
          announcements: announcements.map((a) => ({
            ...a,
            authorName: a.author ? `${a.author.firstName} ${a.author.lastName}` : 'School Office',
          })),
        },
      };
    });

    if (!outcome.allowed) {
      throw new ForbiddenException(
        'Access denied: you are not a registered guardian for this student',
      );
    }

    return outcome.data;
  }

  async downloadParentReportCardPdf(
    studentId: string,
    reportCardId: string,
    user: AuthenticatedUser,
    ctx: VerifiedTenantContext,
  ) {
    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');

    await this.prisma.withTenantContext(ctx.tenantId, async (tx) => {
      await this.assertGuardianLinkedToStudent(tx, ctx.tenantId!, user, studentId);
      const rc = await tx.reportCard.findUnique({ where: { id: reportCardId } });
      if (!rc || rc.studentId !== studentId) {
        throw new ForbiddenException('Report card does not belong to the linked student');
      }
    });

    return this.reportCardsService.renderPdfBuffer(reportCardId, ctx);
  }

  async downloadParentReceiptPdf(
    studentId: string,
    paymentId: string,
    user: AuthenticatedUser,
    ctx: VerifiedTenantContext,
  ) {
    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');

    await this.prisma.withTenantContext(ctx.tenantId, async (tx) => {
      await this.assertGuardianLinkedToStudent(tx, ctx.tenantId!, user, studentId);
      const p = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!p || p.studentId !== studentId) {
        throw new ForbiddenException('Receipt does not belong to the linked student');
      }
    });

    return this.financeService.renderReceiptPdf(paymentId, ctx);
  }

  async listParentMessages(user: AuthenticatedUser, ctx: VerifiedTenantContext) {
    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    return this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.portalMessage.findMany({
        where: { tenantId: ctx.tenantId!, senderUserId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    );
  }

  async sendParentMessage(
    dto: SendPortalMessageDto,
    user: AuthenticatedUser,
    ctx: VerifiedTenantContext,
  ) {
    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(ctx.tenantId, async (tx) => {
      let institutionId = ctx.institutionId ?? null;
      if (dto.studentId) {
        const link = await this.assertGuardianLinkedToStudent(tx, ctx.tenantId!, user, dto.studentId);
        institutionId = link.student.institutionId;
      } else if (!institutionId) {
        const g = await tx.guardian.findFirst({ where: { tenantId: ctx.tenantId!, userId: user.id } });
        if (!g) throw new ForbiddenException('No guardian profile linked to your account');
        institutionId = g.institutionId;
      }

      const msg = await tx.portalMessage.create({
        data: {
          tenantId: ctx.tenantId!,
          institutionId,
          studentId: dto.studentId || null,
          senderUserId: user.id,
          senderName: `${user.firstName} ${user.lastName}`,
          senderRole: 'PARENT',
          subject: dto.subject.trim(),
          body: dto.body.trim(),
        },
      });

      await this.auditLogs.record(
        {
          tenantId: ctx.tenantId!,
          institutionId,
          actorUserId: user.id,
          actorEmail: user.email,
          action: 'PORTAL.PARENT_MESSAGE_SENT',
          resourceType: 'PortalMessage',
          resourceId: msg.id,
        },
        tx,
      );

      return msg;
    });
  }

  // =========================================================================
  // TEACHER PORTAL
  // =========================================================================

  async getTeacherOverview(user: AuthenticatedUser, ctx: VerifiedTenantContext) {
    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(ctx.tenantId, async (tx) => {
      const staffProfile = await tx.staffProfile.findFirst({
        where: { tenantId: ctx.tenantId!, userId: user.id },
      });

      const allocations = staffProfile
        ? await tx.classSubject.findMany({
            where: { tenantId: ctx.tenantId!, teacherId: staffProfile.id },
            include: {
              subject: { select: { id: true, name: true, code: true } },
              classGroup: { select: { id: true, name: true, code: true } },
              stream: { select: { id: true, name: true, code: true } },
              teacher: {
                select: { id: true, firstName: true, lastName: true, employeeNumber: true },
              },
            },
          })
        : [];

      const allocIds = allocations.map((a) => a.id);
      const classGroupIds = Array.from(new Set(allocations.map((a) => a.classGroupId)));

      const [timetableSlots, enrollments, recentSessions, recentAssessments, announcements] =
        await Promise.all([
          allocIds.length > 0
            ? tx.timetableSlot.findMany({
                where: { tenantId: ctx.tenantId!, classSubjectId: { in: allocIds } },
                include: {
                  classSubject: {
                    include: {
                      subject: { select: { id: true, name: true, code: true } },
                      classGroup: { select: { id: true, name: true, code: true } },
                      stream: { select: { id: true, name: true, code: true } },
                      teacher: {
                        select: { id: true, firstName: true, lastName: true, employeeNumber: true },
                      },
                    },
                  },
                },
                orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
              })
            : [],
          classGroupIds.length > 0
            ? tx.enrollment.findMany({
                where: {
                  tenantId: ctx.tenantId!,
                  classGroupId: { in: classGroupIds },
                  status: EnrollmentStatus.ACTIVE,
                },
                include: {
                  classGroup: { select: { id: true, name: true } },
                  student: {
                    select: {
                      id: true,
                      admissionNumber: true,
                      firstName: true,
                      lastName: true,
                      status: true,
                    },
                  },
                },
              })
            : [],
          classGroupIds.length > 0
            ? tx.attendanceSession.findMany({
                where: { tenantId: ctx.tenantId!, classGroupId: { in: classGroupIds } },
                include: {
                  classGroup: { select: { id: true, name: true } },
                  _count: { select: { records: true } },
                },
                orderBy: { sessionDate: 'desc' },
                take: 10,
              })
            : [],
          classGroupIds.length > 0
            ? tx.assessment.findMany({
                where: { tenantId: ctx.tenantId!, classGroupId: { in: classGroupIds } },
                include: {
                  term: { select: { id: true, name: true } },
                  classGroup: { select: { id: true, name: true } },
                  subject: { select: { id: true, name: true, code: true } },
                  _count: { select: { results: true } },
                },
                orderBy: { createdAt: 'desc' },
                take: 10,
              })
            : [],
          tx.announcement.findMany({
            where: {
              tenantId: ctx.tenantId!,
              ...(staffProfile ? { institutionId: staffProfile.institutionId } : {}),
              audience: { in: [AnnouncementAudience.ALL, AnnouncementAudience.TEACHERS] },
            },
            include: { author: { select: { firstName: true, lastName: true } } },
            orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
            take: 15,
          }),
        ]);

      const classMap = new Map<
        string,
        { classGroupId: string; classGroupName: string; students: any[] }
      >();
      for (const en of enrollments) {
        if (!en.classGroupId || !en.classGroup) continue;
        const entry = classMap.get(en.classGroupId) ?? {
          classGroupId: en.classGroupId,
          classGroupName: en.classGroup.name,
          students: [],
        };
        entry.students.push(en.student);
        classMap.set(en.classGroupId, entry);
      }

      return {
        staffProfile,
        allocations,
        timetableSlots,
        assignedStudents: Array.from(classMap.values()),
        recentSessions,
        recentAssessments,
        announcements: announcements.map((a) => ({
          ...a,
          authorName: a.author ? `${a.author.firstName} ${a.author.lastName}` : 'School Office',
        })),
      };
    });
  }

  // =========================================================================
  // STUDENT PORTAL
  // =========================================================================

  async getStudentOverview(user: AuthenticatedUser, ctx: VerifiedTenantContext) {
    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(ctx.tenantId, async (tx) => {
      const student = await tx.student.findFirst({
        where: { tenantId: ctx.tenantId!, userId: user.id },
        include: {
          institution: true,
          campus: true,
          enrollments: {
            where: { status: EnrollmentStatus.ACTIVE },
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { gradeLevel: true, classGroup: true },
          },
        },
      });

      if (!student) {
        throw new NotFoundException('No student profile is linked to your account');
      }

      const activeClassGroupId = student.enrollments[0]?.classGroupId ?? null;

      const [timetableSlots, attRecords, results, reportCards, curricula, announcements, invoices] =
        await Promise.all([
          activeClassGroupId
            ? tx.timetableSlot.findMany({
                where: {
                  tenantId: ctx.tenantId!,
                  classSubject: { classGroupId: activeClassGroupId },
                },
                include: {
                  classSubject: {
                    include: {
                      subject: { select: { id: true, name: true, code: true } },
                      classGroup: { select: { id: true, name: true, code: true } },
                      stream: { select: { id: true, name: true, code: true } },
                      teacher: {
                        select: { id: true, firstName: true, lastName: true, employeeNumber: true },
                      },
                    },
                  },
                },
                orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
              })
            : [],
          tx.attendanceRecord.findMany({
            where: { tenantId: ctx.tenantId!, studentId: student.id },
            include: {
              session: {
                select: {
                  sessionDate: true,
                  subject: { select: { name: true } },
                },
              },
            },
            orderBy: { createdAt: 'desc' },
            take: 50,
          }),
          tx.assessmentResult.findMany({
            where: {
              tenantId: ctx.tenantId!,
              studentId: student.id,
              assessment: { status: AssessmentStatus.PUBLISHED },
            },
            include: {
              assessment: {
                include: {
                  subject: { select: { name: true, code: true } },
                  term: { select: { name: true } },
                },
              },
            },
            orderBy: { updatedAt: 'desc' },
          }),
          tx.reportCard.findMany({
            where: { tenantId: ctx.tenantId!, studentId: student.id },
            include: {
              academicYear: { select: { id: true, name: true } },
              term: { select: { id: true, name: true } },
              classGroup: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: 'desc' },
          }),
          tx.curriculum.findMany({
            where: { tenantId: ctx.tenantId!, institutionId: student.institutionId, isActive: true },
            include: { versions: { where: { isActive: true } } },
          }),
          tx.announcement.findMany({
            where: {
              tenantId: ctx.tenantId!,
              institutionId: student.institutionId,
              audience: { in: [AnnouncementAudience.ALL, AnnouncementAudience.STUDENTS] },
            },
            include: { author: { select: { firstName: true, lastName: true } } },
            orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
            take: 15,
          }),
          tx.invoice.findMany({
            where: { tenantId: ctx.tenantId!, studentId: student.id },
            orderBy: { createdAt: 'desc' },
            take: 25,
            select: {
              id: true,
              invoiceNumber: true,
              currency: true,
              totalAmount: true,
              paidAmount: true,
              balance: true,
              status: true,
              dueDate: true,
              notes: true,
            },
          }),
        ]);

      const total = attRecords.length;
      const present = attRecords.filter((r) => r.status === AttendanceStatus.PRESENT).length;
      const late = attRecords.filter((r) => r.status === AttendanceStatus.LATE).length;
      const absent = attRecords.filter((r) => r.status === AttendanceStatus.ABSENT).length;
      const excused = attRecords.filter((r) => r.status === AttendanceStatus.EXCUSED).length;
      const attendanceRate =
        total === 0 ? 0 : Math.round(((present + late) / total) * 10000) / 100;

      const latestEnroll = student.enrollments[0];

      const totalBilled = invoices.reduce((sum, inv) => sum + Number(inv.totalAmount), 0);
      const totalPaid = invoices.reduce((sum, inv) => sum + Number(inv.paidAmount), 0);
      const outstandingBalance = invoices.reduce((sum, inv) => sum + Number(inv.balance), 0);
      const currency = invoices[0]?.currency ?? student.institution.currency ?? 'ZMW';

      return {
        student: {
          id: student.id,
          admissionNumber: student.admissionNumber,
          firstName: student.firstName,
          lastName: student.lastName,
          status: student.status,
          institutionName: student.institution.name,
          campusName: student.campus?.name ?? null,
          currentGrade: latestEnroll?.gradeLevel?.name ?? null,
          currentClass: latestEnroll?.classGroup?.name ?? null,
        },
        timetableSlots,
        attendanceSummary: { total, present, late, absent, excused, attendanceRate },
        recentAttendance: attRecords.map((r) => ({
          id: r.id,
          date: r.session?.sessionDate?.toISOString() ?? '',
          status: r.status,
          subjectName: r.session?.subject?.name ?? null,
          remarks: r.remarks ?? null,
        })),
        invoices: invoices.map((inv) => ({
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          currency: inv.currency,
          totalAmount: String(inv.totalAmount),
          paidAmount: String(inv.paidAmount),
          balance: String(inv.balance),
          status: inv.status,
          dueDate: inv.dueDate ? inv.dueDate.toISOString() : null,
          notes: inv.notes,
        })),
        feeSummary: { currency, totalBilled, totalPaid, outstandingBalance },
        publishedResults: results.map((r) => ({
          id: r.id,
          assessmentName: r.assessment.name,
          subjectName: r.assessment.subject.name,
          subjectCode: r.assessment.subject.code,
          termName: r.assessment.term.name,
          percentage: r.percentage,
          grade: r.grade,
          remark: r.remark,
          teacherComment: r.teacherComment,
        })),
        reportCards,
        curricula,
        announcements: announcements.map((a) => ({
          ...a,
          authorName: a.author ? `${a.author.firstName} ${a.author.lastName}` : 'School Office',
        })),
      };
    });
  }

  async downloadStudentReportCardPdf(
    reportCardId: string,
    user: AuthenticatedUser,
    ctx: VerifiedTenantContext,
  ) {
    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');

    await this.prisma.withTenantContext(ctx.tenantId, async (tx) => {
      const student = await tx.student.findFirst({
        where: { tenantId: ctx.tenantId!, userId: user.id },
      });
      if (!student) throw new ForbiddenException('No student profile linked to your account');

      const rc = await tx.reportCard.findUnique({ where: { id: reportCardId } });
      if (!rc || rc.studentId !== student.id) {
        throw new ForbiddenException('Access denied: report card does not belong to you');
      }
    });

    return this.reportCardsService.renderPdfBuffer(reportCardId, ctx);
  }
}
