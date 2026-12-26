import { Module } from '@nestjs/common';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';
import { PaymentAdapterRegistry } from './payment-adapters';

@Module({
  controllers: [FinanceController],
  providers: [PaymentAdapterRegistry, FinanceService],
  exports: [FinanceService],
})
export class FinanceModule {}
