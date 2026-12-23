// The whole path: stored rows, through the engine, to the P&L of SPEC.md section 15.2.
import { readFileSync } from 'node:fs';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { readAdSpend, readOrders, readRates } from '../../src/data/engine-rows.ts';
import { asJob } from '../../src/data/seller-scope.ts';
import { sellers } from '../../src/db/schema.ts';
import { OAKLINE, seed } from '../../src/db/seed/seed.ts';
import { aggregate } from '../../src/engine/aggregate.ts';
import { computePnl, type PnlRows } from '../../src/engine/compute.ts';
import type { AdSpend, PeriodInputs } from '../../src/engine/inputs.ts';
import { monthPart, periodOfMonth, periodOfWeek, shownWeeks, weekStart } from '../../src/engine/periods.ts';
import { predictRto } from '../../src/engine/prediction.ts';
import { temporaryDatabase } from './temporary-database.ts';

const db = temporaryDatabase();
const fixture = JSON.parse(readFileSync('docs/fixtures/pnl_fixtures.json', 'utf8'));
const TODAY = fixture.as_of_date;
const weeks = new Map<string, { inputs: PeriodInputs; spend: AdSpend }>();
let id: number;

const read = (first: string, last: string) => asJob(id, async (tx) => {
  const rates = await readRates(tx, id);
  return { orders: await readOrders(tx, id, first, last), spend: await readAdSpend(tx, id, first, last), rates };
}, db.database);

const prediction = () => predictRto(
  [...weeks].filter(([week]) => periodOfWeek(week, TODAY, 2).status === 'settled')
    .map(([week_start, { inputs }]) => ({ week_start, inputs })), 0.35).predicted_rto_pct;

beforeAll(async () => {
  await seed(db.database);
  [{ id }] = await db.database.select({ id: sellers.id }).from(sellers).where(eq(sellers.code, OAKLINE));
  for (const week of shownWeeks(TODAY, '2026-11-09', 6)) {
    const { orders, spend, rates } = await read(week, periodOfWeek(week, TODAY, 2).last_day);
    weeks.set(week, { inputs: aggregate(orders, rates), spend });
  }
});

describe('from stored orders to the P&L', () => {
  it.each<{ label: string; week_start: string; inputs: Record<string, number>; expected: Record<string, number> }>(fixture.weeks)(
    '$label', ({ week_start, inputs, expected }) => {
      const found = weeks.get(week_start)!;
      const asNumbers = Object.fromEntries(Object.keys(inputs)
        .map((key) => [key, Number({ ...found.inputs, ...found.spend }[key as keyof typeof found.inputs])]));
      expect(asNumbers).toEqual(inputs);

      const { status } = periodOfWeek(week_start, TODAY, 2);
      const rows = computePnl([status === 'settled' ? { status, inputs: found.inputs }
        : { status: 'predicted', inputs: found.inputs, predicted_rto_pct: prediction() }], found.spend, '0.18');
      for (const [key, value] of Object.entries(expected)) {
        if (key in rows) expect([key, Number(Number(rows[key as keyof PnlRows]).toFixed(6))]).toEqual([key, value]);
      }
    });

  it('November, settled, holds the same orders as its weeks', async () => {
    const month = periodOfMonth('2026-11-01', TODAY, 10);
    expect(month.status).toBe('settled');
    const { orders, spend, rates } = await read(month.first_day, month.last_day);
    const parts = Map.groupBy(orders, (order) => monthPart(weekStart(order.ist_date), month, TODAY, 2));
    expect([...parts.keys()]).toEqual(['settled']);
    const rows = computePnl([{ status: 'settled', inputs: aggregate(orders, rates) }], spend, '0.18');
    // W-4, W-5 and W-6 lie fully in November. Only Monday 30 November comes from W-3.
    const lastDay = orders.filter((order) => order.ist_date === '2026-11-30');
    expect(rows.total_orders).toBe(231 + 142 + 128 + lastDay.length);
    expect(rows.net_profit).toBe(rows.total_sales + rows.shipping_charge + rows.shipping_adjusted
      + rows.marketing_spend + rows.scalerbees_fees + rows.product_cost_b);
  });
});
