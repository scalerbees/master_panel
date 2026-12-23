// From stored orders, shipments and spend to every number the pages show (B11, P16).
import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import { readOrders, readRates } from '../data/engine-rows.ts';
import { asJob } from '../data/seller-scope.ts';
import type { Database, Transaction } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { aggregate, type EngineOrder, orderAdjustments, type SellerRates } from '../engine/aggregate.ts';
import { computePnl, type PeriodPart, type PnlRows } from '../engine/compute.ts';
import type { AdSpend, PeriodInputs } from '../engine/inputs.ts';
import { Decimal, roundRupees, total } from '../engine/money.ts';
import { addDays, istDay, monthPart, monthStart, periodOfMonth, periodOfWeek, shownMonths, shownWeeks, weekStart } from '../engine/periods.ts';
import { predictRto } from '../engine/prediction.ts';
import { rateOn } from '../engine/rates.ts';
import { orderState } from '../engine/states.ts';
import type { RunCounts } from './runs.ts';

interface Loaded {
  orders: EngineOrder[];
  rates: SellerRates;
  spend: Map<string, { meta: Decimal; google: Decimal }>;
  setting: (name: string, day: string) => string;
}

async function load(tx: Transaction, sellerId: number, first: string, today: string): Promise<Loaded> {
  const orders = await readOrders(tx, sellerId, first, today);
  const rates = await readRates(tx, sellerId);
  const rows = await tx.select({ date: t.adSpendDaily.date, platform: t.adSpendDaily.platform, amount: sql<string>`sum(${t.adSpendDaily.spend_ex_gst})` })
    .from(t.adSpendDaily).where(and(eq(t.adSpendDaily.seller_id, sellerId), sql`${t.adSpendDaily.date} between ${first} and ${today}`))
    .groupBy(t.adSpendDaily.date, t.adSpendDaily.platform);
  const spend: Loaded['spend'] = new Map();
  for (const { date, platform, amount } of rows) {
    const day = spend.get(date) ?? { meta: new Decimal(0), google: new Decimal(0) };
    day[platform as 'meta' | 'google'] = new Decimal(amount);
    spend.set(date, day);
  }
  const settings = await tx.select().from(t.globalSettings);
  return { orders, rates, spend, setting: (name, day) => rateOn(settings.filter((row) => row.setting === name), day) };
}

const between = (orders: EngineOrder[], first: string, last: string) => orders.filter(({ ist_date }) => ist_date >= first && ist_date <= last);
function spendBetween({ spend }: Loaded, first: string, last: string): AdSpend {
  const days = [...spend].filter(([date]) => date >= first && date <= last).map(([, day]) => day);
  return { meta_spend_ex_gst: total(days.map((day) => day.meta)).toFixed(2), google_spend_ex_gst: total(days.map((day) => day.google)).toFixed(2) };
}

async function saveDays(tx: Transaction, sellerId: number, data: Loaded, first: string, today: string): Promise<void> {
  const byDay = Map.groupBy(data.orders.filter((order) => !order.is_test), (order) => order.ist_date);
  const rows: (typeof t.dailyMetrics.$inferInsert)[] = [];
  for (let date = first; date <= today; date = addDays(date, 1)) {
    const placed = byDay.get(date) ?? [];
    const kept = placed.filter((order) => !order.is_cancelled);
    const states = placed.map((order) => orderState(order.is_cancelled, order.shipments));
    const countOf = (...wanted: string[]) => states.filter((state) => wanted.includes(state)).length;
    const day = data.spend.get(date);
    const spend = day ? day.meta.plus(day.google) : new Decimal(0);
    rows.push({
      seller_id: sellerId, date, orders_placed: placed.length, cancelled: placed.length - kept.length, orders: kept.length,
      gross_revenue: total(kept.map((order) => order.order_value)).toFixed(2), ad_spend_ex_gst: spend.toFixed(2),
      ad_spend_incl_gst: roundRupees(spend.times(new Decimal(1).plus(data.setting('gst_rate', date)))),
      awbs: countOf('in_transit', 'delivered', 'rto', 'lost'), delivered: countOf('delivered'), rto: countOf('rto'), lost: countOf('lost'),
      calculated_at: new Date(),
    });
  }
  const columns = ['orders_placed', 'cancelled', 'orders', 'gross_revenue', 'ad_spend_ex_gst', 'ad_spend_incl_gst', 'awbs', 'delivered', 'rto', 'lost', 'calculated_at'];
  for (let i = 0; i < rows.length; i += 500) {
    await tx.insert(t.dailyMetrics).values(rows.slice(i, i + 500)).onConflictDoUpdate({
      target: [t.dailyMetrics.seller_id, t.dailyMetrics.date], set: Object.fromEntries(columns.map((name) => [name, sql.raw(`excluded.${name}`)])) });
  }
}

