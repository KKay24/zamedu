import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { RequirePermissions, SkipTenantRequired } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { CreateAnnouncementDto, DispatchNotificationDto } from './dto/notifications.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications & Announcements')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('inbox')
  @SkipTenantRequired()
  getInbox(@CurrentUser() user: AuthenticatedUser, @TenantCtx() ctx: VerifiedTenantContext) {
    return this.notificationsService.getInbox(user, ctx);
  }

  @Patch(':id/read')
  @SkipTenantRequired()
  markRead(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.notificationsService.markRead(id, user, ctx);
  }

  @Post('read-all')
  @SkipTenantRequired()
  markAllRead(@CurrentUser() user: AuthenticatedUser, @TenantCtx() ctx: VerifiedTenantContext) {
    return this.notificationsService.markAllRead(user, ctx);
  }

  @Post('dispatch')
  @RequirePermissions(PERMISSIONS.NOTIFICATIONS_MANAGE)
  dispatch(
    @Body() dto: DispatchNotificationDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.notificationsService.dispatch(dto, ctx, actor);
  }

  @Get('announcements')
  listAnnouncements(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.notificationsService.listAnnouncements(ctx, institutionId);
  }

  @Post('announcements')
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENTS_MANAGE)
  createAnnouncement(
    @Body() dto: CreateAnnouncementDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.notificationsService.createAnnouncement(dto, ctx, actor);
  }
}
