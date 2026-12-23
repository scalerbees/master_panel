// What the Master panel reads: every seller at once. Only pages behind requireTeam may use this file.
import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import { type Database, getDatabase } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { addDays, istDay, nextMonth } from '../engine/periods.ts';
import { rateOn } from '../engine/rates.ts';
import { type Health, type HealthFacts, healthOf } from '../lib/health.ts';
import type { PeriodKind } from './seller-pages.ts';

export function listSellers(database: Database = getDatabase()) {
  return database.select({ code: t.sellers.code, display_name: t.sellers.display_name, went_live_on: t.sellers.went_live_on, status: t.sellers.status })
    .from(t.sellers).where(ne(t.sellers.status, 'closed')).orderBy(asc(sql`lower(${t.sellers.display_name})`));
}

export async function readSetting(name: 'predicted_weeks' | 'month_settle_day' | 'gst_rate', day: string, database: Database = getDatabase()): Promise<string> {
  return rateOn(await database.select().from(t.globalSettings).where(eq(t.globalSettings.setting, name)), day);
}

/** The facts behind each seller's data-health note, for the period from first to last. */
export async function readHealth(now: Date, first: string, last: string, database: Database = getDatabase()): Promise<Map<number, Health>> {
  const sellers = await database.select({ id: t.sellers.id, status: t.sellers.status, code: t.sellers.aishyp_customer_code }).from(t.sellers);
  // The newest run of each source. A source that is running keeps the note of its last result.
  const runs = await database.selectDistinctOn([t.syncRuns.seller_id, t.syncRuns.source, sql`${t.syncRuns.job} = 'product_costs'`], {
    seller_id: t.syncRuns.seller_id, source: t.syncRuns.source, job: t.syncRuns.job, status: t.syncRuns.status, finished_at: t.syncRuns.finished_at, error: t.syncRuns.error,
  }).from(t.syncRuns).where(inArray(t.syncRuns.status, ['succeeded', 'failed']))
    .orderBy(t.syncRuns.seller_id, t.syncRuns.source, sql`${t.syncRuns.job} = 'product_costs'`, desc(t.syncRuns.started_at), desc(t.syncRuns.id));
  const good = await database.select({ seller_id: t.syncRuns.seller_id, source: t.syncRuns.source, costs: sql<boolean>`${t.syncRuns.job} = 'product_costs'`,
    at: sql<string>`max(${t.syncRuns.finished_at})` }).from(t.syncRuns)
    .where(and(eq(t.syncRuns.status, 'succeeded'), ne(t.syncRuns.job, 'light_pull')))
    .groupBy(t.syncRuns.seller_id, t.syncRuns.source, sql`${t.syncRuns.job} = 'product_costs'`);
  const waiting = await database.selectDistinct({ seller_id: t.syncRuns.seller_id }).from(t.syncRuns)
    .where(and(inArray(t.syncRuns.status, ['queued', 'running']), inArray(t.syncRuns.job, ['backfill', 'full_refresh'])));
  const shopify = await database.select({ seller_id: t.connections.seller_id, status: t.connections.status }).from(t.connections).where(eq(t.connections.system, 'shopify'));
  const noCost = await database.select({ seller_id: t.orderItems.seller_id, n: sql<number>`count(distinct coalesce(${t.orderItems.variant_id}, ${t.orderItems.title}))::int` })
    .from(t.orderItems).innerJoin(t.orders, and(eq(t.orders.seller_id, t.orderItems.seller_id), eq(t.orders.order_id, t.orderItems.order_id)))
    .where(and(eq(t.orderItems.cost_source, 'estimated'), eq(t.orders.is_test, false), sql`${t.orders.ist_date} between ${first} and ${last}`))
    .groupBy(t.orderItems.seller_id);
  const ledger = await database.selectDistinct({ seller_id: t.shippingLedger.seller_id }).from(t.shippingLedger)
    .innerJoin(t.orders, and(eq(t.orders.seller_id, t.shippingLedger.seller_id), eq(t.orders.order_id, t.shippingLedger.order_id)))
    .where(sql`${t.orders.ist_date} between ${first} and ${last}`);
  const unmapped = await database.selectDistinct({ seller_id: t.shipments.seller_id, status: t.shipments.source_status }).from(t.shipments)
    .leftJoin(t.aishypStatusMap, eq(t.aishypStatusMap.source_status, t.shipments.source_status))
    .where(and(isNotNull(t.shipments.source_status), isNull(t.aishypStatusMap.source_status)));

  return new Map(sellers.map(({ id, status, code }) => {
    const mine = <Row extends { seller_id: number | null }>(rows: Row[]) => rows.filter((row) => row.seller_id === id);
    const facts: HealthFacts = {
      now, setup_finished: status !== 'setup', waiting: mine(waiting).length > 0, sample: mine(runs).some((run) => run.job === 'sample_data'),
      shopify: mine(shopify)[0]?.status ?? null,
      failed: mine(runs).filter((run) => run.status === 'failed').map((run) => ({ source: run.source, at: run.finished_at })),
      last_good: Object.fromEntries(mine(good).map((run) => [run.costs ? 'costs' : run.source ?? 'calculation', new Date(run.at)])),
      products_missing_cost: mine(noCost)[0]?.n ?? 0, has_ledger: mine(ledger).length > 0,
      has_aishyp_code: Boolean(code), unmapped: mine(unmapped).map((row) => row.status!), meta_token_expires_on: process.env.META_TOKEN_EXPIRES_ON || null,
    };
    return [id, healthOf(facts)];
  }));
}

