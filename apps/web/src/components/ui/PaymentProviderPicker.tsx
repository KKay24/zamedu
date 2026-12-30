import React from 'react';
import { Building2, CreditCard, Landmark } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface PaymentProviderOption {
  value: string;
  label: string;
  subtitle: string;
  badge: React.ReactNode;
}

export const PAYMENT_PROVIDER_OPTIONS: PaymentProviderOption[] = [
  {
    value: 'MTN_MOMO',
    label: 'MTN MoMo',
    subtitle: 'Mobile Money',
    badge: (
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFCB05] text-[11px] font-black tracking-tight text-[#1A1A1A] shadow-sm">
        MTN
      </span>
    ),
  },
  {
    value: 'AIRTEL_MONEY',
    label: 'Airtel Money',
    subtitle: 'Mobile Money',
    badge: (
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E60000] text-[10px] font-extrabold tracking-tight text-white shadow-sm">
        airtel
      </span>
    ),
  },
  {
    value: 'ZAMTEL_KWACHA',
    label: 'Zamtel Kwacha',
    subtitle: 'Mobile Money',
    badge: (
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#008751] text-[9px] font-extrabold tracking-tight text-white shadow-sm">
        zamtel
      </span>
    ),
  },
  {
    value: 'BANK_TRANSFER',
    label: 'Bank Transfer',
    subtitle: 'Deposit / EFT',
    badge: (
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-white shadow-sm">
        <Landmark className="h-5 w-5" />
      </span>
    ),
  },
  {
    value: 'CARD',
    label: 'Card Payment',
    subtitle: 'Visa / Mastercard',
    badge: (
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
        <CreditCard className="h-5 w-5" />
      </span>
    ),
  },
  {
    value: 'PAY_AT_CAMPUS',
    label: 'Pay at Campus',
    subtitle: 'Accounts Office',
    badge: (
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
        <Building2 className="h-5 w-5" />
      </span>
    ),
  },
];

export function PaymentProviderPicker({
  value,
  onChange,
  compact = false,
}: {
  value: string;
  onChange: (method: string) => void;
  compact?: boolean;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#172033]">Select Payment Method</span>
        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
          Direct gateway integration coming soon
        </span>
      </div>
      <div
        className={cn(
          'grid gap-2.5',
          compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
        )}
      >
        {PAYMENT_PROVIDER_OPTIONS.map((opt) => {
          const selected = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange(opt.value)}
              className={cn(
                'flex items-center gap-3 rounded-xl border p-3 text-left transition-all',
                selected
                  ? 'border-[#173B65] bg-[#173B65]/5 ring-2 ring-[#173B65]/20'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50',
              )}
            >
              {opt.badge}
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#172033]">{opt.label}</p>
                <p className="truncate text-[11px] text-[#64748B]">{opt.subtitle}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
