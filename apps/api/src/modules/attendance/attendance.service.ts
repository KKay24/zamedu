import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceSessionType,
  AttendanceStatus,
  CorrectionStatus,
  Prisma,
} from '@prisma/client';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  ApproveCorrectionDto,
  BulkAttendanceDto,
  CreateAttendanceSessionDto,
  RequestCorrectionDto,
} from './dto/attendance.dto';

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async listSessions(
    ctx: VerifiedTenantContext,
    query: { institutionId?: string; classGroupId?: string },
  ) {
    const include = {
      classGroup: { select: { id: true, name: true } },
      stream: { select: { id: true, name: true } },
      subject: { select: { id: true, name: true } },
      _count: { select: { records: true } },
    };

    if (ctx.isPlatformScope && !ctx.tenantId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.attendanceSession.findMany({
          where: {
            ...(query.institutionId ? { institutionId: query.institutionId } : {}),
            ...(query.classGroupId ? { classGroupId: query.classGroupId } : {}),
          },
          include,
          orderBy: [{ sessionDate: 'desc' }, { createdAt: 'desc' }],
          take: 100,
        }),
      );
    }

    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    const instId = query.institutionId ?? ctx.institutionId ?? undefined;
    return this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.attendanceSession.findMany({
        where: {
          tenantId: ctx.tenantId!,
          ...(instId ? { institutionId: instId } : {}),
          ...(query.classGroupId ? { classGroupId: query.classGroupId } : {}),
        },
        include,
        orderBy: [{ sessionDate: 'desc' }, { createdAt: 'desc' }],
        take: 100,
      }),
    );
  }

  async getSession(id: string, ctx: VerifiedTenantContext) {
    const runner =
      ctx.isPlatformScope && !ctx.tenantId
        ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withPlatformContext(fn)
        : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withTenantContext(ctx.tenantId!, fn);

    const session = await runner((tx) =>
      tx.attendanceSession.findUnique({
        where: { id },
        include: {
          classGroup: { select: { id: true, name: true } },
          stream: { select: { id: true, name: true } },
          subject: { select: { id: true, name: true } },
          records: {
            include: {
              student: {
                select: { id: true, admissionNumber: true, firstName: true, lastName: true },
              },
            },
            orderBy: { student: { lastName: 'asc' } },
          },
        },
      }),
    );
    if (!session) throw new NotFoundException('Attendance session not found');
    return session;
  }

  async createSession(
    dto: CreateAttendanceSessionDto,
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
    if (!tenantId) throw new BadRequestException('Tenant context is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const ay = await tx.academicYear.findUnique({ where: { id: dto.academicYearId } });
      const campus = await tx.campus.findUnique({ where: { id: dto.campusId } });
      if (!ay || !campus || ay.institutionId !== campus.institutionId) {
        throw new ForbiddenException('Academic year and campus must belong to the same institution');
      }

      const session = await tx.attendanceSession.create({
        data: {
          tenantId,
          institutionId: ay.institutionId,
          campusId: campus.id,
          academicYearId: ay.id,
          termId: dto.termId || null,
          classGroupId: dto.classGroupId || null,
          streamId: dto.streamId || null,
          subjectId: dto.subjectId || null,
          sessionDate: new Date(dto.sessionDate),
          sessionType: dto.sessionType ?? AttendanceSessionType.DAILY,
          status: 'OPEN',
          notes: dto.notes?.trim() || null,
          recordedByUserId: actor.id,
        },
        include: {
          classGroup: { select: { id: true, name: true } },
          stream: { select: { id: true, name: true } },
          subject: { select: { id: true, name: true } },
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: ay.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'ATTENDANCE.SESSION_CREATED',
          resourceType: 'AttendanceSession',
          resourceId: session.id,
        },
        tx,
      );

      return session;
    });
  }

  async submitBulkRecords(
    sessionId: string,
    dto: BulkAttendanceDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const s = await this.prisma.withPlatformContext((tx) =>
        tx.attendanceSession.findUnique({ where: { id: sessionId } }),
      );
      if (!s) throw new NotFoundException('Attendance session not found');
      tenantId = s.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    await this.prisma.withTenantContext(tenantId, async (tx) => {
      const session = await tx.attendanceSession.findUnique({ where: { id: sessionId } });
      if (!session || session.tenantId !== tenantId) {
        throw new NotFoundException('Attendance session not found');
      }

      for (const item of dto.records) {
        const student = await tx.student.findUnique({ where: { id: item.studentId } });
        if (!student || student.institutionId !== session.institutionId) {
          throw new ForbiddenException('One or more students do not belong to this institution');
        }

        await tx.attendanceRecord.upsert({
          where: {
            tenantId_sessionId_studentId: {
              tenantId,
              sessionId: session.id,
              studentId: item.studentId,
            },
          },
          update: {
            status: item.status,
            remarks: item.remarks?.trim() || null,
          },
          create: {
            tenantId,
            sessionId: session.id,
            studentId: item.studentId,
            status: item.status,
            remarks: item.remarks?.trim() || null,
          },
        });
      }

      await tx.attendanceSession.update({
        where: { id: session.id },
        data: { status: 'SUBMITTED' },
      });

      const absentCount = dto.records.filter((r) => r.status === AttendanceStatus.ABSENT).length;
      await this.auditLogs.record(
        {
          tenantId,
          institutionId: session.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'ATTENDANCE.BULK_SUBMITTED',
          resourceType: 'AttendanceSession',
          resourceId: session.id,
          metadata: { recordCount: dto.records.length, absentCount },
        },
        tx,
      );
    });

    return this.getSession(sessionId, ctx);
  }

  async requestCorrection(
    recordId: string,
    dto: RequestCorrectionDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const r = await this.prisma.withPlatformContext((tx) =>
        tx.attendanceRecord.findUnique({ where: { id: recordId } }),
      );
      if (!r) throw new NotFoundException('Attendance record not found');
      tenantId = r.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const rec = await tx.attendanceRecord.findUnique({ where: { id: recordId } });
      if (!rec) throw new NotFoundException('Attendance record not found');

      const updated = await tx.attendanceRecord.update({
        where: { id: rec.id },
        data: {
          correctionStatus: CorrectionStatus.PENDING,
          correctionRequestedStatus: dto.requestedStatus,
          correctionReason: dto.reason.trim(),
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'ATTENDANCE.CORRECTION_REQUESTED',
          resourceType: 'AttendanceRecord',
          resourceId: rec.id,
          metadata: { from: rec.status, requested: dto.requestedStatus, reason: dto.reason },
        },
        tx,
      );

      return updated;
    });
  }

  async approveCorrection(
    recordId: string,
    dto: ApproveCorrectionDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const r = await this.prisma.withPlatformContext((tx) =>
        tx.attendanceRecord.findUnique({ where: { id: recordId } }),
      );
      if (!r) throw new NotFoundException('Attendance record not found');
      tenantId = r.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const rec = await tx.attendanceRecord.findUnique({ where: { id: recordId } });
      if (!rec) throw new NotFoundException('Attendance record not found');
      if (rec.correctionStatus !== CorrectionStatus.PENDING || !rec.correctionRequestedStatus) {
        throw new BadRequestException('No pending correction exists for this record');
      }

      const updated = await tx.attendanceRecord.update({
        where: { id: rec.id },
        data: {
          status: dto.approve ? rec.correctionRequestedStatus : rec.status,
          correctionStatus: dto.approve ? CorrectionStatus.APPROVED : CorrectionStatus.REJECTED,
          approvedByUserId: actor.id,
          approvedAt: new Date(),
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: dto.approve
            ? 'ATTENDANCE.CORRECTION_APPROVED'
            : 'ATTENDANCE.CORRECTION_REJECTED',
          resourceType: 'AttendanceRecord',
          resourceId: rec.id,
          metadata: { newStatus: updated.status },
        },
        tx,
      );

      return updated;
    });
  }

  async getSummaryReport(
    ctx: VerifiedTenantContext,
    query: { institutionId?: string; classGroupId?: string },
  ) {
    const runner =
      ctx.isPlatformScope && !ctx.tenantId
        ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withPlatformContext(fn)
        : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withTenantContext(ctx.tenantId!, fn);

    const records = await runner((tx) =>
      tx.attendanceRecord.findMany({
        where: {
          session: {
            ...(query.institutionId ? { institutionId: query.institutionId } : {}),
            ...(query.classGroupId ? { classGroupId: query.classGroupId } : {}),
          },
        },
        select: { status: true },
      }),
    );

    const totalRecords = records.length;
    const present = records.filter((r) => r.status === AttendanceStatus.PRESENT).length;
    const absent = records.filter((r) => r.status === AttendanceStatus.ABSENT).length;
    const late = records.filter((r) => r.status === AttendanceStatus.LATE).length;
    const excused = records.filter((r) => r.status === AttendanceStatus.EXCUSED).length;
    const attendanceRate =
      totalRecords === 0 ? 0 : Math.round(((present + late) / totalRecords) * 10000) / 100;

    return { totalRecords, present, absent, late, excused, attendanceRate };
  }
}
