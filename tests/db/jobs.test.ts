// The scheduled jobs, with made-up answers in the shape of Shopify's and Meta's. No live system is called.
import { readFileSync } from 'node:fs';
import { and, eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { encryptSecret, shopifySecretOf } from '../../src/auth/secrets.ts';
import { assertReadOnly, type SourceReply, type SourceRequest, type Transport } from '../../src/connectors/http.ts';
import * as t from '../../src/db/schema.ts';
import { OAKLINE, seed } from '../../src/db/seed/seed.ts';
import { recalculate } from '../../src/jobs/recalculate.ts';
import { runJob } from '../../src/jobs/refresh.ts';
import { tick } from '../../src/jobs/tick.ts';
import { temporaryDatabase } from './temporary-database.ts';

const db = temporaryDatabase();
const AS_OF = new Date('2026-12-23T14:00:00+05:30');
const idOf = async (code: string) => (await db.database.select({ id: t.sellers.id }).from(t.sellers).where(eq(t.sellers.code, code)))[0].id;

process.env.SECRETS_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
process.env.SESSION_SECRET ??= Buffer.alloc(32, 8).toString('base64');
process.env.META_ACCESS_TOKEN = 'META-TOKEN';
beforeAll(async () => { await seed(db.database); });

describe('recalculation', () => {
  it('section 15.2: writes the expected P&L of every week, from the stored orders alone', async () => {
    const id = await idOf(OAKLINE);
    await db.database.delete(t.pnlWeekly).where(eq(t.pnlWeekly.seller_id, id));
    await db.database.delete(t.dailyMetrics).where(eq(t.dailyMetrics.seller_id, id));
    await recalculate(db.database, id, null, AS_OF);
    const fixture = JSON.parse(readFileSync('docs/fixtures/pnl_fixtures.json', 'utf8'));
    for (const week of fixture.weeks) {
      const [row] = await db.database.select().from(t.pnlWeekly)
        .where(and(eq(t.pnlWeekly.seller_id, id), eq(t.pnlWeekly.week_start, week.week_start), eq(t.pnlWeekly.is_newest, true)));
      for (const [key, value] of Object.entries(week.expected)) {
        if (key in row) expect([week.label, key, Number(row[key as keyof typeof row])]).toEqual([week.label, key, value]);
      }
    }
    // The home page numbers are the same as the ones the sample was made with.
    const days = await db.database.select().from(t.dailyMetrics).where(eq(t.dailyMetrics.seller_id, id));
    for (const day of fixture.daily) {
      const row = days.find((one) => one.date === day.date)!;
      expect([day.date, Number(row.gross_revenue), row.orders]).toEqual([day.date, day.gross_revenue, day.orders_not_cancelled]);
    }
  });

  it('B11, P16: a second run changes no number and keeps one newest row per period', async () => {
    const id = await idOf(OAKLINE);
    const numbers = async () => (await db.pool.query(`select week_start, net_profit, total_sales, rto_orders from pnl_weekly where seller_id = $1 and is_newest order by 1`, [id])).rows;
    const before = await numbers();
    await recalculate(db.database, id, null, AS_OF);
    expect(await numbers()).toEqual(before);
    const { rows } = await db.pool.query('select count(*)::int as facts from order_facts where seller_id = $1', [id]);
    expect(rows[0].facts).toBeGreaterThan(0);
  });
});

const money = (amount: string) => ({ shopMoney: { amount, currencyCode: 'INR' } });
const order = (number: number, created: string, changes: Record<string, unknown> = {}, cost: string | null = '200.00') => ({
  id: `gid://shopify/Order/${number}`, legacyResourceId: String(number), name: `#${number}`, createdAt: created, updatedAt: created,
  cancelledAt: null, cancelReason: null, test: false, totalPriceSet: money('1000.00'), currentTotalPriceSet: money('1000.00'), totalRefundedSet: money('0.00'),
  totalDiscountsSet: money('0.00'), totalShippingPriceSet: money('0.00'), totalTaxSet: money('0.00'), paymentGatewayNames: ['Cash on Delivery (COD)'],
  displayFinancialStatus: 'PENDING', shippingAddress: { zip: '560001', city: 'Bengaluru', province: 'Karnataka', provinceCode: 'KA' }, sourceName: 'web', tags: [],
  customerJourneySummary: { ready: true, lastVisit: null },
  lineItems: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [{ id: `gid://shopify/LineItem/${number}`, sku: 'A', title: 'Lamp', quantity: 1,
    originalUnitPriceSet: money('1000.00'), discountedUnitPriceAfterAllDiscountsSet: money('900.00'),
    variant: { id: 'gid://shopify/ProductVariant/1', inventoryItem: { id: 'x', unitCost: cost === null ? null : { amount: cost, currencyCode: 'INR' } } } }] },
  ...changes,
});

