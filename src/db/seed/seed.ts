// Loads the two sample sellers. Oakline Home has the numbers of SPEC.md section 15.
// Kesar Kitchenware is made up here, so tests can check that sellers stay apart.
import { readFileSync } from 'node:fs';
import { inArray } from 'drizzle-orm';
import { hashPassword } from '../../auth/password.ts';
import { readAdSpend, readOrders, readRates } from '../../data/engine-rows.ts';
import { aggregate } from '../../engine/aggregate.ts';
import { computePnl } from '../../engine/compute.ts';
import { recalculate } from '../../jobs/recalculate.ts';
import type { Database, Transaction } from '../client.ts';
import * as t from '../schema.ts';
import { addDays, makeSample, type SampleDay, type SampleOrder, type SampleWeek } from './sample-orders.ts';

interface Fixture {
  weeks: (SampleWeek & {
    status: 'Predicted' | 'Settled';
    predicted_rto_pct: number | null;
    expected: Record<string, number>;
  })[];
  daily: SampleDay[];
}

export const OAKLINE = 'SB-7K4M-2QXP';
export const KESAR = 'SB-3TN8-HV5C';
/** Every sample login has this password. The sample is only ever loaded on your own computer. */
export const SAMPLE_PASSWORD = 'honey-and-ledger';
const SAMPLE_LOGINS = [OAKLINE, KESAR, 'ananya@scalerbees.example', 'dev@scalerbees.example'];
/** The moment the sample data stands still at: 23 Dec 2026, 2 PM in India. */
export const AS_OF = new Date('2026-12-23T14:00:00+05:30');
const LIVE_SINCE = '2026-11-09';
const FEE = 90;

const kesarWeeks: SampleWeek[] = [
  { week_start: '2026-12-14', inputs: {
    total_orders: 46, awb_orders: 41, awaiting_awb: 2, awb_cancelled_before_pickup: 1, delivered_to_date: 15,
    rto_to_date: 3, lost: 0, gross_value_awb: 53_300, delivered_value_to_date: 19_600, cost_awb: 20_500,
    cost_delivered_to_date: 7_540, cost_lost: 0, refunds_credited: 90, extra_charges: 0, meta_spend_ex_gst: 11_900 } },
  { week_start: '2026-12-07', inputs: {
    total_orders: 39, awb_orders: 36, awaiting_awb: 0, awb_cancelled_before_pickup: 0, delivered_to_date: 22,
    rto_to_date: 6, lost: 1, gross_value_awb: 46_100, delivered_value_to_date: 28_300, cost_awb: 17_800,
    cost_delivered_to_date: 10_900, cost_lost: 480, refunds_credited: 450, extra_charges: 60, meta_spend_ex_gst: 9_800 } },
  { week_start: '2026-11-30', inputs: {
    total_orders: 44, awb_orders: 40, awaiting_awb: 0, awb_cancelled_before_pickup: 1, delivered_to_date: 29,
    rto_to_date: 10, lost: 0, gross_value_awb: 51_900, delivered_value_to_date: 37_800, cost_awb: 20_100,
    cost_delivered_to_date: 14_600, cost_lost: 0, refunds_credited: 90, extra_charges: 85, meta_spend_ex_gst: 10_400 } },
];

const shipsAs = new Set(['awb_cancelled', 'in_transit', 'delivered', 'rto', 'lost']);

function placedAt(order: SampleOrder): Date {
  return new Date(Date.parse(`${order.date}T00:00:00+05:30`) + order.minuteOfDay * 60_000);
}

/** A few days later, but never after the moment the sample stands still at. */
function daysLater(from: Date, days: number): Date {
  return new Date(Math.min(from.getTime() + days * 86_400_000, AS_OF.getTime() - 3_600_000));
}

