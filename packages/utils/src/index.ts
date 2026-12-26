export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function formatCurrency(amount: number | string, currency = 'ZMW', locale = 'en-ZM'): string {
  const numeric = typeof amount === 'string' ? Number(amount) : amount;
  if (Number.isNaN(numeric)) return `${currency} 0.00`;
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(numeric);
  } catch {
    return `${currency} ${numeric.toFixed(2)}`;
  }
}

export function formatDateTime(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-ZM', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function formatInstitutionType(type: string): string {
  const labels: Record<string, string> = {
    ECE: 'Early Childhood (ECE)',
    PRIMARY: 'Primary School',
    SECONDARY: 'Secondary School',
    COMBINED_SCHOOL: 'Combined School',
    COLLEGE: 'College',
    UNIVERSITY: 'University',
    VOCATIONAL: 'Vocational & Technical',
  };
  return labels[type] ?? type;
}

export const SUPPORTED_CURRENCIES = [
  { code: 'ZMW', name: 'Zambian Kwacha (ZMW)', symbol: 'K' },
  { code: 'USD', name: 'US Dollar (USD)', symbol: '$' },
  { code: 'ZAR', name: 'South African Rand (ZAR)', symbol: 'R' },
  { code: 'KES', name: 'Kenyan Shilling (KES)', symbol: 'KSh' },
  { code: 'BWP', name: 'Botswana Pula (BWP)', symbol: 'P' },
  { code: 'MWK', name: 'Malawian Kwacha (MWK)', symbol: 'MK' },
  { code: 'TZS', name: 'Tanzanian Shilling (TZS)', symbol: 'TSh' },
  { code: 'GBP', name: 'British Pound (GBP)', symbol: '£' },
  { code: 'EUR', name: 'Euro (EUR)', symbol: '€' },
] as const;

export const AFRICAN_TIMEZONES = [
  'Africa/Lusaka',
  'Africa/Johannesburg',
  'Africa/Harare',
  'Africa/Gaborone',
  'Africa/Nairobi',
  'Africa/Dar_es_Salaam',
  'Africa/Kampala',
  'Africa/Kigali',
  'Africa/Lagos',
  'Africa/Accra',
  'Africa/Cairo',
  'UTC',
] as const;

export const ZAMBIAN_PROVINCES = [
  'Lusaka',
  'Copperbelt',
  'Central',
  'Southern',
  'Eastern',
  'Northern',
  'Luapula',
  'North-Western',
  'Western',
  'Muchinga',
] as const;
