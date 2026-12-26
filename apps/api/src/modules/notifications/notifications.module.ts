import { Module } from '@nestjs/common';
import { NotificationAdapterRegistry } from './notification-adapters';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationAdapterRegistry, NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
