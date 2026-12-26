// One made-up seller for trying out a panel, also the live one. It has details and a login, and no orders.
import { randomInt } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Database } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { addDays } from '../engine/periods.ts';
import { createSeller } from './seller-setup.ts';

/** How the test seller is found again. No other seller is ever read or deleted here. */
export const TEST_STORE = 'scalerbees-panel-test-seller.myshopify.com';
const BY = { user_id: null, name: 'Command line', role: 'admin' as const, view_as: null };
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';

const findIt = async (database: Pick<Database, 'select'>) => (await database.select({ id: t.sellers.id, code: t.sellers.code, name: t.sellers.display_name })
  .from(t.sellers).where(eq(t.sellers.shopify_store, TEST_STORE)))[0];

export async function makeTestSeller(today: string, database: Database): Promise<{ made: boolean; code: string; password: string | null }> {
  const present = await findIt(database);
  if (present) return { made: false, code: present.code, password: null };
  const part = () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
  const password = [part(), part(), part()].join('-');
  const went_live_on = addDays(today, -28);
  const result = await createSeller({
    seller: {
      display_name: 'Test Seller', first_name: 'Test', last_name: 'Seller', email: 'test-seller@example.com', contact_number: '+919876543210',
      whatsapp_number: null, additional_login_number: null, custom_domain: null, description: 'Made-up seller for trying the panel. Delete it before real use.',
      payment_modes: ['online', 'cod'], shopify_store: TEST_STORE, aishyp_customer_code: null, went_live_on,
    },
    billing: { gst_number: '27ABCDE1234F1Z5', company_name: 'Test Seller Private Limited', billing_address: '1 Sample Road', pincode: '400001', city: 'Mumbai', state: 'Maharashtra' },
    ad_accounts: [],
    rates: [{ setting: 'flat_shipping_fee', value: '90.00', starts_on: went_live_on }, { setting: 'commission_rate', value: '0.030000', starts_on: went_live_on }],
    password, sign_in_allowed: true, shopify: { kind: 'client_credentials', client_id: null, secret: null },
  }, BY, database);
  if (!result.ok) throw new Error(Object.values(result.errors).join(' '));
  return { made: true, code: result.code, password };
}

/** Deletes the test seller with its login. The audit log keeps its lines. */
export function deleteTestSeller(database: Database): Promise<{ deleted: boolean; words: string }> {
  return database.transaction(async (tx) => {
    const seller = await findIt(tx);
    if (!seller) return { deleted: false, words: 'There is no test seller in this database. Nothing was deleted.' };
    const [order] = await tx.select({ id: t.orders.order_id }).from(t.orders).where(eq(t.orders.seller_id, seller.id)).limit(1);
    if (order) return { deleted: false, words: `${seller.name} (${seller.code}) has orders, so it is not only a test. Nothing was deleted.` };
    await tx.delete(t.sellers).where(eq(t.sellers.id, seller.id));
    await tx.insert(t.auditLog).values({ user_name: BY.name, role: BY.role, action: 'delete_test_seller', seller_code: seller.code, made_for_seller: true });
    return { deleted: true, words: `Deleted ${seller.name} (${seller.code}) and its login. No other seller was touched.` };
  });
}
