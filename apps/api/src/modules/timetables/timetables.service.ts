import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { StaffType } from '@prisma/client';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  CreateClassSubjectDto,
  CreateStaffDto,
  CreateTimetableSlotDto,
} from './dto/timetables.dto';

@Injectable()
export class TimetablesService {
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

  async listStaff(ctx: VerifiedTenantContext, institutionId?: string) {
    if (ctx.isPlatformScope && !ctx.tenantId && !institutionId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.staffProfile.findMany({ orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }] }),
      );
    }
    const scope = await this.resolveInstitution(ctx, institutionId);
    return this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.staffProfile.findMany({
        where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      }),
    );
  }

  async createStaff(dto: CreateStaffDto, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    const { tenantId, institutionId } = await this.resolveInstitution(ctx, dto.institutionId);
    const empNo = dto.employeeNumber.trim().toUpperCase();
    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const dup = await tx.staffProfile.findFirst({
        where: { tenantId, institutionId, employeeNumber: empNo },
      });
      if (dup) throw new ConflictException(`Employee number "${empNo}" already exists`);

      const staff = await tx.staffProfile.create({
        data: {
          tenantId,
          institutionId,
          campusId: dto.campusId || null,
          employeeNumber: empNo,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          email: dto.email?.trim().toLowerCase() || null,
          phone: dto.phone?.trim() || null,
          staffType: dto.staffType ?? StaffType.TEACHER,
          department: dto.department?.trim() || null,
          specialization: dto.specialization?.trim() || null,
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'STAFF.CREATED',
          resourceType: 'StaffProfile',
          resourceId: staff.id,
          metadata: { employeeNumber: empNo },
        },
        tx,
      );
      return staff;
    });
  }

  async listAllocations(
    ctx: VerifiedTenantContext,
    query: { institutionId?: string; classGroupId?: string },
  ) {
    const include = {
      subject: { select: { id: true, name: true, code: true } },
      classGroup: { select: { id: true, name: true, code: true } },
      stream: { select: { id: true, name: true, code: true } },
      teacher: { select: { id: true, firstName: true, lastName: true, employeeNumber: true } },
    };

    if (ctx.isPlatformScope && !ctx.tenantId && !query.institutionId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.classSubject.findMany({
          where: query.classGroupId ? { classGroupId: query.classGroupId } : undefined,
          include,
          orderBy: { createdAt: 'desc' },
        }),
      );
    }
    const scope = await this.resolveInstitution(ctx, query.institutionId);
    return this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.classSubject.findMany({
        where: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          ...(query.classGroupId ? { classGroupId: query.classGroupId } : {}),
        },
        include,
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  async createAllocation(
    dto: CreateClassSubjectDto,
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
      if (!cg || cg.tenantId !== tenantId) throw new NotFoundException('Class group not found');

      const subject = await tx.subject.findUnique({ where: { id: dto.subjectId } });
      if (!subject || subject.institutionId !== cg.institutionId) {
        throw new ForbiddenException('Subject does not belong to this institution');
      }

      if (dto.teacherId) {
        const teacher = await tx.staffProfile.findUnique({ where: { id: dto.teacherId } });
        if (!teacher || teacher.institutionId !== cg.institutionId) {
          throw new ForbiddenException('Teacher does not belong to this institution');
        }
      }

      const allocation = await tx.classSubject.create({
        data: {
          tenantId,
          institutionId: cg.institutionId,
          academicYearId: dto.academicYearId,
          classGroupId: cg.id,
          streamId: dto.streamId || null,
          subjectId: subject.id,
          teacherId: dto.teacherId || null,
          periodsPerWeek: dto.periodsPerWeek ?? 4,
        },
        include: {
          subject: { select: { id: true, name: true, code: true } },
          classGroup: { select: { id: true, name: true, code: true } },
          stream: { select: { id: true, name: true, code: true } },
          teacher: { select: { id: true, firstName: true, lastName: true, employeeNumber: true } },
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: cg.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'TEACHER_ALLOCATION.CREATED',
          resourceType: 'ClassSubject',
          resourceId: allocation.id,
        },
        tx,
      );
      return allocation;
    });
  }

  async listSlots(
    ctx: VerifiedTenantContext,
    query: { institutionId?: string; classGroupId?: string },
  ) {
    const include = {
      classSubject: {
        include: {
          subject: { select: { id: true, name: true, code: true } },
          classGroup: { select: { id: true, name: true, code: true } },
          stream: { select: { id: true, name: true, code: true } },
          teacher: { select: { id: true, firstName: true, lastName: true, employeeNumber: true } },
        },
      },
    };

    if (ctx.isPlatformScope && !ctx.tenantId && !query.institutionId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.timetableSlot.findMany({
          where: query.classGroupId
            ? { classSubject: { classGroupId: query.classGroupId } }
            : undefined,
          include,
          orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        }),
      );
    }

    const scope = await this.resolveInstitution(ctx, query.institutionId);
    return this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.timetableSlot.findMany({
        where: {
          tenantId: scope.tenantId,
          classSubject: {
            institutionId: scope.institutionId,
            ...(query.classGroupId ? { classGroupId: query.classGroupId } : {}),
          },
        },
        include,
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      }),
    );
  }

  async createSlot(dto: CreateTimetableSlotDto, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    if (dto.endTime <= dto.startTime) {
      throw new BadRequestException('Timetable slot endTime must be after startTime');
    }

    let tenantId = ctx.tenantId;
    if (!tenantId && ctx.isPlatformScope) {
      const cs = await this.prisma.withPlatformContext((tx) =>
        tx.classSubject.findUnique({ where: { id: dto.classSubjectId } }),
      );
      if (!cs) throw new NotFoundException('Class subject allocation not found');
      tenantId = cs.tenantId;
    }
    if (!tenantId) throw new ForbiddenException('Active tenant context is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const cs = await tx.classSubject.findUnique({ where: { id: dto.classSubjectId } });
      if (!cs || cs.tenantId !== tenantId) {
        throw new NotFoundException('Class subject allocation not found');
      }

      // Check for timetable conflicts (same teacher OR same class/stream overlapping time on same day)
      const daySlots = await tx.timetableSlot.findMany({
        where: { tenantId, dayOfWeek: dto.dayOfWeek },
        include: { classSubject: true },
      });

      for (const slot of daySlots) {
        const overlaps = dto.startTime < slot.endTime && dto.endTime > slot.startTime;
        if (!overlaps) continue;

        if (cs.teacherId && slot.classSubject.teacherId === cs.teacherId) {
          throw new ConflictException(
            `Teacher conflict: assigned teacher already has a class from ${slot.startTime} to ${slot.endTime} on ${dto.dayOfWeek}`,
          );
        }
        if (
          slot.classSubject.classGroupId === cs.classGroupId &&
          slot.classSubject.streamId === cs.streamId
        ) {
          throw new ConflictException(
            `Class conflict: this class/stream already has a lesson from ${slot.startTime} to ${slot.endTime} on ${dto.dayOfWeek}`,
          );
        }
      }

      const created = await tx.timetableSlot.create({
        data: {
          tenantId,
          classSubjectId: cs.id,
          dayOfWeek: dto.dayOfWeek,
          startTime: dto.startTime,
          endTime: dto.endTime,
          room: dto.room?.trim() || null,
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
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: cs.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'TIMETABLE_SLOT.CREATED',
          resourceType: 'TimetableSlot',
          resourceId: created.id,
        },
        tx,
      );

      return created;
    });
  }
}