export async function readMaster(kind: PeriodKind, start: string, now: Date, database: Database = getDatabase()) {
  const last = kind === 'weekly' ? addDays(start, 6) : addDays(nextMonth(start), -1);
  const table = kind === 'weekly' ? t.pnlWeekly : t.pnlMonthly;
  const starts = kind === 'weekly' ? t.pnlWeekly.week_start : t.pnlMonthly.month_start;
  const [sellers, health, [refreshed]] = await Promise.all([
    database.select({
      id: t.sellers.id, code: t.sellers.code, display_name: t.sellers.display_name, status: t.sellers.status,
      total_orders: table.total_orders, awb: table.awb_generated_orders, delivered: table.delivered_orders, rto: table.rto_orders, rto_pct: table.rto_pct,
      total_sales: table.total_sales, marketing_spend: table.marketing_spend, scalerbees_fees: table.scalerbees_fees, net_profit: table.net_profit,
      is_predicted: table.is_predicted,
    }).from(t.sellers).leftJoin(table, and(eq(table.seller_id, t.sellers.id), eq(table.is_newest, true), eq(starts, start)))
      .where(or(ne(t.sellers.status, 'closed'), isNotNull(table.id)))
      .orderBy(sql`${table.total_sales} desc nulls last`, asc(sql`lower(${t.sellers.display_name})`)),
    readHealth(now, start, last, database),
    database.select({ at: sql<string | null>`max(${t.syncRuns.finished_at})` }).from(t.syncRuns)
      .where(and(eq(t.syncRuns.status, 'succeeded'), isNull(t.syncRuns.source), ne(t.syncRuns.job, 'light_pull'))),
  ]);
  const rows = sellers.map((seller) => ({ ...seller, health: health.get(seller.id)! }));
  return { rows, last, today: istDay(now), updated_at: refreshed.at ? new Date(refreshed.at) : null };
}
export type MasterRow = Awaited<ReturnType<typeof readMaster>>['rows'][number];

/** The Master panel's download is logged like every other export (A4). */
export async function recordTeamExport(by: { user_id: number; name: string; role: string }, file: {
  period_type: PeriodKind; period_from: string; period_to: string; file_name: string; rows_written: number;
}, database: Database = getDatabase()): Promise<void> {
  await database.transaction(async (tx) => {
    await tx.insert(t.exportsTable).values({ user_id: by.user_id, format: 'csv', ...file });
    await tx.insert(t.auditLog).values({ user_id: by.user_id, user_name: by.name, role: by.role, action: 'export', detail: { ...file, all_sellers: true } });
  });
}
