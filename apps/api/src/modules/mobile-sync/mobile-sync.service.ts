import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import {
  AttendanceStatus,
  CorrectionStatus,
  MembershipStatus,
  MobileSyncMutationStatus,
  Prisma,
} from '@prisma/client';
import { PERMISSIONS } from '@zamedu/types';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PortalsService } from '../portals/portals.service';
import {
  MobileSyncMutationItemDto,
  PushMobileMutationsDto,
  RegisterPushTokenDto,
} from './dto/mobile-sync.dto';

// ============================================================================
// EXPLICIT OFFLINE POLICY GUARDRAILS
// Never permit unverified offline financial settlements or automatic mark publication.
// ============================================================================

const ALLOWED_OFFLINE_OPERATIONS = new Set<string>([
  'ATTENDANCE_RECORD_UPSERT',
  'NOTIFICATION_MARK_READ',
  'PARENT_MESSAGE_SEND',
  'REGISTRATION_DRAFT_UPSERT',
  'REGISTRATION_DOCUMENT_DRAFT',
]);

const EXPLICITLY_FORBIDDEN_OFFLINE_OPERATIONS = new Set<string>([
  'PAYMENT_SETTLEMENT',
  'PAYMENT_CREATE',
  'PAYMENT_ALLOCATE',
  'REFUND_APPROVE',
  'ASSESSMENT_PUBLISH',
  'PUBLISH_MARKS',
  'REPORT_CARD_PUBLISH',
  'REGISTRATION_APPROVE',
  'ADMISSION_APPROVE',
  'STUDENT_NUMBER_GENERATE',
]);

