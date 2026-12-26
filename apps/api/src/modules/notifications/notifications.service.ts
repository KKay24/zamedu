import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AnnouncementAudience,
  MembershipStatus,
  NotificationChannel,
  NotificationStatus,
  Prisma,
} from '@prisma/client';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CreateAnnouncementDto, DispatchNotificationDto } from './dto/notifications.dto';
import { NotificationAdapterRegistry } from './notification-adapters';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly adapters: NotificationAdapterRegistry,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async getInbox(user: AuthenticatedUser, ctx: VerifiedTenantContext) {
    if (ctx.isPlatformScope && !ctx.tenantId) {
      const notifications = await this.prisma.withPlatformContext((tx) =>
        tx.notification.findMany({
          where: { recipientUserId: user.id, channel: NotificationChannel.IN_APP },
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
      );
      const unreadCount = notifications.filter((n) => !n.readAt).length;
      return { unreadCount, notifications };
    }

    if (!ctx.tenantId) {
      return { unreadCount: 0, notifications: [] };
    }

    const notifications = await this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.notification.findMany({
        where: {
          tenantId: ctx.tenantId!,
          recipientUserId: user.id,
          channel: NotificationChannel.IN_APP,
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    );
    const unreadCount = notifications.filter((n) => !n.readAt).length;
    return { unreadCount, notifications };
  }

  async markRead(id: string, user: AuthenticatedUser, ctx: VerifiedTenantContext) {
    const runner =
      ctx.isPlatformScope && !ctx.tenantId
        ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withPlatformContext<T>(fn)
        : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withTenantContext<T>(ctx.tenantId!, fn);

    return runner(async (tx) => {
      const notif = await tx.notification.findUnique({ where: { id } });
      if (!notif || notif.recipientUserId !== user.id) {
        throw new NotFoundException('Notification not found');
      }
      return tx.notification.update({
        where: { id },
        data: { readAt: notif.readAt ?? new Date(), status: NotificationStatus.READ },
      });
    });
  }

  async markAllRead(user: AuthenticatedUser, ctx: VerifiedTenantContext) {
    const runner =
      ctx.isPlatformScope && !ctx.tenantId
        ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withPlatformContext<T>(fn)
        : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
            this.prisma.withTenantContext<T>(ctx.tenantId!, fn);

    const res = await runner((tx) =>
      tx.notification.updateMany({
        where: {
          recipientUserId: user.id,
          channel: NotificationChannel.IN_APP,
          readAt: null,
        },
        data: { readAt: new Date(), status: NotificationStatus.READ },
      }),
    );
    return { updatedCount: res.count };
  }

  async dispatch(
    dto: DispatchNotificationDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    let institutionId = dto.institutionId ?? ctx.institutionId ?? null;

    if (!tenantId && ctx.isPlatformScope && institutionId) {
      const inst = await this.prisma.withPlatformContext((tx) =>
        tx.institution.findUnique({ where: { id: institutionId! } }),
      );
      if (!inst) throw new NotFoundException('Institution not found');
      tenantId = inst.tenantId;
    }
    if (!tenantId) throw new BadRequestException('Tenant context or institutionId is required');

    const recipient = await this.prisma.withPlatformContext((tx) =>
      tx.user.findUnique({ where: { id: dto.recipientUserId } }),
    );
    if (!recipient) throw new NotFoundException('Recipient user not found');

    const activePushTokens = dto.channels.includes(NotificationChannel.PUSH)
      ? await this.prisma.withTenantContext(tenantId, (tx) =>
          tx.mobileDeviceToken.findMany({
            where: { tenantId: tenantId!, userId: recipient.id, isActive: true },
            select: { expoPushToken: true, platform: true },
          }),
        )
      : [];

    const created = [];
    for (const channel of dto.channels) {
      const adapter = this.adapters.getAdapter(channel);
      const delivery = await adapter.send({
        recipientUserId: recipient.id,
        recipientEmail: recipient.email,
        recipientPhone: recipient.phone,
        title: dto.title.trim(),
        body: dto.body.trim(),
        category: dto.category ?? 'GENERAL',
      });

      const saved = await this.prisma.withTenantContext(tenantId, (tx) =>
        tx.notification.create({
          data: {
            tenantId: tenantId!,
            institutionId,
            recipientUserId: recipient.id,
            channel,
            status: delivery.status,
            title: dto.title.trim(),
            body: dto.body.trim(),
            category: dto.category?.trim() || 'GENERAL',
            linkUrl: dto.linkUrl?.trim() || null,
            providerName: delivery.providerName,
            providerMessageId: delivery.providerMessageId,
            metadata:
              channel === NotificationChannel.PUSH
                ? ({
                    registeredDeviceCount: activePushTokens.length,
                    platforms: activePushTokens.map((t) => t.platform),
                  } as Prisma.InputJsonValue)
                : undefined,
          },
        }),
      );
      created.push(saved);
    }

    await this.auditLogs.record({
      tenantId,
      institutionId,
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: 'NOTIFICATION.DISPATCHED',
      resourceType: 'Notification',
      metadata: {
        recipientUserId: recipient.id,
        channels: dto.channels,
        count: created.length,
      },
    });

    return created;
  }

  async listAnnouncements(ctx: VerifiedTenantContext, institutionId?: string) {
    if (ctx.isPlatformScope && !ctx.tenantId) {
      const rows = await this.prisma.withPlatformContext((tx) =>
        tx.announcement.findMany({
          where: institutionId ? { institutionId } : undefined,
          include: { author: { select: { firstName: true, lastName: true } } },
          orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
          take: 50,
        }),
      );
      return rows.map((r) => ({
        ...r,
        authorName: r.author ? `${r.author.firstName} ${r.author.lastName}` : 'Administration',
      }));
    }

    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    const instId = institutionId ?? ctx.institutionId ?? undefined;
    const rows = await this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.announcement.findMany({
        where: { tenantId: ctx.tenantId!, ...(instId ? { institutionId: instId } : {}) },
        include: { author: { select: { firstName: true, lastName: true } } },
        orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
        take: 50,
      }),
    );
    return rows.map((r) => ({
      ...r,
      authorName: r.author ? `${r.author.firstName} ${r.author.lastName}` : 'Administration',
    }));
  }

  async createAnnouncement(
    dto: CreateAnnouncementDto,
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
    if (!tenantId) throw new BadRequestException('Tenant context or institutionId is required');

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      if (!institutionId) {
        const list = await tx.institution.findMany({ where: { tenantId: tenantId! }, take: 2 });
        if (list.length !== 1) throw new BadRequestException('institutionId is required');
        institutionId = list[0].id;
      }

      const announcement = await tx.announcement.create({
        data: {
          tenantId: tenantId!,
          institutionId,
          audience: dto.audience,
          title: dto.title.trim(),
          body: dto.body.trim(),
          publishedByUserId: actor.id,
          isPinned: Boolean(dto.isPinned),
        },
        include: { author: { select: { firstName: true, lastName: true } } },
      });

      // Optionally fan out IN_APP notifications to matching active members in this tenant/institution
      if (dto.notifyAudience !== false) {
        const audienceRoleCodes: Record<AnnouncementAudience, string[] | null> = {
          ALL: null,
          PARENTS: ['PARENT', 'GUARDIAN'],
          TEACHERS: ['TEACHER', 'LECTURER', 'DEPARTMENT_HEAD'],
          STUDENTS: ['STUDENT'],
          STAFF: ['SCHOOL_ADMIN', 'HEADTEACHER', 'DEPUTY_HEADTEACHER', 'REGISTRAR', 'BURSAR', 'ACCOUNTANT'],
        };
        const targetRoles = audienceRoleCodes[dto.audience];

        const memberships = await tx.membership.findMany({
          where: {
            tenantId: tenantId!,
            status: MembershipStatus.ACTIVE,
            OR: [{ institutionId: null }, { institutionId }],
            ...(targetRoles
              ? { membershipRoles: { some: { role: { code: { in: targetRoles } } } } }
              : {}),
          },
          select: { userId: true },
        });

        const recipientIds = Array.from(new Set(memberships.map((m) => m.userId)));
        if (recipientIds.length > 0) {
          await tx.notification.createMany({
            data: recipientIds.map((uid) => ({
              tenantId: tenantId!,
              institutionId: institutionId!,
              recipientUserId: uid,
              channel: NotificationChannel.IN_APP,
              status: NotificationStatus.SENT,
              title: dto.title.trim(),
              body: dto.body.trim(),
              category: 'ANNOUNCEMENT',
              providerName: 'ZAMEDU In-App Inbox',
            })),
          });
        }
      }

      await this.auditLogs.record(
        {
          tenantId: tenantId!,
          institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'ANNOUNCEMENT.PUBLISHED',
          resourceType: 'Announcement',
          resourceId: announcement.id,
          metadata: { audience: dto.audience, title: announcement.title },
        },
        tx,
      );

      return {
        ...announcement,
        authorName: announcement.author
          ? `${announcement.author.firstName} ${announcement.author.lastName}`
          : 'Administration',
      };
    });
  }
}
