import { Module } from '@nestjs/common';
import { FinanceModule } from '../finance/finance.module';
import { ReportCardsModule } from '../report-cards/report-cards.module';
import { PortalsController } from './portals.controller';
import { PortalsService } from './portals.service';

@Module({
  imports: [ReportCardsModule, FinanceModule],
  controllers: [PortalsController],
  providers: [PortalsService],
  exports: [PortalsService],
})
export class PortalsModule {}
