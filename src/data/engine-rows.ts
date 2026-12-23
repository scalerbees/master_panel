// Reads one seller's stored rows in the shape the calculation engine takes. Use it inside asJob.
import { and, asc, between, eq, inArray, sql } from 'drizzle-orm';
import type { Transaction } from '../db/client.ts';
import * as t from '../db/schema.ts';
import type { EngineOrder, SellerRates } from '../engine/aggregate.ts';
import type { AdSpend } from '../engine/inputs.ts';

export async function readOrders(tx: Transaction, sellerId: number, firstDay: string, lastDay: string): Promise<EngineOrder[]> {
  const orders = await tx.select({
    order_id: t.orders.order_id, ist_date: t.orders.ist_date, is_test: t.orders.is_test,
    cancelled_at: t.orders.cancelled_at, order_value: t.orders.order_value,
  }).from(t.orders)
    .where(and(eq(t.orders.seller_id, sellerId), between(t.orders.ist_date, firstDay, lastDay)))
    .orderBy(asc(t.orders.order_id));

  const wanted = tx.select({ id: t.orders.order_id }).from(t.orders)
    .where(and(eq(t.orders.seller_id, sellerId), between(t.orders.ist_date, firstDay, lastDay)));
  const items = await tx.select({
    order_id: t.orderItems.order_id, unit_cost: t.orderItems.unit_cost, quantity: t.orderItems.quantity,
  }).from(t.orderItems).where(and(eq(t.orderItems.seller_id, sellerId), inArray(t.orderItems.order_id, wanted)));
  const shipments = await tx.select({
    order_id: t.shipments.order_id, awb: t.shipments.awb, state: t.shipments.state, created_at: t.shipments.created_at,
  }).from(t.shipments).where(and(eq(t.shipments.seller_id, sellerId), inArray(t.shipments.order_id, wanted)));
  const ledger = await tx.select({
    order_id: t.shippingLedger.order_id, awb: t.shippingLedger.awb, type: t.shippingLedger.type, amount: t.shippingLedger.amount,
  }).from(t.shippingLedger).where(and(eq(t.shippingLedger.seller_id, sellerId), inArray(t.shippingLedger.order_id, wanted)));

  const itemsOf = Map.groupBy(items, (row) => row.order_id);
  const shipmentsOf = Map.groupBy(shipments, (row) => row.order_id);
  const ledgerOf = Map.groupBy(ledger, (row) => row.order_id);
  // The database checks that state and type hold only the values the engine knows.
  return orders.map(({ cancelled_at, ...order }) => ({
    ...order,
    is_cancelled: cancelled_at !== null,
    items: itemsOf.get(order.order_id) ?? [],
    shipments: (shipmentsOf.get(order.order_id) ?? []) as EngineOrder['shipments'],
    ledger: (ledgerOf.get(order.order_id) ?? []) as EngineOrder['ledger'],
  }));
}

export async function readAdSpend(tx: Transaction, sellerId: number, firstDay: string, lastDay: string): Promise<AdSpend> {
  const rows = await tx.select({ platform: t.adSpendDaily.platform, spend: sql<string>`sum(${t.adSpendDaily.spend_ex_gst})` })
    .from(t.adSpendDaily)
    .where(and(eq(t.adSpendDaily.seller_id, sellerId), between(t.adSpendDaily.date, firstDay, lastDay)))
    .groupBy(t.adSpendDaily.platform);
  const of = (platform: string) => rows.find((row) => row.platform === platform)?.spend ?? '0';
  return { meta_spend_ex_gst: of('meta'), google_spend_ex_gst: of('google') };
}

export async function readRates(tx: Transaction, sellerId: number): Promise<SellerRates> {
  const rows = await tx.select().from(t.sellerSettings).where(eq(t.sellerSettings.seller_id, sellerId));
  // The first rate also covers the days before it, so the whole week and month of the went-live date can be calculated (B21).
  const of = (setting: string) => rows.filter((row) => row.setting === setting).sort((a, b) => (a.starts_on < b.starts_on ? -1 : 1))
    .map((row, i) => ({ starts_on: i === 0 ? '2000-01-01' : row.starts_on, value: row.value }));
  return { flat_shipping_fee: of('flat_shipping_fee'), commission_rate: of('commission_rate') };
}