async function insertAll<Row>(rows: Row[], insert: (part: Row[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < rows.length; i += 500) await insert(rows.slice(i, i + 500));
}

async function addSeller(tx: Transaction, options: {
  code: string; name: string; short: string; number: number; adminId: number; passwordHash: string;
  weeks: SampleWeek[]; daily: SampleDay[];
}): Promise<number> {
  const { code, name, short, number, adminId } = options;
  const [{ id }] = await tx.insert(t.sellers).values({
    code, display_name: name, went_live_on: LIVE_SINCE, store_created_on: LIVE_SINCE,
    first_name: 'Meera', last_name: 'Nair', email: `meera@${short}.example`, contact_number: '+919876543210',
    custom_domain: `${short}.example`, payment_modes: ['online', 'cod'],
    shopify_store: `${short}.myshopify.com`, aishyp_customer_code: `SAMPLE${number}`, created_by: adminId,
  }).returning({ id: t.sellers.id });
  await tx.insert(t.sellerBilling).values({
    seller_id: id, gst_number: '27ABCDE1234F1Z5', company_name: `${name} Private Limited`,
    billing_address: 'Unit 12, Sample Industrial Estate, Andheri East', pincode: '400093',
    city: 'Mumbai', state: 'Maharashtra', updated_by: adminId,
  });
  await tx.insert(t.sellerSettings).values([
    { seller_id: id, setting: 'flat_shipping_fee', starts_on: LIVE_SINCE, value: String(FEE), set_by: adminId },
    { seller_id: id, setting: 'commission_rate', starts_on: LIVE_SINCE, value: '0.03', set_by: adminId },
  ]);
  await tx.insert(t.users).values({ login_name: code, role: 'seller', seller_id: id, name, password_hash: options.passwordHash, password_set_at: AS_OF });
  const account = `10293847561048${number}`;
  await tx.insert(t.adAccounts).values({
    seller_id: id, platform: 'meta', account_id: account, name, currency: 'INR', time_zone: 'Asia/Kolkata',
    access_checked_at: AS_OF, access_result: 'can_read',
  });

  const sample = makeSample(options.weeks, options.daily, FEE, number);
  const ids = new Map(sample.orders.map((order, i) => [order, {
    order: `gid://shopify/Order/${number}${String(1001 + i).padStart(9, '0')}`,
    number: 1001 + i,
    awb: `SAMPLE${number}${String(1001 + i).padStart(7, '0')}`,
  }]));
  const idOf = (order: SampleOrder) => ids.get(order)!;

  await insertAll(sample.orders, (part) => tx.insert(t.orders).values(part.map((order) => {
    const created = placedAt(order);
    const cancelled = order.state === 'cancelled' || order.state === 'awb_cancelled';
    return {
      seller_id: id, order_id: idOf(order).order, legacy_id: idOf(order).order.split('/').at(-1),
      name: `#${idOf(order).number}`, created_at: created, updated_at: created,
      cancelled_at: cancelled ? new Date(created.getTime() + 1_800_000) : null,
      cancel_reason: cancelled ? 'CUSTOMER' : null,
      order_value: String(order.value), current_total: String(order.value), refunded_total: '0',
      discount: '0', shipping_charged: '0', payment_mode: idOf(order).number % 3 ? 'cod' : 'prepaid',
      pincode: '560001', city: 'Bengaluru', state: 'Karnataka', sales_channel: 'web',
    };
  })));
  await insertAll(sample.orders, (part) => tx.insert(t.orderItems).values(part.map((order) => {
    // Every fifth order has two of the same item, so quantity matters in the tests.
    const quantity = idOf(order).number % 5 ? 1 : 2;
    const price = (order.value / quantity).toFixed(2);
    return {
      seller_id: id, line_item_id: `gid://shopify/LineItem/${number}${idOf(order).number}`, order_id: idOf(order).order,
      variant_id: `gid://shopify/ProductVariant/${number}01`, sku: `${short.slice(0, 3).toUpperCase()}-01`,
      title: 'Sample product', quantity, selling_price: price, discounted_price: price,
      unit_cost: (order.cost / quantity).toFixed(2), cost_source: 'shopify',
    };
  })));

  // AiShyp's own status words are not known yet (O1), so source_status stays empty.
  await insertAll(sample.orders.filter((order) => shipsAs.has(order.state)), (part) =>
    tx.insert(t.shipments).values(part.map((order) => {
      const created = daysLater(placedAt(order), 0.5);
      const cancelled = order.state === 'awb_cancelled';
      return {
        seller_id: id, awb: idOf(order).awb, order_id: idOf(order).order, created_at: created,
        state: order.state as (typeof t.SHIPMENT_STATES)[number],
        cancelled_at: cancelled ? daysLater(created, 0.1) : null, cancelled_before_pickup: cancelled,
        picked_up_at: cancelled ? null : daysLater(created, 0.5),
        delivered_at: order.state === 'delivered' ? daysLater(created, 4) : null,
        rto_at: order.state === 'rto' ? daysLater(created, 6) : null,
        is_final: order.state !== 'in_transit', last_checked_at: AS_OF,
      };
    })));

  if (sample.ledger.length) {
    await tx.insert(t.shippingLedger).values(sample.ledger.map((line, i) => ({
      seller_id: id, source_line_id: `sample-${i + 1}`, order_id: idOf(line.order).order, awb: idOf(line.order).awb,
      type: line.type, amount: String(line.amount), posted_on: daysLater(placedAt(line.order), 7).toISOString().slice(0, 10),
    })));
  }
  await tx.insert(t.adSpendDaily).values(sample.spend.map(({ date, amount }) => ({
    seller_id: id, platform: 'meta', account_id: account, date, spend_ex_gst: String(amount), pulled_at: AS_OF,
  })));

  const spendOf = new Map(sample.spend.map(({ date, amount }) => [date, amount]));
  await tx.insert(t.dailyMetrics).values([...spendOf].map(([date, spend]) => {
    const placed = sample.orders.filter((order) => order.date === date);
    const kept = placed.filter((order) => order.state !== 'cancelled' && order.state !== 'awb_cancelled');
    const countOf = (state: string) => placed.filter((order) => order.state === state).length;
    return {
      seller_id: id, date, orders_placed: placed.length, cancelled: placed.length - kept.length, orders: kept.length,
      gross_revenue: String(kept.reduce((total, order) => total + order.value, 0)),
      ad_spend_ex_gst: String(spend), ad_spend_incl_gst: Math.round((spend * 118) / 100),
      awbs: kept.length - countOf('awaiting_awb'), delivered: countOf('delivered'), rto: countOf('rto'),
      lost: countOf('lost'), calculated_at: AS_OF,
    };
  }));
  await tx.insert(t.syncRuns).values({
    job: 'sample_data', seller_id: id, started_at: AS_OF, finished_at: AS_OF, status: 'succeeded',
    rows_read: sample.orders.length, rows_changed: sample.orders.length,
  });
  return id;
}

/** November, the one completed month, worked out from the sample orders. On 23 December it is settled. */
async function addNovember(tx: Transaction, sellerId: number): Promise<void> {
  const [first, last] = ['2026-11-01', '2026-11-30'];
  const inputs = aggregate(await readOrders(tx, sellerId, first, last), await readRates(tx, sellerId));
  const spend = await readAdSpend(tx, sellerId, first, last);
  const { rto_pct, delivered_pct, ...rows } = computePnl([{ status: 'settled', inputs }], spend, '0.18');
  await tx.insert(t.pnlMonthly).values({
    ...rows, seller_id: sellerId, month_start: first, is_predicted: false, settles_on: '2026-12-10',
    rto_pct: rto_pct.toFixed(6), delivered_pct: delivered_pct.toFixed(6), inputs: { ...inputs, ...spend },
    in_transit_count: 0, is_newest: true, calculated_at: AS_OF,
  });
}

/** Removes the sample sellers if they are there and loads them fresh. Touches no other seller. */
export async function seed(database: Database): Promise<void> {
  const fixture: Fixture = JSON.parse(
    readFileSync(new URL('../../../docs/fixtures/pnl_fixtures.json', import.meta.url), 'utf8'),
  );
  const passwordHash = await hashPassword(SAMPLE_PASSWORD);
  const kesar = await database.transaction(async (tx) => {
    await tx.delete(t.sellers).where(inArray(t.sellers.code, [OAKLINE, KESAR]));
    await tx.delete(t.users).where(inArray(t.users.login_name, SAMPLE_LOGINS));
    const [admin] = await tx.insert(t.users).values([
      { login_name: 'ananya@scalerbees.example', role: 'admin', name: 'Ananya R.', password_hash: passwordHash, password_set_at: AS_OF },
      { login_name: 'dev@scalerbees.example', role: 'team', name: 'Dev S.', password_hash: passwordHash, password_set_at: AS_OF },
    ]).returning({ id: t.users.id });

    const oakline = await addSeller(tx, {
      code: OAKLINE, name: 'Oakline Home', short: 'oakline-home', number: 2, adminId: admin.id, passwordHash,
      weeks: fixture.weeks, daily: fixture.daily,
    });
    // The next fee drawn in the Seller setup design.
    await tx.insert(t.sellerSettings).values({
      seller_id: oakline, setting: 'flat_shipping_fee', starts_on: '2027-01-01', value: '95', set_by: admin.id,
    });
    // The expected P&L of section 15.2. The recalculation job writes these rows from M3 on.
    await tx.insert(t.pnlWeekly).values(fixture.weeks.map((week) => {
      const { inputs, expected: e } = week;
      return {
        seller_id: oakline, week_start: week.week_start, is_predicted: week.status === 'Predicted',
        settles_on: addDays(week.week_start, 21),
        predicted_rto_pct: week.predicted_rto_pct === null ? null : String(week.predicted_rto_pct),
        total_orders: e.total_orders, cancelled_orders: e.cancelled_orders, awaiting_awb: e.awaiting_awb,
        awb_generated_orders: e.awb_generated_orders, in_transit_orders: e.in_transit_orders,
        delivered_orders: e.delivered_orders, rto_orders: e.rto_orders, lost_orders: e.lost_orders,
        rto_pct: String(e.rto_pct), delivered_pct: String(e.delivered_pct), gross_revenue: e.gross_revenue,
        total_sales: e.total_sales, shipping_charge: e.shipping_charge, shipping_adjusted: e.shipping_adjusted,
        marketing_spend: e.marketing_spend, meta_spend: e.meta_spend, google_spend: e.google_spend,
        scalerbees_fees: e.scalerbees_fees, net_sum_a: e.net_sum_a, product_cost_b: e.product_cost_b,
        net_profit: e.net_profit, inputs,
        in_transit_count: inputs.awb_orders - inputs.delivered_to_date - inputs.rto_to_date - inputs.lost,
        is_newest: true, calculated_at: AS_OF,
      };
    }));
    await addNovember(tx, oakline);
    return addSeller(tx, {
      code: KESAR, name: 'Kesar Kitchenware', short: 'kesar-kitchenware', number: 3, adminId: admin.id, passwordHash,
      weeks: kesarWeeks, daily: [],
    });
  });
  await recalculate(database, kesar, null, AS_OF);
}