/** One row per order, for new views later. Costs and fees are positive amounts here; the adjustment keeps its sign. */
async function saveFacts(tx: Transaction, sellerId: number, data: Loaded, today: string): Promise<void> {
  const details = await tx.select({ order_id: t.orders.order_id, payment_mode: t.orders.payment_mode, pincode: t.orders.pincode, state: t.orders.state })
    .from(t.orders).where(eq(t.orders.seller_id, sellerId));
  const detailOf = new Map(details.map((row) => [row.order_id, row]));
  const estimated = new Set((await tx.selectDistinct({ order_id: t.orderItems.order_id }).from(t.orderItems)
    .where(and(eq(t.orderItems.seller_id, sellerId), eq(t.orderItems.cost_source, 'estimated')))).map((row) => row.order_id));
  const weeks = Number(data.setting('predicted_weeks', today));
  const rows = data.orders.filter((order) => !order.is_test).map((order): typeof t.orderFacts.$inferInsert => {
    const state = orderState(order.is_cancelled, order.shipments);
    const fee = rateOn(data.rates.flat_shipping_fee, order.ist_date);
    const adjustment = orderAdjustments(order, fee);
    const cost = total(order.items.map((item) => new Decimal(item.unit_cost).times(item.quantity)));
    const commission = new Decimal(order.order_value).times(rateOn(data.rates.commission_rate, order.ist_date))
      .times(new Decimal(1).plus(data.setting('gst_rate', order.ist_date)));
    const week = weekStart(order.ist_date);
    const detail = detailOf.get(order.order_id);
    return {
      seller_id: sellerId, order_id: order.order_id, state, order_date: order.ist_date, week_start: week, month_start: monthStart(order.ist_date),
      order_value: new Decimal(order.order_value).toFixed(2), awb_count: order.shipments.length,
      awb_cancelled_count: order.shipments.filter((shipment) => shipment.state === 'awb_cancelled').length,
      shipping_charge: new Decimal(fee).times(order.shipments.length).toFixed(2),
      shipping_adjustment: adjustment.credited.minus(adjustment.charged).toFixed(2), adjustment_is_estimated: !adjustment.estimated.isZero(),
      product_cost_if_shipped: cost.toFixed(2), product_cost: (state === 'delivered' || state === 'lost' ? cost : new Decimal(0)).toFixed(2),
      fee: (state === 'delivered' ? commission : new Decimal(0)).toFixed(2),
      is_predicted: state === 'in_transit' && periodOfWeek(week, today, weeks).status !== 'settled',
      cost_is_estimated: estimated.has(order.order_id), payment_mode: detail?.payment_mode, pincode: detail?.pincode, delivery_state: detail?.state,
      calculated_at: new Date(),
    };
  });
  // Rebuilt in full, so nothing of an older rule stays behind.
  await tx.delete(t.orderFacts).where(eq(t.orderFacts.seller_id, sellerId));
  for (let i = 0; i < rows.length; i += 500) await tx.insert(t.orderFacts).values(rows.slice(i, i + 500));
}

