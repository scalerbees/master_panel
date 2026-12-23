// Shopify orders, items and product costs (S01 to S13). Raw first (B07), safe to run twice (B08).
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { decryptSecret, encryptSecret, shopifySecretOf, shopifyTokenOf } from '../auth/secrets.ts';
import type { Transport } from '../connectors/http.ts';
import { parseShopifyOrder } from '../connectors/shopify-orders.ts';
import {
  type OrderWindow, requestShopifyToken, SHOPIFY_API_VERSION, shopifyConnector, type ShopifyOrder,
} from '../connectors/shopify.ts';
import { asJob } from '../data/seller-scope.ts';
import type { Database } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { rateOn, unitCostToSave } from '../engine/rates.ts';
import { payloadHash } from './raw.ts';
import { JobError, type RunCounts } from './runs.ts';

const HOUR = 3_600_000;

/** The token to use now. A saved one is used while it has more than an hour left (B20). */
export async function shopifyAccess(database: Database, transport: Transport, sellerId: number, fresh = false) {
  const [found] = await asJob(sellerId, (tx) => tx.select({
    store: t.sellers.shopify_store, kind: t.connections.kind, client_id: t.connections.client_id,
    secret: t.connections.secret_encrypted, token: t.connections.access_token_encrypted, expires_at: t.connections.access_token_expires_at,
  }).from(t.sellers).leftJoin(t.connections, and(eq(t.connections.seller_id, t.sellers.id), eq(t.connections.system, 'shopify')))
    .where(eq(t.sellers.id, sellerId)), database);
  if (!found?.store || !found.secret) throw new JobError('Shopify is not connected yet.');
  const secret = decryptSecret(found.secret, shopifySecretOf(sellerId));
  if (found.kind === 'existing_token') return { store: found.store, accessToken: secret };
  if (!fresh && found.token && found.expires_at && found.expires_at.getTime() - Date.now() > HOUR) {
    return { store: found.store, accessToken: decryptSecret(found.token, shopifyTokenOf(sellerId)) };
  }
  const update = (values: Partial<typeof t.connections.$inferInsert>) => asJob(sellerId, (tx) => tx.update(t.connections).set(values)
    .where(and(eq(t.connections.seller_id, sellerId), eq(t.connections.system, 'shopify'))), database);
  try {
    const token = await requestShopifyToken(transport, found.store, found.client_id ?? '', secret);
    await update({ access_token_encrypted: encryptSecret(token.access_token, shopifyTokenOf(sellerId)), access_token_expires_at: token.expires_at });
    return { store: found.store, accessToken: token.access_token };
  } catch (error) {
    await update({ status: 'failed', last_error: (error as Error).message, last_checked_at: new Date() });
    throw error;
  }
}

