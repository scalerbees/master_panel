// What a seller's pages read: saved results only (B06), always for one seller (B05).
import { and, asc, between, desc, eq, inArray, lte, max } from 'drizzle-orm';
import { getDatabase } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { asSeller } from './seller-scope.ts';

export interface SellerCard { code: string; display_name: string; went_live_on: string; picture: string | null }

const FULL_REFRESH = ['full_refresh', 'backfill', 'week_close', 'month_close', 'sample_data'];

export const pictureUrl = (bytes: Buffer | null, type: string | null) => (bytes && type ? `data:${type};base64,${bytes.toString('base64')}` : null);

/**
 * The seller's name and the time shown at the top: the last full refresh, or on Home the last light pull too (B38).
 * When one source has failed since, it is the time of the source that is furthest behind.
 */
export function readSeller(sellerId: number, page: 'home' | 'other') {
  return asSeller(sellerId, async (tx) => {
    const [seller] = await tx.select({
      code: t.sellers.code, display_name: t.sellers.display_name, went_live_on: t.sellers.went_live_on,
      picture: t.sellers.profile_picture, picture_type: t.sellers.profile_picture_type,
    }).from(t.sellers).where(eq(t.sellers.id, sellerId));
    const runs = await tx.select({ finished_at: max(t.syncRuns.finished_at) }).from(t.syncRuns)
      .where(and(eq(t.syncRuns.seller_id, sellerId), eq(t.syncRuns.status, 'succeeded'),
        inArray(t.syncRuns.job, page === 'home' ? [...FULL_REFRESH, 'light_pull'] : FULL_REFRESH)))
      .groupBy(t.syncRuns.source);
    if (!seller) throw new Error('This seller does not exist.');
    const { picture, picture_type, ...card } = seller;
    const updated_at = runs.reduce<Date | null>((oldest, { finished_at }) => (finished_at && (!oldest || finished_at < oldest) ? finished_at : oldest), null);
    return { seller: { ...card, picture: pictureUrl(picture, picture_type) } as SellerCard, updated_at };
  });
}

export function readDays(sellerId: number, first: string, last: string) {
  return asSeller(sellerId, (tx) => tx.select({
    date: t.dailyMetrics.date, orders: t.dailyMetrics.orders, gross_revenue: t.dailyMetrics.gross_revenue,
    ad_spend_ex_gst: t.dailyMetrics.ad_spend_ex_gst, ad_spend_incl_gst: t.dailyMetrics.ad_spend_incl_gst,
  }).from(t.dailyMetrics).where(and(eq(t.dailyMetrics.seller_id, sellerId), between(t.dailyMetrics.date, first, last)))
    .orderBy(asc(t.dailyMetrics.date)));
}

export type PeriodKind = 'weekly' | 'monthly';
export type SavedPeriod = Awaited<ReturnType<typeof readPeriods>>[number];

/** The newest saved result of each week or month, newest first. */
export function readPeriods(sellerId: number, kind: PeriodKind, limit?: number) {
  return asSeller(sellerId, async (tx) => {
    const table = kind === 'weekly' ? t.pnlWeekly : t.pnlMonthly;
    const start = kind === 'weekly' ? t.pnlWeekly.week_start : t.pnlMonthly.month_start;
    const query = tx.select({
      start, is_predicted: table.is_predicted, settles_on: table.settles_on, in_transit_count: table.in_transit_count,
      ...(kind === 'weekly' ? { predicted_rto_pct: t.pnlWeekly.predicted_rto_pct } : {}),
      total_orders: table.total_orders, cancelled_orders: table.cancelled_orders, awaiting_awb: table.awaiting_awb,
      awb_generated_orders: table.awb_generated_orders, in_transit_orders: table.in_transit_orders,
      delivered_orders: table.delivered_orders, rto_orders: table.rto_orders, lost_orders: table.lost_orders,
      rto_pct: table.rto_pct, delivered_pct: table.delivered_pct, gross_revenue: table.gross_revenue,
      total_sales: table.total_sales, shipping_charge: table.shipping_charge, shipping_adjusted: table.shipping_adjusted,
      marketing_spend: table.marketing_spend, meta_spend: table.meta_spend, google_spend: table.google_spend,
      scalerbees_fees: table.scalerbees_fees, net_sum_a: table.net_sum_a, product_cost_b: table.product_cost_b,
      net_profit: table.net_profit,
    }).from(table).where(and(eq(table.seller_id, sellerId), eq(table.is_newest, true))).orderBy(desc(start));
    const rows = await (limit ? query.limit(limit) : query);
    return rows.map((row) => ({ ...row, predicted_rto_pct: row.predicted_rto_pct ?? null }));
  });
}

/** The GST rate in force on a day. One value for all sellers (SPEC.md section 13). */
export async function readGstRate(day: string): Promise<string> {
  const [row] = await getDatabase().select({ value: t.globalSettings.value }).from(t.globalSettings)
    .where(and(eq(t.globalSettings.setting, 'gst_rate'), lte(t.globalSettings.starts_on, day)))
    .orderBy(desc(t.globalSettings.starts_on)).limit(1);
  if (!row) throw new Error('The GST rate is not set.');
  return row.value;
}

/** Every export is kept in the exports list and in the audit log (A4). */
export function recordExport(sellerId: number, by: { user_id: number; name: string; role: string; view_as: number | null }, file: {
  period_type: PeriodKind; period_from: string | null; period_to: string | null; format: string; file_name: string; rows_written: number;
}, sellerCode: string) {
  return asSeller(sellerId, async (tx) => {
    await tx.insert(t.exportsTable).values({ user_id: by.user_id, seller_id: sellerId, ...file });
    await tx.insert(t.auditLog).values({
      user_id: by.user_id, user_name: by.name, role: by.role, action: 'export', seller_id: sellerId, seller_code: sellerCode, in_view_as: by.view_as !== null, detail: file,
    });
  });
}
