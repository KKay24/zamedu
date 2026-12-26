import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PortalsModule } from '../portals/portals.module';
import { MobileSyncController } from './mobile-sync.controller';
import { MobileSyncService } from './mobile-sync.service';

@Module({
  imports: [PortalsModule, NotificationsModule],
  controllers: [MobileSyncController],
  providers: [MobileSyncService],
  exports: [MobileSyncService],
})
export class MobileSyncModule {}
