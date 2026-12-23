// The Master panel's total row: sums, with percentages worked on the totals (SPEC.md section 8).
import type { MasterRow } from '../data/team-pages.ts';
import { Decimal } from '../engine/money.ts';

export function totalsOf(rows: MasterRow[]) {
  const sum = (field: 'total_orders' | 'awb' | 'delivered' | 'rto' | 'total_sales' | 'marketing_spend' | 'scalerbees_fees' | 'net_profit') =>
    rows.reduce((total, row) => total + (row[field] ?? 0), 0);
  const [awb, rto] = [sum('awb'), sum('rto')];
  return {
    total_orders: sum('total_orders'), awb, delivered: sum('delivered'), rto, rto_pct: awb === 0 ? '0' : new Decimal(rto).div(awb).toFixed(6),
    total_sales: sum('total_sales'), marketing_spend: sum('marketing_spend'), scalerbees_fees: sum('scalerbees_fees'), net_profit: sum('net_profit'),
  };
}
