// The CSV and Excel downloads: one row per period, one column per P&L row (SPEC.md section 7).
import writeExcelFile from 'write-excel-file/node';
import type { PeriodKind, SavedPeriod } from '../data/seller-pages.ts';
import { shareOfSales } from '../engine/compute.ts';
import { addDays, nextMonth } from '../engine/periods.ts';
import { inPercent } from './format.ts';

const COLUMNS = [
  'period_type', 'period_start', 'period_end', 'status', 'predicted_rto_pct', 'total_orders', 'cancelled_orders', 'awaiting_awb',
  'awb_generated_orders', 'in_transit_orders', 'delivered_orders', 'rto_orders', 'lost_orders', 'rto_pct', 'delivered_pct',
  'gross_revenue', 'total_sales', 'shipping_charge', 'shipping_adjusted', 'marketing_spend', 'meta_spend', 'google_spend',
  'scalerbees_fees', 'net_sum_a', 'product_cost_b', 'net_profit', 'net_profit_pct',
] as const;

export const lastDayOf = (kind: PeriodKind, start: string) => (kind === 'weekly' ? addDays(start, 6) : addDays(nextMonth(start), -1));

/** A period is in the file when any of its days is. */
export function periodsBetween(kind: PeriodKind, periods: SavedPeriod[], from: string | null, to: string | null): SavedPeriod[] {
  return periods.filter(({ start }) => (!from || lastDayOf(kind, start) >= from) && (!to || start <= to));
}

/** Percentages are written as on screen: 29.38 means 29.38%. */
function rowsOf(kind: PeriodKind, periods: SavedPeriod[]): (string | number)[][] {
  return periods.map((period) => {
    const values: Record<string, string | number> = {
      ...period as unknown as Record<string, number>,
      period_type: kind === 'weekly' ? 'week' : 'month',
      period_start: period.start, period_end: lastDayOf(kind, period.start),
      status: period.is_predicted ? 'Predicted' : 'Settled',
      predicted_rto_pct: period.predicted_rto_pct === null ? '' : inPercent(period.predicted_rto_pct).toNumber(),
      rto_pct: inPercent(period.rto_pct).toNumber(), delivered_pct: inPercent(period.delivered_pct).toNumber(),
      net_profit_pct: inPercent(shareOfSales(period.net_profit, period.total_sales)).toNumber(),
    };
    return COLUMNS.map((column) => values[column]);
  });
}

/** Text that a spreadsheet would run as a formula gets a quote mark in front. */
export function csvText(rows: (string | number)[][]): string {
  const cell = (value: string | number) => {
    const text = typeof value === 'string' && /^[=+@\t\r]|^-(?!\d)/.test(value) ? `'${value}` : String(value);
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return rows.map((row) => `${row.map(cell).join(',')}\r\n`).join('');
}

export function toCsv(kind: PeriodKind, periods: SavedPeriod[]): string {
  return csvText([[...COLUMNS], ...rowsOf(kind, periods)]);
}

export async function toExcel(kind: PeriodKind, periods: SavedPeriod[]): Promise<Buffer> {
  return writeExcelFile([
    COLUMNS.map((value) => ({ value, fontWeight: 'bold' as const })),
    ...rowsOf(kind, periods).map((row) => row.map((value) => (value === '' ? null : { value }))),
  ], { sheet: kind === 'weekly' ? 'Weekly P&L' : 'Monthly P&L', columns: COLUMNS.map((name) => ({ width: Math.max(12, name.length + 2) })), stickyRowsCount: 1 }).toBuffer();
}