function shop() {
  const state = { orders: [] as ReturnType<typeof order>[], spend: '500.00', variantCost: '200.00', metaDown: false, requests: [] as SourceRequest[] };
  const ok = (body: unknown): SourceReply => ({ status: 200, body });
  const none = { hasNextPage: false, endCursor: null };
  const transport: Transport = async (request) => {
    assertReadOnly(request);
    state.requests.push(structuredClone(request));
    if (request.source === 'meta') {
      if (state.metaDown) return { status: 400, body: { error: { message: 'no access', code: 200 } } };
      const { until } = JSON.parse(new URLSearchParams(request.path.split('?')[1]).get('time_range')!);
      return ok({ data: [{ date_start: until, date_stop: until, spend: state.spend, account_currency: 'INR' }] });
    }
    if (request.form) return ok({ access_token: 'SHOP-TOKEN', scope: 'read_orders', expires_in: 86399 });
    const { query } = request.json as { query: string };
    if (query.includes('PanelVariantCosts')) return ok({ data: { productVariants: { pageInfo: none, nodes: [{ id: 'gid://shopify/ProductVariant/1', inventoryItem: { unitCost: { amount: state.variantCost, currencyCode: 'INR' } } }] } } });
    return ok({ data: { orders: { pageInfo: none, nodes: structuredClone(state.orders) } } });
  };
  return { state, transport };
}

async function addSeller(code: string, status = 'live'): Promise<number> {
  const [{ id }] = await db.database.insert(t.sellers).values({
    code, display_name: code, went_live_on: '2026-12-09', store_created_on: '2026-12-01', shopify_store: `${code.toLowerCase()}.myshopify.com`, status }).returning({ id: t.sellers.id });
  await db.database.insert(t.sellerSettings).values([
    { seller_id: id, setting: 'flat_shipping_fee', starts_on: '2026-12-09', value: '90' }, { seller_id: id, setting: 'commission_rate', starts_on: '2026-12-09', value: '0.03' }]);
  await db.database.insert(t.adAccounts).values({ seller_id: id, platform: 'meta', account_id: `12345${id}` });
  await db.database.insert(t.connections).values({ system: 'shopify', seller_id: id, kind: 'client_credentials', client_id: 'CID', status: 'connected', secret_encrypted: encryptSecret('SHOP-SECRET', shopifySecretOf(id)) });
  return id;
}