/** Saves one page of orders: the raw copies, then the orders, then their items. */
export async function saveOrders(database: Database, sellerId: number, runId: number | null, payloads: ShopifyOrder[]): Promise<RunCounts> {
  if (payloads.length === 0) return { rows_read: 0, rows_changed: 0 };
  return asJob(sellerId, async (tx) => {
    const ids = payloads.map((payload) => payload.id);
    const newest = await tx.selectDistinctOn([t.rawShopifyOrders.order_id], { order_id: t.rawShopifyOrders.order_id, hash: t.rawShopifyOrders.payload_hash })
      .from(t.rawShopifyOrders).where(and(eq(t.rawShopifyOrders.seller_id, sellerId), inArray(t.rawShopifyOrders.order_id, ids)))
      .orderBy(t.rawShopifyOrders.order_id, desc(t.rawShopifyOrders.pulled_at), desc(t.rawShopifyOrders.id));
    const known = new Map(newest.map((row) => [row.order_id, row.hash]));
    // Only an order that differs from its newest copy is saved again (B29).
    const changed = payloads.map((payload) => ({ payload, hash: payloadHash(payload) })).filter(({ payload, hash }) => known.get(payload.id) !== hash);
    if (changed.length === 0) return { rows_read: payloads.length, rows_changed: 0 };
    await tx.insert(t.rawShopifyOrders).values(changed.map(({ payload, hash }) => ({
      seller_id: sellerId, order_id: payload.id, api_version: SHOPIFY_API_VERSION, payload, payload_hash: hash, sync_run_id: runId })));

    const parsed = changed.map(({ payload }) => parseShopifyOrder(payload));
    const fresh = (column: string) => sql.raw(`excluded.${column}`);
    await tx.insert(t.orders).values(parsed.map(({ order }) => ({ ...order, seller_id: sellerId }))).onConflictDoUpdate({
      target: [t.orders.seller_id, t.orders.order_id],
      set: Object.fromEntries(['updated_at', 'cancelled_at', 'cancel_reason', 'is_test', 'order_value', 'current_total', 'refunded_total', 'discount',
        'shipping_charged', 'tax', 'payment_mode', 'financial_status', 'pincode', 'city', 'state', 'sales_channel', 'utm', 'tags'].map((name) => [name, fresh(name)])),
    });

    const missing = (await tx.select().from(t.globalSettings).where(eq(t.globalSettings.setting, 'missing_cost_pct')));
    const pct = rateOn(missing, new Date().toISOString().slice(0, 10));
    const items = parsed.flatMap((order) => order.items).map(({ shopify_cost, ...item }) => ({
      ...item, seller_id: sellerId, ...unitCostToSave(shopify_cost, item.discounted_price, pct) }));
    if (items.length > 0) {
      // The unit cost is left out of the update: the first one saved stays (B09).
      await tx.insert(t.orderItems).values(items).onConflictDoUpdate({
        target: [t.orderItems.seller_id, t.orderItems.line_item_id],
        set: Object.fromEntries(['variant_id', 'sku', 'title', 'quantity', 'selling_price', 'discounted_price'].map((name) => [name, fresh(name)])),
      });
    }
    return { rows_read: payloads.length, rows_changed: changed.length };
  }, database);
}

export async function pullOrders(database: Database, transport: Transport, sellerId: number, runId: number, window: OrderWindow): Promise<RunCounts> {
  const access = await shopifyAccess(database, transport, sellerId);
  const counts = { rows_read: 0, rows_changed: 0 };
  for await (const page of shopifyConnector({ transport, ...access }).orders(window)) {
    const saved = await saveOrders(database, sellerId, runId, page);
    counts.rows_read += saved.rows_read;
    counts.rows_changed += saved.rows_changed;
  }
  return counts;
}

/** Saves a new row for each variant whose cost changed (Q25). */
export async function pullCosts(database: Database, transport: Transport, sellerId: number): Promise<RunCounts> {
  const access = await shopifyAccess(database, transport, sellerId);
  const counts = { rows_read: 0, rows_changed: 0 };
  const captured_at = new Date();
  for await (const page of shopifyConnector({ transport, ...access }).variantCosts()) {
    if (page.length === 0) continue;
    counts.rows_changed += await asJob(sellerId, async (tx) => {
      const newest = await tx.selectDistinctOn([t.variantCosts.variant_id], { variant_id: t.variantCosts.variant_id, unit_cost: t.variantCosts.unit_cost })
        .from(t.variantCosts).where(and(eq(t.variantCosts.seller_id, sellerId), inArray(t.variantCosts.variant_id, page.map((cost) => cost.variant_id))))
        .orderBy(t.variantCosts.variant_id, desc(t.variantCosts.captured_at));
      const known = new Map(newest.map((row) => [row.variant_id, row.unit_cost]));
      const changed = page.filter(({ variant_id, unit_cost }) => {
        const before = known.get(variant_id);
        return before === undefined || (before === null) !== (unit_cost === null) || Number(before) !== Number(unit_cost);
      });
      if (changed.length > 0) await tx.insert(t.variantCosts).values(changed.map((cost) => ({ ...cost, seller_id: sellerId, captured_at })));
      return changed.length;
    }, database);
    counts.rows_read += page.length;
  }
  return counts;
}
