import { eq, sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { asJob, asSeller } from '../../src/data/seller-scope.ts';
import * as t from '../../src/db/schema.ts';
import { KESAR, OAKLINE, seed } from '../../src/db/seed/seed.ts';
import { temporaryDatabase } from './temporary-database.ts';

const db = temporaryDatabase();
let oakline: number;
let kesar: number;

beforeAll(async () => {
  await seed(db.database);
  const sellers = await db.database.select({ id: t.sellers.id, code: t.sellers.code }).from(t.sellers);
  oakline = sellers.find((seller) => seller.code === OAKLINE)!.id;
  kesar = sellers.find((seller) => seller.code === KESAR)!.id;
});

/** The database's own reason, which Drizzle keeps as the cause. */
const refusal = (work: Promise<unknown>) => work.then(
  () => 'it was allowed',
  (error: Error) => String((error.cause as Error | undefined)?.message ?? error.message),
);

describe('a seller session (B05)', () => {
  it('sees its own rows and none of another seller, even when a query forgets the filter', async () => {
    const seen = await asSeller(kesar, (tx) => tx.selectDistinct({ id: t.dailyMetrics.seller_id }).from(t.dailyMetrics), db.database);
    expect(seen).toEqual([{ id: kesar }]);
    const names = await asSeller(kesar, (tx) => tx.select({ code: t.sellers.code }).from(t.sellers), db.database);
    expect(names).toEqual([{ code: KESAR }]);
  });

  it('gets nothing when it asks for another seller by name', async () => {
    const rows = await asSeller(kesar, (tx) =>
      tx.select().from(t.pnlWeekly).where(eq(t.pnlWeekly.seller_id, oakline)), db.database);
    expect(rows).toEqual([]);
    const own = await asSeller(oakline, (tx) => tx.select().from(t.pnlWeekly), db.database);
    expect(own).toHaveLength(6);
  });

  it.each(['seller_billing', 'seller_settings', 'connections', 'users', 'sessions', 'audit_log', 'orders',
    'shipping_ledger', 'raw_shopify_orders'])('cannot read %s at all', async (table) => {
    const read = asSeller(oakline, (tx) => tx.execute(sql.raw(`select * from ${table}`)), db.database);
    expect(await refusal(read)).toContain('permission denied');
  });

  it('cannot read contact details of its own seller row', async () => {
    const read = asSeller(oakline, (tx) => tx.select({ email: t.sellers.email }).from(t.sellers), db.database);
    expect(await refusal(read)).toContain('permission denied');
  });

  it('cannot change its results, or log an export under another seller', async () => {
    const change = asSeller(oakline, (tx) => tx.update(t.pnlWeekly).set({ net_profit: 1 }), db.database);
    expect(await refusal(change)).toContain('permission denied');
    const row = { period_type: 'weekly', format: 'csv', file_name: 'x.csv', rows_written: 1 };
    const wrong = asSeller(oakline, (tx) => tx.insert(t.exportsTable).values({ ...row, seller_id: kesar }), db.database);
    expect(await refusal(wrong)).toContain('row-level security');
    await asSeller(oakline, (tx) => tx.insert(t.exportsTable).values({ ...row, seller_id: oakline }), db.database);
  });

  it.each([0, -1, 1.5, Number.NaN])('needs a real seller, not %s', async (id) => {
    expect(await refusal(asSeller(id, async () => 'ran', db.database))).toContain('A seller is needed');
  });

  it('leaves nothing behind on the connection', async () => {
    await asSeller(kesar, (tx) => tx.select({ id: t.sellers.id }).from(t.sellers), db.database);
    const { rows } = await db.pool.query('select current_seller_id() as seller, current_user = session_user as own_role');
    expect(rows).toEqual([{ seller: null, own_role: true }]);
  });
});

describe('a job', () => {
  it('cannot write into another seller', async () => {
    const wrong = asJob(kesar, (tx) => tx.insert(t.variantCosts).values({
      seller_id: oakline, variant_id: 'v1', captured_at: new Date(), unit_cost: '10',
    }), db.database);
    expect(await refusal(wrong)).toContain('row-level security');
    const changed = await asJob(kesar, (tx) =>
      tx.update(t.orders).set({ city: 'x' }).where(eq(t.orders.seller_id, oakline)).returning({ id: t.orders.order_id }), db.database);
    expect(changed).toEqual([]);
  });

  it('can add raw rows but never change or delete them', async () => {
    await asJob(kesar, (tx) => tx.insert(t.rawShopifyOrders).values({
      seller_id: kesar, order_id: 'o1', api_version: 'test', payload: { id: 'o1' }, payload_hash: 'h1',
    }), db.database);
    const change = asJob(kesar, (tx) => tx.update(t.rawShopifyOrders).set({ payload_hash: 'h2' }), db.database);
    expect(await refusal(change)).toContain('permission denied');
    expect(await refusal(asJob(kesar, (tx) => tx.delete(t.rawShopifyOrders), db.database))).toContain('permission denied');
  });

  it('cannot overwrite a saved product cost (B09)', async () => {
    const change = asJob(kesar, (tx) => tx.update(t.orderItems).set({ unit_cost: '1' }), db.database);
    expect(await refusal(change)).toContain('B09');
    await asJob(kesar, (tx) => tx.update(t.orderItems).set({ title: 'New title' }), db.database);
  });
});

describe('the tables themselves', () => {
  it('every table with a seller has the one-seller rule switched on', async () => {
    const { rows } = await db.pool.query(
      `select c.relname from pg_class c join pg_attribute a on a.attrelid = c.oid
       where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attname = 'seller_id' and not a.attisdropped
         and not (c.relrowsecurity and exists (
           select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname and p.policyname = 'one_seller'))`);
    expect(rows).toEqual([]);
  });

  it('an item cannot hang on another seller\'s order', async () => {
    const { rows: [order] } = await db.pool.query('select order_id from orders where seller_id = $1 limit 1', [oakline]);
    const insert = db.pool.query(
      `insert into order_items (seller_id, line_item_id, order_id, title, quantity, selling_price, discounted_price, unit_cost, cost_source)
       values ($1, 'x', $2, 'x', 1, 1, 1, 1, 'shopify')`, [kesar, order.order_id]);
    expect(await refusal(insert)).toContain('foreign key');
  });

  it.each([
    ['2026-12-20T18:29:59Z', '2026-12-20', '2026-12-14', '2026-12-01'],
    ['2026-12-20T18:30:00Z', '2026-12-21', '2026-12-21', '2026-12-01'],
    ['2026-12-31T18:30:00Z', '2027-01-01', '2026-12-28', '2027-01-01'],
  ])('cuts days, weeks and months in IST: %s (B03)', async (created, day, week, month) => {
    const { rows } = await db.pool.query(
      `insert into orders (seller_id, order_id, name, created_at, updated_at, order_value)
       values ($1, $2, 'x', $3, $3, 1)
       returning ist_date::text as day, week_start::text as week, month_start::text as month`,
      [kesar, `edge-${created}`, created]);
    expect(rows).toEqual([{ day, week, month }]);
  });

  it('refuses a P&L row that does not add up', async () => {
    const change = db.pool.query('update pnl_weekly set net_profit = net_profit + 1 where seller_id = $1', [oakline]);
    expect(await refusal(change)).toContain('pnl_weekly_rows_add_up');
  });
});