describe('pulling Shopify and Meta', () => {
  let id: number;
  const live = shop();
  const tools = () => ({ database: db.database, transport: live.transport, now: () => AS_OF });
  const rows = async () => (await db.pool.query(`select
    (select count(*) from orders where seller_id = $1)::int as orders, (select count(*) from order_items where seller_id = $1)::int as items,
    (select count(*) from raw_shopify_orders where seller_id = $1)::int as raw, (select count(*) from raw_ad_insights where seller_id = $1)::int as raw_spend,
    (select sum(spend_ex_gst) from ad_spend_daily where seller_id = $1) as spend`, [id])).rows[0];

  beforeAll(async () => {
    id = await addSeller('SB-AAAA-1111');
    // One order late on Tuesday the 8th in India, before the went-live date but inside its week.
    live.state.orders = [order(1, '2026-12-08T18:00:00Z'), order(2, '2026-12-15T05:00:00Z', { paymentGatewayNames: ['razorpay'] }, null), order(3, '2026-12-23T05:00:00Z', { test: true })];
  });

  it('B30: the first pull reads by created date from the day the store was created', async () => {
    expect(await runJob(tools(), id, 'full_refresh', 'schedule')).toBe(true);
    const asked = live.state.requests.find((request) => (request.json as { query?: string })?.query?.includes('PanelOrders'))!.json as { variables: { filter: string } };
    expect(asked.variables.filter).toContain('created_at');
    expect(asked.variables.filter).toContain('2026-11-30T18:30:00');
    expect(await rows()).toMatchObject({ orders: 3, items: 3, raw: 3, raw_spend: 1, spend: '500.00' });
    const items = (await db.pool.query('select unit_cost, cost_source from order_items where seller_id = $1 order by order_id', [id])).rows;
    // B27: with no cost in Shopify, 25% of the price after discounts.
    expect(items[1]).toEqual({ unit_cost: '225.00', cost_source: 'estimated' });
    const modes = (await db.pool.query('select payment_mode from orders where seller_id = $1 order by order_id', [id])).rows.map((row) => row.payment_mode);
    expect(modes).toEqual(['cod', 'prepaid', 'cod']);
  });

  it('B08, B29: the same pull again changes nothing', async () => {
    const before = await rows();
    live.state.requests = [];
    await runJob(tools(), id, 'full_refresh', 'schedule');
    expect(await rows()).toEqual(before);
    const orders = live.state.requests.find((request) => (request.json as { query?: string })?.query?.includes('PanelOrders'))!.json as { variables: { filter: string } };
    expect(orders.variables.filter).toContain('updated_at');
    // B20: the saved token is still good, so no new one is asked for.
    expect(live.state.requests.some((request) => request.form)).toBe(false);
  });

  it('B09: a later cancellation is taken over, a later cost is not', async () => {
    live.state.orders = [order(1, '2026-12-08T18:00:00Z', { cancelledAt: '2026-12-10T05:00:00Z', cancelReason: 'CUSTOMER', updatedAt: '2026-12-10T05:00:00Z' }, '999.00')];
    await runJob(tools(), id, 'full_refresh', 'schedule');
    const { rows: [saved] } = await db.pool.query(`select o.cancelled_at is not null as cancelled, i.unit_cost from orders o join order_items i using (seller_id, order_id) where o.seller_id = $1 and o.name = '#1'`, [id]);
    expect(saved).toEqual({ cancelled: true, unit_cost: '200.00' });
  });

  it('B21: the P&L starts in the week of the went-live date, and that whole week can be calculated', async () => {
    const { rows: weeks } = await db.pool.query('select week_start::text, total_orders, cancelled_orders from pnl_weekly where seller_id = $1 and is_newest order by 1', [id]);
    expect(weeks).toEqual([{ week_start: '2026-12-07', total_orders: 1, cancelled_orders: 1 }, { week_start: '2026-12-14', total_orders: 1, cancelled_orders: 1 }]);
  });

  it('one source failing is logged and does not stop the other', async () => {
    live.state.metaDown = true;
    live.state.orders = [order(4, '2026-12-22T05:00:00Z')];
    expect(await runJob(tools(), id, 'full_refresh', 'schedule')).toBe(false);
    live.state.metaDown = false;
    const { rows: runs } = await db.pool.query('select source, status, error from sync_runs where seller_id = $1 order by id desc limit 3', [id]);
    expect(runs.map((run) => [run.source, run.status])).toEqual([[null, 'succeeded'], ['meta', 'failed'], ['shopify', 'succeeded']]);
    expect((await rows()).orders).toBe(4);
  });

  it('Q25: a product cost is saved again only when it changes', async () => {
    const count = async () => (await db.pool.query('select count(*)::int as n from variant_costs where seller_id = $1', [id])).rows[0].n;
    await runJob(tools(), id, 'product_costs', 'schedule');
    await runJob(tools(), id, 'product_costs', 'schedule');
    expect(await count()).toBe(1);
    live.state.variantCost = '210.00';
    await runJob(tools(), id, 'product_costs', 'schedule');
    expect(await count()).toBe(2);
  });

  it('F09: the light pull moves the home page numbers and leaves the P&L alone', async () => {
    const pnl = async () => (await db.pool.query('select count(*)::int as n from pnl_weekly where seller_id = $1', [id])).rows[0].n;
    const before = await pnl();
    live.state.orders = [order(5, '2026-12-23T06:00:00Z')];
    await runJob(tools(), id, 'light_pull', 'schedule');
    const { rows: [today] } = await db.pool.query(`select orders, gross_revenue from daily_metrics where seller_id = $1 and date = '2026-12-23'`, [id]);
    expect(today).toEqual({ orders: 1, gross_revenue: '1000.00' });
    expect(await pnl()).toBe(before);
  });

  it('B13: no key or token is in the log, the runs or the raw copies', async () => {
    const { rows: found } = await db.pool.query(`select coalesce(string_agg(coalesce(error, ''), ' '), '') || coalesce((select string_agg(payload::text, ' ') from raw_shopify_orders), '')
      || coalesce((select string_agg(encode(secret_encrypted, 'escape') || encode(access_token_encrypted, 'escape'), ' ') from connections), '') as text from sync_runs`);
    for (const secret of ['META-TOKEN', 'SHOP-SECRET', 'SHOP-TOKEN']) expect(found[0].text).not.toContain(secret);
  });
});

describe('the worker', () => {
  it('runs an asked-for first pull once, then what is due, and nothing the second time', async () => {
    const live = shop();
    await db.pool.query("update sellers set status = 'setup' where code <> 'SB-BBBB-2222'");
    const id = await addSeller('SB-BBBB-2222');
    await db.database.insert(t.syncRuns).values({ job: 'backfill', seller_id: id, trigger: 'onboarding', status: 'queued' });
    const now = new Date();
    const tools = { database: db.database, transport: live.transport, now: () => now };
    const first = await tick(tools);
    expect(first.failed).toBe(0);
    const { rows } = await db.pool.query('select distinct job, trigger from sync_runs where seller_id = $1', [id]);
    expect(rows).toContainEqual({ job: 'backfill', trigger: 'onboarding' });
    // The first pull already did the work of a full refresh.
    expect(rows.map((row) => row.job)).not.toContain('full_refresh');
    expect(await tick(tools)).toEqual({ jobs: 0, failed: 0 });
    expect((await db.pool.query("select 1 from sync_runs where status in ('queued', 'running')")).rowCount).toBe(0);
  });
});
