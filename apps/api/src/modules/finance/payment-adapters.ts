import { Injectable } from '@nestjs/common';
import { PaymentMethod, SettlementStatus } from '@prisma/client';

export interface InitiatePaymentResult {
  providerName: string;
  initialSettlementStatus: SettlementStatus;
  normalizedReference: string | null;
}

export interface VerifySettlementInput {
  providerReference: string | null;
  externalTransactionId?: string;
  settled: boolean;
}

export interface VerifySettlementResult {
  verified: boolean;
  settlementStatus: SettlementStatus;
  externalTransactionId: string | null;
}

export interface PaymentProviderAdapter {
  readonly method: PaymentMethod;
  readonly providerName: string;
  readonly requiresServerVerification: boolean;
  initiate(providerReference?: string): InitiatePaymentResult;
  verifySettlement(input: VerifySettlementInput): VerifySettlementResult;
}

class MtnMoMoAdapter implements PaymentProviderAdapter {
  readonly method = PaymentMethod.MTN_MOMO;
  readonly providerName = 'MTN Mobile Money Zambia';
  readonly requiresServerVerification = true;

  initiate(providerReference?: string): InitiatePaymentResult {
    // NEVER trust client-submitted MoMo references as proof of settlement!
    return {
      providerName: this.providerName,
      initialSettlementStatus: SettlementStatus.PENDING_VERIFICATION,
      normalizedReference: providerReference?.trim().toUpperCase() || null,
    };
  }

  verifySettlement(input: VerifySettlementInput): VerifySettlementResult {
    return {
      verified: input.settled,
      settlementStatus: input.settled ? SettlementStatus.SETTLED : SettlementStatus.FAILED,
      externalTransactionId: input.externalTransactionId?.trim() || input.providerReference || null,
    };
  }
}

class AirtelMoneyAdapter implements PaymentProviderAdapter {
  readonly method = PaymentMethod.AIRTEL_MONEY;
  readonly providerName = 'Airtel Money Zambia';
  readonly requiresServerVerification = true;

  initiate(providerReference?: string): InitiatePaymentResult {
    return {
      providerName: this.providerName,
      initialSettlementStatus: SettlementStatus.PENDING_VERIFICATION,
      normalizedReference: providerReference?.trim().toUpperCase() || null,
    };
  }

  verifySettlement(input: VerifySettlementInput): VerifySettlementResult {
    return {
      verified: input.settled,
      settlementStatus: input.settled ? SettlementStatus.SETTLED : SettlementStatus.FAILED,
      externalTransactionId: input.externalTransactionId?.trim() || input.providerReference || null,
    };
  }
}

class BankTransferAdapter implements PaymentProviderAdapter {
  readonly method = PaymentMethod.BANK_TRANSFER;
  readonly providerName = 'Bank Transfer / EFT';
  readonly requiresServerVerification = true;

  initiate(providerReference?: string): InitiatePaymentResult {
    return {
      providerName: this.providerName,
      initialSettlementStatus: SettlementStatus.PENDING_VERIFICATION,
      normalizedReference: providerReference?.trim().toUpperCase() || null,
    };
  }

  verifySettlement(input: VerifySettlementInput): VerifySettlementResult {
    return {
      verified: input.settled,
      settlementStatus: input.settled ? SettlementStatus.SETTLED : SettlementStatus.FAILED,
      externalTransactionId: input.externalTransactionId?.trim() || input.providerReference || null,
    };
  }
}

class CardPaymentAdapter implements PaymentProviderAdapter {
  readonly method = PaymentMethod.CARD;
  readonly providerName = 'Card Payment Gateway';
  readonly requiresServerVerification = true;

  initiate(providerReference?: string): InitiatePaymentResult {
    return {
      providerName: this.providerName,
      initialSettlementStatus: SettlementStatus.PENDING_VERIFICATION,
      normalizedReference: providerReference?.trim() || null,
    };
  }

  verifySettlement(input: VerifySettlementInput): VerifySettlementResult {
    return {
      verified: input.settled,
      settlementStatus: input.settled ? SettlementStatus.SETTLED : SettlementStatus.FAILED,
      externalTransactionId: input.externalTransactionId?.trim() || input.providerReference || null,
    };
  }
}

class CashAdapter implements PaymentProviderAdapter {
  readonly method = PaymentMethod.CASH;
  readonly providerName = 'Bursar Desk Cash';
  readonly requiresServerVerification = false;

  initiate(providerReference?: string): InitiatePaymentResult {
    return {
      providerName: this.providerName,
      initialSettlementStatus: SettlementStatus.SETTLED,
      normalizedReference: providerReference?.trim() || null,
    };
  }

  verifySettlement(input: VerifySettlementInput): VerifySettlementResult {
    return {
      verified: true,
      settlementStatus: SettlementStatus.SETTLED,
      externalTransactionId: input.externalTransactionId?.trim() || null,
    };
  }
}

@Injectable()
export class PaymentAdapterRegistry {
  private readonly adapters: Map<PaymentMethod, PaymentProviderAdapter>;

  constructor() {
    const list: PaymentProviderAdapter[] = [
      new MtnMoMoAdapter(),
      new AirtelMoneyAdapter(),
      new BankTransferAdapter(),
      new CardPaymentAdapter(),
      new CashAdapter(),
    ];
    this.adapters = new Map(list.map((a) => [a.method, a]));
  }

  getAdapter(method: PaymentMethod): PaymentProviderAdapter {
    const adapter = this.adapters.get(method);
    if (!adapter) {
      throw new Error(`Unsupported payment method: ${method}`);
    }
    return adapter;
  }
}
