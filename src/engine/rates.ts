import { type Amount, Decimal } from './money.ts';

export interface DatedRate<T extends Amount = Amount> {
  starts_on: string;
  value: T;
}

/** The value in force on a day (B10). */
export function rateOn<T extends Amount>(history: DatedRate<T>[], day: string): T {
  const inForce = history
    .filter((rate) => rate.starts_on <= day)
    .reduce<DatedRate<T> | undefined>((newest, rate) => (!newest || rate.starts_on > newest.starts_on ? rate : newest), undefined);
  if (!inForce) throw new Error(`No rate is in force on ${day}.`);
  return inForce.value;
}

/** The unit cost saved when an order is first pulled. A missing one is 25% of the discounted price (B09, B27). */
export function unitCostToSave(shopifyCost: Amount | null, discountedPrice: Amount, missingCostPct: Amount) {
  return shopifyCost === null
    ? { unit_cost: new Decimal(discountedPrice).times(missingCostPct).toFixed(2), cost_source: 'estimated' as const }
    : { unit_cost: new Decimal(shopifyCost).toFixed(2), cost_source: 'shopify' as const };
}
