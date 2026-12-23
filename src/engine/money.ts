import { Decimal as Base } from 'decimal.js';

/** Exact decimal arithmetic. Money never passes through ordinary floating-point sums (B01). */
export const Decimal = Base.clone({ precision: 40, rounding: Base.ROUND_HALF_UP });
export type Decimal = Base;
export type Amount = Base.Value;

/** Whole rupees, half away from zero (B01). Never gives minus zero. */
export function roundRupees(value: Amount): number {
  return new Decimal(value).toDecimalPlaces(0, Base.ROUND_HALF_UP).toNumber() || 0;
}

export function total(values: Amount[]): Decimal {
  return values.reduce<Decimal>((sum, value) => sum.plus(value), new Decimal(0));
}

/** a / b, or 0 when b is 0. */
export function ratio(a: Amount, b: Amount): Decimal {
  const divisor = new Decimal(b);
  return divisor.isZero() ? new Decimal(0) : new Decimal(a).div(divisor);
}
