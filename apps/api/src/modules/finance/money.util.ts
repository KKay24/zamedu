/**
 * Exact base-10 integer-cent money arithmetic for ZAMEDU financial workflows.
 * Avoids IEEE-754 floating-point drift (e.g., 0.1 + 0.2 === 0.30 exact).
 */

const DECIMAL_REGEX = /^-?\d+(\.\d{1,2})?$/;

export function toCents(value: string | number | { toString(): string }): bigint {
  const raw = typeof value === 'number' ? value.toFixed(2) : value.toString().trim();
  if (!DECIMAL_REGEX.test(raw)) {
    throw new Error(`Invalid monetary amount "${raw}". Expected up to 2 decimal places.`);
  }
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [wholeStr, fracStr = ''] = unsigned.split('.');
  const paddedFrac = (fracStr + '00').slice(0, 2);
  const cents = BigInt(wholeStr) * 100n + BigInt(paddedFrac);
  return negative ? -cents : cents;
}

export function fromCents(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${frac}`;
}

export function percentOfCents(baseCents: bigint, percentage: number): bigint {
  // Represent percentage up to 2 decimal places (basis points)
  const bps = BigInt(Math.round(percentage * 100));
  // Half-up rounding: (baseCents * bps + 5000) / 10000
  return (baseCents * bps + 5000n) / 10000n;
}
