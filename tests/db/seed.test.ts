import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { OAKLINE, seed } from '../../src/db/seed/seed.ts';
import { temporaryDatabase } from './temporary-database.ts';

const db = temporaryDatabase();
const fixture = JSON.parse(readFileSync('docs/fixtures/pnl_fixtures.json', 'utf8'));

beforeAll(() => seed(db.database));

/** Adds the stored rows up again in plain SQL, apart from the code that made them. */
const WEEK_INPUTS = `
  with o as (
    select o.*, s.state as ship,
      (select sum(i.unit_cost * i.quantity) from order_items i
        where i.seller_id = o.seller_id and i.order_id = o.order_id) as cost
    from orders o
    join sellers on sellers.id = o.seller_id and sellers.code = $1
    left join shipments s on s.seller_id = o.seller_id and s.order_id = o.order_id
    where o.week_start = $2
  ), live as (select * from o where ship in ('in_transit', 'delivered', 'rto', 'lost')),
  l as (select l.amount from shipping_ledger l join o on o.seller_id = l.seller_id and o.order_id = l.order_id)
  select
    (select count(*) from o) as total_orders,
    (select count(*) from live) as awb_orders,
    (select count(*) from o where ship is null and cancelled_at is null) as awaiting_awb,
    (select count(*) from o where ship = 'awb_cancelled') as awb_cancelled_before_pickup,
    (select count(*) from live where ship = 'delivered') as delivered_to_date,
    (select count(*) from live where ship = 'rto') as rto_to_date,
    (select count(*) from live where ship = 'lost') as lost,
    (select sum(order_value) from live) as gross_value_awb,
    (select sum(order_value) from live where ship = 'delivered') as delivered_value_to_date,
    (select sum(cost) from live) as cost_awb,
    (select sum(cost) from live where ship = 'delivered') as cost_delivered_to_date,
    (select coalesce(sum(cost), 0) from live where ship = 'lost') as cost_lost,
    (select coalesce(sum(amount), 0) from l where amount > 0) as refunds_credited,
    (select coalesce(-sum(amount), 0) from l where amount < 0) as extra_charges,
    (select sum(a.spend_ex_gst) from ad_spend_daily a join sellers on sellers.id = a.seller_id and sellers.code = $1
      where a.platform = 'meta' and a.date between $2::date and $2::date + 6) as meta_spend_ex_gst,
    0 as google_spend_ex_gst`;

const asNumbers = (row: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(row).map(([key, value]) => [key, Number(value)]));

describe('the sample seller, Oakline Home', () => {
  it.each<{ label: string; week_start: string; inputs: Record<string, number> }>(fixture.weeks)(
    'orders of $label add up to every input of section 15.1',
    async (week) => {
      const { rows } = await db.pool.query(WEEK_INPUTS, [OAKLINE, week.week_start]);
      expect(asNumbers(rows[0])).toEqual(week.inputs);
    },
  );

  it('days add up to the daily table of section 15.3', async () => {
    const { rows } = await db.pool.query(
      `select to_char(o.ist_date, 'YYYY-MM-DD') as date, a.spend_ex_gst as meta_spend_ex_gst,
         round(a.spend_ex_gst * 1.18) as ad_spend_incl_gst, count(*) as orders_placed,
         count(o.cancelled_at) as cancelled_in_shopify, count(*) - count(o.cancelled_at) as orders_not_cancelled,
         sum(o.order_value) filter (where o.cancelled_at is null) as gross_revenue
       from orders o join sellers s on s.id = o.seller_id and s.code = $1
       join ad_spend_daily a on a.seller_id = o.seller_id and a.date = o.ist_date
       where o.ist_date >= '2026-12-10' group by o.ist_date, a.spend_ex_gst order by 1`, [OAKLINE]);
    const found = rows.map(({ date, ...numbers }) => ({ date, ...asNumbers(numbers) }));
    expect(found).toEqual(fixture.daily);
    const metrics = await db.pool.query(
      `select to_char(m.date, 'YYYY-MM-DD') as date, ad_spend_ex_gst as meta_spend_ex_gst, ad_spend_incl_gst,
         orders_placed, cancelled as cancelled_in_shopify, orders as orders_not_cancelled, gross_revenue
       from daily_metrics m join sellers s on s.id = m.seller_id and s.code = $1
       where m.date >= '2026-12-10' order by 1`, [OAKLINE]);
    expect(metrics.rows.map(({ date, ...numbers }) => ({ date, ...asNumbers(numbers) }))).toEqual(fixture.daily);
  });

  it('every order has a sensible value and cost', async () => {
    const { rows } = await db.pool.query(
      `select min(order_value) as low, max(order_value) as high, min(unit_cost) as cost,
         bool_and(order_value = quantity * discounted_price) as priced from orders join order_items using (seller_id, order_id)`);
    expect(Number(rows[0].low)).toBeGreaterThan(300);
    expect(Number(rows[0].high)).toBeLessThan(3500);
    expect(Number(rows[0].cost)).toBeGreaterThan(0);
    expect(rows[0].priced).toBe(true);
  });
});

it('loading the sample again gives the same rows and leaves other sellers alone', async () => {
  await db.pool.query("insert into sellers (code, display_name, went_live_on) values ('SB-0000-0001', 'Real seller', '2026-11-09')");
  const state = async () => (await db.pool.query(
    `select s.code, count(o.order_id) as orders, sum(o.order_value) as value,
       (select count(*) from shipments x where x.seller_id = s.id) as shipments,
       (select count(*) from pnl_weekly p where p.seller_id = s.id) as weeks
     from sellers s left join orders o on o.seller_id = s.id group by s.id order by s.code`)).rows;
  const before = await state();
  expect(before).toHaveLength(3);
  await seed(db.database);
  expect(await state()).toEqual(before);
});