@Injectable()
export class MobileSyncService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly portals: PortalsService,
    private readonly notifications: NotificationsService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private requireTenantId(ctx: VerifiedTenantContext): string {
    if (!ctx.tenantId) {
      throw new ForbiddenException('Active tenant membership context is required for mobile sync');
    }
    return ctx.tenantId;
  }

  // ==========================================================================
  // PUSH NOTIFICATION DEVICE TOKEN REGISTRY
  // ==========================================================================

  async registerPushToken(
    dto: RegisterPushTokenDto,
    user: AuthenticatedUser,
    ctx: VerifiedTenantContext,
  ) {
    const tenantId = this.requireTenantId(ctx);
    const institutionId = dto.institutionId ?? ctx.institutionId ?? null;

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const saved = await tx.mobileDeviceToken.upsert({
        where: {
          tenantId_userId_deviceId: {
            tenantId,
            userId: user.id,
            deviceId: dto.deviceId.trim(),
          },
        },
        create: {
          tenantId,
          institutionId,
          userId: user.id,
          deviceId: dto.deviceId.trim(),
          platform: dto.platform,
          expoPushToken: dto.expoPushToken.trim(),
          appVersion: dto.appVersion?.trim() || null,
          isActive: true,
          lastSeenAt: new Date(),
        },
        update: {
          institutionId,
          platform: dto.platform,
          expoPushToken: dto.expoPushToken.trim(),
          appVersion: dto.appVersion?.trim() || null,
          isActive: true,
          lastSeenAt: new Date(),
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId,
          actorUserId: user.id,
          actorEmail: user.email,
          action: 'MOBILE.PUSH_TOKEN_REGISTERED',
          resourceType: 'MobileDeviceToken',
          resourceId: saved.id,
          metadata: { deviceId: saved.deviceId, platform: saved.platform },
        },
        tx,
      );

      return saved;
    });
  }

  async listPushTokens(user: AuthenticatedUser, ctx: VerifiedTenantContext) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenantContext(tenantId, (tx) =>
      tx.mobileDeviceToken.findMany({
        where: { tenantId, userId: user.id, isActive: true },
        orderBy: { lastSeenAt: 'desc' },
      }),
    );
  }

  async unregisterPushToken(
    deviceId: string,
    user: AuthenticatedUser,
    ctx: VerifiedTenantContext,
  ) {
    const tenantId = this.requireTenantId(ctx);
    const res = await this.prisma.withTenantContext(tenantId, (tx) =>
      tx.mobileDeviceToken.updateMany({
        where: { tenantId, userId: user.id, deviceId },
        data: { isActive: false },
      }),
    );
    return { deactivated: res.count > 0 };
  }

  // ==========================================================================
  // ROLE-AWARE OFFLINE READ SNAPSHOT BOOTSTRAP
  // ==========================================================================

  async getBootstrap(
    user: AuthenticatedUser,
    ctx: VerifiedTenantContext,
    deviceId?: string,
    appVersion?: string,
  ) {
    const tenantId = this.requireTenantId(ctx);
    const syncedAt = new Date();

    const roles = await this.prisma.withTenantContext(tenantId, async (tx) => {
      const memberships = await tx.membership.findMany({
        where: { tenantId, userId: user.id, status: MembershipStatus.ACTIVE },
        include: { membershipRoles: { include: { role: true } } },
      });
      return Array.from(
        new Set(memberships.flatMap((m) => m.membershipRoles.map((mr) => mr.role.code))),
      );
    });

    const isParent = roles.includes('PARENT') || roles.includes('GUARDIAN');
    const isTeacher =
      roles.includes('TEACHER') || roles.includes('LECTURER') || roles.includes('DEPARTMENT_HEAD');
    const isStudent = roles.includes('STUDENT');

    const persona: 'PARENT' | 'TEACHER' | 'STUDENT' | 'STAFF' = isParent
      ? 'PARENT'
      : isTeacher
        ? 'TEACHER'
        : isStudent
          ? 'STUDENT'
          : 'STAFF';

    const [inbox, announcements] = await Promise.all([
      this.notifications.getInbox(user, ctx),
      this.notifications.listAnnouncements(ctx),
    ]);

    let parentPayload:
      | {
          linkedStudents: Awaited<ReturnType<PortalsService['getParentLinkedStudents']>>;
          overviews: Record<string, Awaited<ReturnType<PortalsService['getParentStudentOverview']>>>;
        }
      | undefined;

    if (isParent) {
      const linkedStudents = await this.portals.getParentLinkedStudents(user, ctx);
      const overviews: Record<
        string,
        Awaited<ReturnType<PortalsService['getParentStudentOverview']>>
      > = {};
      for (const child of linkedStudents) {
        overviews[child.studentId] = await this.portals.getParentStudentOverview(
          child.studentId,
          user,
          ctx,
        );
      }
      parentPayload = { linkedStudents, overviews };
    }

    let teacherPayload:
      | (Awaited<ReturnType<PortalsService['getTeacherOverview']>> & {
          sessionRecords: Record<
            string,
            {
              id: string;
              sessionId: string;
              studentId: string;
              status: AttendanceStatus;
              remarks: string | null;
              correctionStatus: CorrectionStatus;
              updatedAt: string;
            }[]
          >;
        })
      | undefined;

    if (isTeacher || persona === 'STAFF') {
      const teacherOverview = await this.portals.getTeacherOverview(user, ctx);
      const sessionIds = teacherOverview.recentSessions.map((s) => s.id);
      const sessionRecords: Record<
        string,
        {
          id: string;
          sessionId: string;
          studentId: string;
          status: AttendanceStatus;
          remarks: string | null;
          correctionStatus: CorrectionStatus;
          updatedAt: string;
        }[]
      > = {};

      if (sessionIds.length > 0) {
        const rows = await this.prisma.withTenantContext(tenantId, (tx) =>
          tx.attendanceRecord.findMany({
            where: { tenantId, sessionId: { in: sessionIds } },
            orderBy: { updatedAt: 'desc' },
          }),
        );
        for (const r of rows) {
          if (!sessionRecords[r.sessionId]) sessionRecords[r.sessionId] = [];
          sessionRecords[r.sessionId].push({
            id: r.id,
            sessionId: r.sessionId,
            studentId: r.studentId,
            status: r.status,
            remarks: r.remarks,
            correctionStatus: r.correctionStatus,
            updatedAt: r.updatedAt.toISOString(),
          });
        }
      }

      teacherPayload = { ...teacherOverview, sessionRecords };
    }

    let studentPayload: Awaited<ReturnType<PortalsService['getStudentOverview']>> | undefined;
    if (isStudent) {
      try {
        studentPayload = await this.portals.getStudentOverview(user, ctx);
      } catch {
        studentPayload = undefined;
      }
    }

    if (deviceId && deviceId.trim().length > 0) {
      await this.prisma.withTenantContext(tenantId, (tx) =>
        tx.mobileSyncCheckpoint.upsert({
          where: {
            tenantId_userId_deviceId: {
              tenantId,
              userId: user.id,
              deviceId: deviceId.trim(),
            },
          },
          create: {
            tenantId,
            userId: user.id,
            deviceId: deviceId.trim(),
            lastPulledAt: syncedAt,
            appVersion: appVersion?.trim() || null,
          },
          update: {
            lastPulledAt: syncedAt,
            appVersion: appVersion?.trim() || null,
          },
        }),
      );
    }

    return {
      syncedAt: syncedAt.toISOString(),
      tenantId,
      institutionId: ctx.institutionId,
      persona,
      roles,
      inbox,
      announcements,
      ...(parentPayload ? { parent: parentPayload } : {}),
      ...(teacherPayload ? { teacher: teacherPayload } : {}),
      ...(studentPayload ? { student: studentPayload } : {}),
    };
  }

  // ==========================================================================
  // IDEMPOTENT QUEUED SYNCHRONISATION WITH CONFLICT DETECTION & POLICY GUARDS
  // ==========================================================================

  async pushMutations(
    dto: PushMobileMutationsDto,
    user: AuthenticatedUser,
    ctx: VerifiedTenantContext,
  ) {
    const tenantId = this.requireTenantId(ctx);
    const syncedAt = new Date();
    const results: {
      clientMutationId: string;
      operationType: string;
      status: MobileSyncMutationStatus;
      serverEntityId: string | null;
      serverUpdatedAt?: string | null;
      conflictSnapshot?: Record<string, unknown> | null;
      errorMessage?: string | null;
    }[] = [];

    for (const item of dto.mutations) {
      // 1. Idempotency check (tenant-scoped unique clientMutationId)
      const existing = await this.prisma.withTenantContext(tenantId, (tx) =>
        tx.mobileSyncMutation.findUnique({
          where: {
            tenantId_clientMutationId: {
              tenantId,
              clientMutationId: item.clientMutationId,
            },
          },
        }),
      );

      if (existing) {
        results.push({
          clientMutationId: item.clientMutationId,
          operationType: item.operationType,
          status: MobileSyncMutationStatus.DUPLICATE_IGNORED,
          serverEntityId: existing.serverEntityId,
          conflictSnapshot: (existing.conflictSnapshot as Record<string, unknown> | null) ?? null,
          errorMessage: existing.errorMessage,
        });
        continue;
      }

      // 2. Security Policy Guardrail — NEVER permit unverified offline settlements or mark publication
      const opUpper = item.operationType.trim().toUpperCase();
      if (
        EXPLICITLY_FORBIDDEN_OFFLINE_OPERATIONS.has(opUpper) ||
        !ALLOWED_OFFLINE_OPERATIONS.has(opUpper)
      ) {
        const policyMsg = EXPLICITLY_FORBIDDEN_OFFLINE_OPERATIONS.has(opUpper)
          ? `Offline operation "${opUpper}" is strictly prohibited by ZAMEDU security policy. Financial settlements and mark publications require live server verification.`
          : `Unsupported offline operation "${opUpper}".`;

        await this.prisma.withTenantContext(tenantId, async (tx) => {
          await tx.mobileSyncMutation.create({
            data: {
              tenantId,
              institutionId: ctx.institutionId,
              userId: user.id,
              deviceId: dto.deviceId,
              clientMutationId: item.clientMutationId,
              entityType: item.entityType,
              operationType: opUpper,
              payload: item.payload as Prisma.InputJsonValue,
              status: MobileSyncMutationStatus.REJECTED_POLICY,
              errorMessage: policyMsg,
            },
          });

          await this.auditLogs.record(
            {
              tenantId,
              institutionId: ctx.institutionId,
              actorUserId: user.id,
              actorEmail: user.email,
              action: 'SECURITY.MOBILE_OFFLINE_POLICY_VIOLATION',
              resourceType: 'MobileSyncMutation',
              metadata: {
                deviceId: dto.deviceId,
                clientMutationId: item.clientMutationId,
                operationType: opUpper,
              },
            },
            tx,
          );
        });

        results.push({
          clientMutationId: item.clientMutationId,
          operationType: opUpper,
          status: MobileSyncMutationStatus.REJECTED_POLICY,
          serverEntityId: null,
          errorMessage: policyMsg,
        });
        continue;
      }

      // 3. Process allowed offline operations with permission verification & conflict detection
      if (opUpper === 'ATTENDANCE_RECORD_UPSERT') {
        const res = await this.applyOfflineAttendanceUpsert(
          tenantId,
          dto.deviceId,
          item,
          user,
          ctx,
        );
        results.push(res);
      } else if (opUpper === 'NOTIFICATION_MARK_READ') {
        const res = await this.applyOfflineNotificationRead(
          tenantId,
          dto.deviceId,
          item,
          user,
          ctx,
        );
        results.push(res);
      } else if (opUpper === 'PARENT_MESSAGE_SEND') {
        const res = await this.applyOfflineParentMessage(
          tenantId,
          dto.deviceId,
          item,
          user,
          ctx,
        );
        results.push(res);
      } else if (
        opUpper === 'REGISTRATION_DRAFT_UPSERT' ||
        opUpper === 'REGISTRATION_DOCUMENT_DRAFT'
      ) {
        const res = await this.applyOfflineRegistrationDraft(
          tenantId,
          dto.deviceId,
          item,
          user,
          ctx,
        );
        results.push(res);
      }
    }

    await this.prisma.withTenantContext(tenantId, (tx) =>
      tx.mobileSyncCheckpoint.upsert({
        where: {
          tenantId_userId_deviceId: {
            tenantId,
            userId: user.id,
            deviceId: dto.deviceId.trim(),
          },
        },
        create: {
          tenantId,
          userId: user.id,
          deviceId: dto.deviceId.trim(),
          lastPulledAt: syncedAt,
          lastPushedAt: syncedAt,
          appVersion: dto.appVersion?.trim() || null,
        },
        update: {
          lastPushedAt: syncedAt,
          appVersion: dto.appVersion?.trim() || null,
        },
      }),
    );

    return {
      syncedAt: syncedAt.toISOString(),
      deviceId: dto.deviceId,
      appliedCount: results.filter((r) => r.status === MobileSyncMutationStatus.APPLIED).length,
      duplicateCount: results.filter(
        (r) => r.status === MobileSyncMutationStatus.DUPLICATE_IGNORED,
      ).length,
      conflictCount: results.filter((r) => r.status === MobileSyncMutationStatus.CONFLICT).length,
      rejectedCount: results.filter(
        (r) =>
          r.status === MobileSyncMutationStatus.REJECTED_POLICY ||
          r.status === MobileSyncMutationStatus.FAILED,
      ).length,
      results,
    };
  }

  private async applyOfflineAttendanceUpsert(
    tenantId: string,
    deviceId: string,
    item: MobileSyncMutationItemDto,
    user: AuthenticatedUser,
    ctx: VerifiedTenantContext,
  ) {
    const canWriteAttendance =
      ctx.isPlatformScope || ctx.permissions.has(PERMISSIONS.ATTENDANCE_MANAGE);

    if (!canWriteAttendance) {
      const msg = 'Missing attendance.manage permission to sync offline attendance records.';
      await this.recordSyncOutcome(tenantId, ctx.institutionId, user.id, deviceId, item, {
        status: MobileSyncMutationStatus.REJECTED_POLICY,
        errorMessage: msg,
      });
      return {
        clientMutationId: item.clientMutationId,
        operationType: item.operationType,
        status: MobileSyncMutationStatus.REJECTED_POLICY,
        serverEntityId: null,
        errorMessage: msg,
      };
    }

    const sessionId = String(item.payload.sessionId ?? '');
    const studentId = String(item.payload.studentId ?? '');
    const statusRaw = String(item.payload.status ?? '').toUpperCase();
    const remarks =
      typeof item.payload.remarks === 'string' ? item.payload.remarks.trim().slice(0, 250) : null;

    const validStatuses = new Set<string>(Object.values(AttendanceStatus));
    if (!sessionId || !studentId || !validStatuses.has(statusRaw)) {
      const msg = 'Invalid attendance payload: sessionId, studentId, and valid status are required.';
      await this.recordSyncOutcome(tenantId, ctx.institutionId, user.id, deviceId, item, {
        status: MobileSyncMutationStatus.FAILED,
        errorMessage: msg,
      });
      return {
        clientMutationId: item.clientMutationId,
        operationType: item.operationType,
        status: MobileSyncMutationStatus.FAILED,
        serverEntityId: null,
        errorMessage: msg,
      };
    }

    const nextStatus = statusRaw as AttendanceStatus;

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const session = await tx.attendanceSession.findUnique({ where: { id: sessionId } });
      if (!session || session.tenantId !== tenantId) {
        const msg = 'Attendance session not found in this tenant.';
        await tx.mobileSyncMutation.create({
          data: {
            tenantId,
            institutionId: ctx.institutionId,
            userId: user.id,
            deviceId,
            clientMutationId: item.clientMutationId,
            entityType: item.entityType,
            operationType: item.operationType,
            payload: item.payload as Prisma.InputJsonValue,
            status: MobileSyncMutationStatus.FAILED,
            errorMessage: msg,
          },
        });
        return {
          clientMutationId: item.clientMutationId,
          operationType: item.operationType,
          status: MobileSyncMutationStatus.FAILED,
          serverEntityId: null,
          errorMessage: msg,
        };
      }

      const existingRecord = await tx.attendanceRecord.findUnique({
        where: {
          tenantId_sessionId_studentId: { tenantId, sessionId, studentId },
        },
      });

      // Conflict Detection:
      // 1) An existing record already underwent a supervisor correction workflow.
      // 2) Client's baseUpdatedAt is older than the authoritative server updatedAt (optimistic concurrency).
      // 3) Client had no baseUpdatedAt (assumed new record), yet a server record already exists with a different status.
      let conflictReason: string | null = null;
      if (existingRecord) {
        if (existingRecord.correctionStatus !== CorrectionStatus.NONE) {
          conflictReason = `Attendance record is locked under correction workflow (${existingRecord.correctionStatus}).`;
        } else if (item.baseUpdatedAt) {
          const baseMs = new Date(item.baseUpdatedAt).getTime();
          const serverMs = existingRecord.updatedAt.getTime();
          if (!Number.isNaN(baseMs) && serverMs > baseMs + 1000) {
            conflictReason =
              'Server attendance record was modified more recently than the offline client snapshot.';
          }
        } else if (existingRecord.status !== nextStatus) {
          conflictReason =
            'A conflicting server attendance record already exists for this student in this session.';
        }
      }

      if (existingRecord && conflictReason) {
        const conflictSnapshot = {
          recordId: existingRecord.id,
          sessionId: existingRecord.sessionId,
          studentId: existingRecord.studentId,
          serverStatus: existingRecord.status,
          serverRemarks: existingRecord.remarks,
          serverCorrectionStatus: existingRecord.correctionStatus,
          serverUpdatedAt: existingRecord.updatedAt.toISOString(),
          clientStatus: nextStatus,
          clientRemarks: remarks,
          reason: conflictReason,
        };

        await tx.mobileSyncMutation.create({
          data: {
            tenantId,
            institutionId: session.institutionId,
            userId: user.id,
            deviceId,
            clientMutationId: item.clientMutationId,
            entityType: item.entityType,
            operationType: item.operationType,
            payload: item.payload as Prisma.InputJsonValue,
            baseUpdatedAt: item.baseUpdatedAt ? new Date(item.baseUpdatedAt) : null,
            status: MobileSyncMutationStatus.CONFLICT,
            serverEntityId: existingRecord.id,
            conflictSnapshot: conflictSnapshot as Prisma.InputJsonValue,
            errorMessage: conflictReason,
          },
        });

        return {
          clientMutationId: item.clientMutationId,
          operationType: item.operationType,
          status: MobileSyncMutationStatus.CONFLICT,
          serverEntityId: existingRecord.id,
          serverUpdatedAt: existingRecord.updatedAt.toISOString(),
          conflictSnapshot,
          errorMessage: conflictReason,
        };
      }

      const savedRecord = await tx.attendanceRecord.upsert({
        where: {
          tenantId_sessionId_studentId: { tenantId, sessionId, studentId },
        },
        create: {
          tenantId,
          sessionId,
          studentId,
          status: nextStatus,
          remarks,
        },
        update: {
          status: nextStatus,
          remarks,
        },
      });

      await tx.mobileSyncMutation.create({
        data: {
          tenantId,
          institutionId: session.institutionId,
          userId: user.id,
          deviceId,
          clientMutationId: item.clientMutationId,
          entityType: item.entityType,
          operationType: item.operationType,
          payload: item.payload as Prisma.InputJsonValue,
          baseUpdatedAt: item.baseUpdatedAt ? new Date(item.baseUpdatedAt) : null,
          status: MobileSyncMutationStatus.APPLIED,
          serverEntityId: savedRecord.id,
        },
      });

      await this.auditLogs.record(
        {
          tenantId,
          institutionId: session.institutionId,
          actorUserId: user.id,
          actorEmail: user.email,
          action: 'MOBILE.ATTENDANCE_SYNCED',
          resourceType: 'AttendanceRecord',
          resourceId: savedRecord.id,
          metadata: { deviceId, clientMutationId: item.clientMutationId, status: nextStatus },
        },
        tx,
      );

      return {
        clientMutationId: item.clientMutationId,
        operationType: item.operationType,
        status: MobileSyncMutationStatus.APPLIED,
        serverEntityId: savedRecord.id,
        serverUpdatedAt: savedRecord.updatedAt.toISOString(),
        conflictSnapshot: null,
        errorMessage: null,
      };
    });
  }

  private async applyOfflineNotificationRead(
    tenantId: string,
    deviceId: string,
    item: MobileSyncMutationItemDto,
    user: AuthenticatedUser,
    ctx: VerifiedTenantContext,
  ) {
    const notificationId = String(item.payload.notificationId ?? '');
    if (!notificationId) {
      throw new BadRequestException('notificationId is required');
    }

    try {
      const updated = await this.notifications.markRead(notificationId, user, ctx);
      await this.recordSyncOutcome(tenantId, ctx.institutionId, user.id, deviceId, item, {
        status: MobileSyncMutationStatus.APPLIED,
        serverEntityId: updated.id,
      });
      return {
        clientMutationId: item.clientMutationId,
        operationType: item.operationType,
        status: MobileSyncMutationStatus.APPLIED,
        serverEntityId: updated.id,
        errorMessage: null,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to mark notification read';
      await this.recordSyncOutcome(tenantId, ctx.institutionId, user.id, deviceId, item, {
        status: MobileSyncMutationStatus.FAILED,
        errorMessage: msg,
      });
      return {
        clientMutationId: item.clientMutationId,
        operationType: item.operationType,
        status: MobileSyncMutationStatus.FAILED,
        serverEntityId: null,
        errorMessage: msg,
      };
    }
  }

  private async applyOfflineParentMessage(
    tenantId: string,
    deviceId: string,
    item: MobileSyncMutationItemDto,
    user: AuthenticatedUser,
    ctx: VerifiedTenantContext,
  ) {
    try {
      const msg = await this.portals.sendParentMessage(
        {
          studentId: typeof item.payload.studentId === 'string' ? item.payload.studentId : undefined,
          subject: String(item.payload.subject ?? ''),
          body: String(item.payload.body ?? ''),
        },
        user,
        ctx,
      );
      await this.recordSyncOutcome(tenantId, ctx.institutionId, user.id, deviceId, item, {
        status: MobileSyncMutationStatus.APPLIED,
        serverEntityId: msg.id,
      });
      return {
        clientMutationId: item.clientMutationId,
        operationType: item.operationType,
        status: MobileSyncMutationStatus.APPLIED,
        serverEntityId: msg.id,
        errorMessage: null,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Unable to deliver parent message';
      await this.recordSyncOutcome(tenantId, ctx.institutionId, user.id, deviceId, item, {
        status: MobileSyncMutationStatus.FAILED,
        errorMessage: errMsg,
      });
      return {
        clientMutationId: item.clientMutationId,
        operationType: item.operationType,
        status: MobileSyncMutationStatus.FAILED,
        serverEntityId: null,
        errorMessage: errMsg,
      };
    }
  }

  private async applyOfflineRegistrationDraft(
    tenantId: string,
    deviceId: string,
    item: MobileSyncMutationItemDto,
    user: AuthenticatedUser,
    ctx: VerifiedTenantContext,
  ) {
    const registrationId = String(item.payload.registrationId ?? '');
    if (!registrationId) {
      const msg = 'registrationId is required for offline registration draft sync.';
      await this.recordSyncOutcome(tenantId, ctx.institutionId, user.id, deviceId, item, {
        status: MobileSyncMutationStatus.FAILED,
        errorMessage: msg,
      });
      return {
        clientMutationId: item.clientMutationId,
        operationType: item.operationType,
        status: MobileSyncMutationStatus.FAILED,
        serverEntityId: null,
        errorMessage: msg,
      };
    }

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const existing = await tx.studentRegistration.findUnique({ where: { id: registrationId } });
      if (!existing || existing.tenantId !== tenantId) {
        const msg = 'Registration record not found in active tenant.';
        await tx.mobileSyncMutation.create({
          data: {
            tenantId,
            institutionId: ctx.institutionId,
            userId: user.id,
            deviceId,
            clientMutationId: item.clientMutationId,
            entityType: item.entityType,
            operationType: item.operationType,
            payload: item.payload as Prisma.InputJsonValue,
            status: MobileSyncMutationStatus.FAILED,
            errorMessage: msg,
          },
        });
        return {
          clientMutationId: item.clientMutationId,
          operationType: item.operationType,
          status: MobileSyncMutationStatus.FAILED,
          serverEntityId: null,
          errorMessage: msg,
        };
      }

      if (existing.status === 'REGISTERED' || existing.status === 'CANCELLED') {
        const msg = `Cannot overwrite finalized registration (${existing.status}) from offline draft.`;
        await tx.mobileSyncMutation.create({
          data: {
            tenantId,
            institutionId: existing.institutionId,
            userId: user.id,
            deviceId,
            clientMutationId: item.clientMutationId,
            entityType: item.entityType,
            operationType: item.operationType,
            payload: item.payload as Prisma.InputJsonValue,
            status: MobileSyncMutationStatus.CONFLICT,
            serverEntityId: existing.id,
            errorMessage: msg,
          },
        });
        return {
          clientMutationId: item.clientMutationId,
          operationType: item.operationType,
          status: MobileSyncMutationStatus.CONFLICT,
          serverEntityId: existing.id,
          errorMessage: msg,
        };
      }

      const prevResponses = (existing.formResponses as Record<string, unknown> | null) ?? {};
      const draftResponses =
        (item.payload.formResponses as Record<string, unknown> | undefined) ?? {};
      const updated = await tx.studentRegistration.update({
        where: { id: existing.id },
        data: {
          formResponses: { ...prevResponses, ...draftResponses } as Prisma.InputJsonValue,
        },
      });

      await tx.mobileSyncMutation.create({
        data: {
          tenantId,
          institutionId: existing.institutionId,
          userId: user.id,
          deviceId,
          clientMutationId: item.clientMutationId,
          entityType: item.entityType,
          operationType: item.operationType,
          payload: item.payload as Prisma.InputJsonValue,
          status: MobileSyncMutationStatus.APPLIED,
          serverEntityId: updated.id,
        },
      });

      return {
        clientMutationId: item.clientMutationId,
        operationType: item.operationType,
        status: MobileSyncMutationStatus.APPLIED,
        serverEntityId: updated.id,
        serverUpdatedAt: updated.updatedAt.toISOString(),
        errorMessage: null,
      };
    });
  }

  private async recordSyncOutcome(
    tenantId: string,
    institutionId: string | null,
    userId: string,
    deviceId: string,
    item: MobileSyncMutationItemDto,
    outcome: {
      status: MobileSyncMutationStatus;
      serverEntityId?: string | null;
      errorMessage?: string | null;
    },
  ) {
    await this.prisma.withTenantContext(tenantId, (tx) =>
      tx.mobileSyncMutation.create({
        data: {
          tenantId,
          institutionId,
          userId,
          deviceId,
          clientMutationId: item.clientMutationId,
          entityType: item.entityType,
          operationType: item.operationType,
          payload: item.payload as Prisma.InputJsonValue,
          baseUpdatedAt: item.baseUpdatedAt ? new Date(item.baseUpdatedAt) : null,
          status: outcome.status,
          serverEntityId: outcome.serverEntityId ?? null,
          errorMessage: outcome.errorMessage ?? null,
        },
      }),
    );
  }
}