const saved = ({ rto_pct, delivered_pct, ...rows }: PnlRows) => ({ ...rows, rto_pct: rto_pct.toFixed(6), delivered_pct: delivered_pct.toFixed(6) });
const plain = (value: unknown) => JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
const inTransit = (inputs: PeriodInputs) => inputs.awb_orders - inputs.delivered_to_date - inputs.rto_to_date - inputs.lost;

/** Works out a seller's numbers up to now. "days" is for the light pull: only the home page numbers of the last days. */
export function recalculate(database: Database, sellerId: number, runId: number | null, now: Date, only?: 'days'): Promise<RunCounts> {
  const today = istDay(now);
  return asJob(sellerId, async (tx) => {
    const [seller] = await tx.select({ live: t.sellers.went_live_on }).from(t.sellers).where(eq(t.sellers.id, sellerId));
    // The P&L starts in the week and month of the went-live date (B21).
    const firstWeek = weekStart(seller.live);
    const start = [firstWeek, monthStart(seller.live)].sort()[0];
    if (start > today) return { rows_read: 0, rows_changed: 0 };
    if (only === 'days') {
      const first = [addDays(today, -1), start].sort()[1];
      const data = await load(tx, sellerId, first, today);
      await saveDays(tx, sellerId, data, first, today);
      return { rows_read: data.orders.length, rows_changed: 0 };
    }
    const data = await load(tx, sellerId, start, today);
    await saveDays(tx, sellerId, data, start, today);
    await saveFacts(tx, sellerId, data, today);

    const predictedWeeks = Number(data.setting('predicted_weeks', today));
    const weeks = shownWeeks(today, seller.live).map((week) => {
      const period = periodOfWeek(week, today, predictedWeeks);
      return { period, inputs: aggregate(between(data.orders, week, period.last_day), data.rates) };
    });
    const prediction = predictRto(weeks.filter(({ period }) => period.status === 'settled').slice(0, 4)
      .map(({ period, inputs }) => ({ week_start: period.first_day, inputs })), data.setting('default_rto_pct', today));
    const predicted_rto_pct = prediction.predicted_rto_pct.toFixed(6);

    const predictedNow = weeks.filter(({ period }) => period.status === 'predicted');
    if (predictedNow.length > 0) {
      await tx.insert(t.rtoPredictions).values(predictedNow.map(({ period }) => ({
        seller_id: sellerId, week_start: period.first_day, predicted_rto_pct, method: prediction.method, inputs: prediction.inputs, sync_run_id: runId })));
    }

    const weekRows = weeks.map(({ period, inputs }) => {
      const spend = spendBetween(data, period.first_day, period.last_day);
      const part: PeriodPart = period.status === 'settled' ? { status: 'settled', inputs } : { status: 'predicted', inputs, predicted_rto_pct: prediction.predicted_rto_pct };
      return {
        ...saved(computePnl([part], spend, data.setting('gst_rate', period.last_day))),
        week_start: period.first_day, settles_on: period.settles_on, is_predicted: period.status === 'predicted',
        predicted_rto_pct: period.status === 'predicted' ? predicted_rto_pct : null, inputs: plain({ ...inputs, ...spend }),
        in_transit_count: inTransit(inputs),
      };
    });

    const settleDay = Number(data.setting('month_settle_day', today));
    const monthRows = shownMonths(today, seller.live).map((first) => {
      const period = periodOfMonth(first, today, settleDay);
      const orders = between(data.orders, first, period.last_day);
      const spend = spendBetween(data, first, period.last_day);
      const byWeek = Map.groupBy(orders, (order) => weekStart(order.ist_date));
      const settled: EngineOrder[] = [];
      const parts: PeriodPart[] = [];
      const pctByWeek: Record<string, string> = {};
      for (const [week, inWeek] of byWeek) {
        if (monthPart(week, period, today, predictedWeeks) === 'settled') settled.push(...inWeek);
        else {
          parts.push({ status: 'predicted', inputs: aggregate(inWeek, data.rates), predicted_rto_pct: prediction.predicted_rto_pct });
          pctByWeek[week] = predicted_rto_pct;
        }
      }
      parts.unshift({ status: 'settled', inputs: aggregate(settled, data.rates) });
      const inputs = aggregate(orders, data.rates);
      return {
        ...saved(computePnl(parts, spend, data.setting('gst_rate', period.last_day))),
        month_start: first, settles_on: period.settles_on, is_predicted: period.status === 'predicted',
        predicted_rto_pct_by_week: period.status === 'predicted' ? pctByWeek : null, inputs: plain({ ...inputs, ...spend }),
        in_transit_count: inTransit(inputs),
      };
    });

    let changed = 0;
    // When the went-live date is moved later, the periods before it leave the pages (B21).
    await tx.update(t.pnlWeekly).set({ is_newest: false }).where(and(eq(t.pnlWeekly.seller_id, sellerId), eq(t.pnlWeekly.is_newest, true), lt(t.pnlWeekly.week_start, firstWeek)));
    await tx.update(t.pnlMonthly).set({ is_newest: false }).where(and(eq(t.pnlMonthly.seller_id, sellerId), eq(t.pnlMonthly.is_newest, true), lt(t.pnlMonthly.month_start, monthStart(seller.live))));
    const same = (before: Record<string, unknown> | undefined, after: Record<string, unknown>) => before !== undefined
      && (['net_profit', 'total_orders', 'delivered_orders', 'rto_orders', 'gross_revenue', 'total_sales', 'shipping_charge', 'shipping_adjusted',
        'marketing_spend', 'scalerbees_fees', 'product_cost_b', 'awaiting_awb', 'in_transit_count', 'is_predicted']).every((key) => before[key] === after[key]);

    const oldWeeks = new Map((await tx.select().from(t.pnlWeekly).where(and(eq(t.pnlWeekly.seller_id, sellerId), eq(t.pnlWeekly.is_newest, true)))).map((row) => [row.week_start, row]));
    // The weeks on screen are saved at every run, older ones when something changed (B11).
    const newWeeks = weekRows.filter((row, i) => i < 6 || !same(oldWeeks.get(row.week_start), row));
    if (newWeeks.length > 0) {
      await tx.update(t.pnlWeekly).set({ is_newest: false }).where(and(eq(t.pnlWeekly.seller_id, sellerId), eq(t.pnlWeekly.is_newest, true),
        inArray(t.pnlWeekly.week_start, newWeeks.map((row) => row.week_start))));
      await tx.insert(t.pnlWeekly).values(newWeeks.map((row) => ({ ...row, seller_id: sellerId, sync_run_id: runId, is_newest: true, calculated_at: now })));
      changed += newWeeks.length;
    }
    const oldMonths = new Map((await tx.select().from(t.pnlMonthly).where(and(eq(t.pnlMonthly.seller_id, sellerId), eq(t.pnlMonthly.is_newest, true)))).map((row) => [row.month_start, row]));
    const newMonths = monthRows.filter((row, i) => i === 0 || !same(oldMonths.get(row.month_start), row));
    if (newMonths.length > 0) {
      await tx.update(t.pnlMonthly).set({ is_newest: false }).where(and(eq(t.pnlMonthly.seller_id, sellerId), eq(t.pnlMonthly.is_newest, true),
        inArray(t.pnlMonthly.month_start, newMonths.map((row) => row.month_start))));
      await tx.insert(t.pnlMonthly).values(newMonths.map((row) => ({ ...row, seller_id: sellerId, sync_run_id: runId, is_newest: true, calculated_at: now })));
      changed += newMonths.length;
    }
    return { rows_read: data.orders.length, rows_changed: changed };
  }, database);
}
