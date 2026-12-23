// Check access and Check connection: the only two places where a person's click reaches a source (B06).
import { and, eq } from 'drizzle-orm';
import { liveTransport, SourceError, type Transport } from '../connectors/http.ts';
import { metaConnector } from '../connectors/meta.ts';
import { missingPermissions, shopifyConnector } from '../connectors/shopify.ts';
import { type Database, getDatabase } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { istDay } from '../engine/periods.ts';
import { metaToken } from './pull-meta.ts';
import { shopifyAccess } from './pull-shopify.ts';
import { JobError } from './runs.ts';

const words = (error: unknown) => (error instanceof SourceError || error instanceof JobError ? error.message : 'Something unexpected went wrong.');

/** Tests that our Meta token can read each of the seller's ad accounts. */
export async function checkAdAccess(sellerId: number, database: Database = getDatabase(), transport: Transport = liveTransport()): Promise<void> {
  const accounts = await database.select().from(t.adAccounts)
    .where(and(eq(t.adAccounts.seller_id, sellerId), eq(t.adAccounts.platform, 'meta'), eq(t.adAccounts.is_active, true)));
  const accessToken = metaToken();
  await Promise.all(accounts.map(async ({ account_id }) => {
    let result: Partial<typeof t.adAccounts.$inferInsert>;
    try {
      const account = await metaConnector({ transport, accountId: account_id, accessToken }).account();
      result = { access_result: 'can_read', access_error: null, currency: account.currency, time_zone: account.timezone_name };
    } catch (error) {
      result = { access_result: 'no_access', access_error: words(error) };
    }
    await database.update(t.adAccounts).set({ ...result, access_checked_at: new Date() })
      .where(and(eq(t.adAccounts.seller_id, sellerId), eq(t.adAccounts.platform, 'meta'), eq(t.adAccounts.account_id, account_id)));
  }));
}

/** Asks Shopify for a new token, reads the shop, and saves what it may read. */
export async function checkShopify(sellerId: number, database: Database = getDatabase(), transport: Transport = liveTransport()): Promise<void> {
  const save = (values: Partial<typeof t.connections.$inferInsert>) => database.update(t.connections).set({ ...values, last_checked_at: new Date() })
    .where(and(eq(t.connections.seller_id, sellerId), eq(t.connections.system, 'shopify')));
  try {
    const access = await shopifyAccess(database, transport, sellerId, true);
    const shop = await shopifyConnector({ transport, ...access }).shop();
    const missing = missingPermissions(shop.permissions);
    await save({ permissions: shop.permissions, status: missing.length > 0 ? 'failed' : 'connected',
      last_error: missing.length > 0 ? `The app is missing ${missing.length === 1 ? 'a permission' : 'permissions'}: ${missing.join(', ')}.` : null });
    await database.update(t.sellers).set({ store_created_on: istDay(shop.created_at) }).where(eq(t.sellers.id, sellerId));
  } catch (error) {
    await save({ status: 'failed', last_error: words(error) });
  }
}
