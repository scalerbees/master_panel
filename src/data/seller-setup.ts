// Seller setup: reading it, saving it and logging every change (SPEC.md section 9; A4, B18). For pages behind requireAdmin only.
import { and, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import { hashPassword } from '../auth/password.ts';
import { encryptSecret, shopifySecretOf } from '../auth/secrets.ts';
import type { SignedIn } from '../auth/sessions.ts';
import { type Database, getDatabase, type Transaction } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { newSellerCode } from '../lib/ids.ts';
import { pictureUrl } from './seller-pages.ts';
import type { FieldErrors, SetupInput } from './setup-form.ts';

/** Who makes the change. A command in the terminal has no user of its own. */
type Admin = Pick<SignedIn, 'name' | 'role' | 'view_as'> & { user_id: number | null };
type Change = { field: string; from: unknown; to: unknown };

const REFRESH_EVERY_MINUTES = 15;

export async function readSetup(code: string, database: Database = getDatabase()) {
  const [seller] = await database.select().from(t.sellers).where(eq(t.sellers.code, code));
  if (!seller) return null;
  const id = seller.id;
  const [[billing], [login], accounts, rates, [shopify], [lastChange]] = await Promise.all([
    database.select().from(t.sellerBilling).where(eq(t.sellerBilling.seller_id, id)),
    database.select({ status: t.users.status, password_set_at: t.users.password_set_at, locked_until: t.users.locked_until, last_login_at: t.users.last_login_at })
      .from(t.users).where(eq(t.users.seller_id, id)),
    database.select().from(t.adAccounts).where(and(eq(t.adAccounts.seller_id, id), eq(t.adAccounts.platform, 'meta'), eq(t.adAccounts.is_active, true))).orderBy(t.adAccounts.account_id),
    database.select({ setting: t.sellerSettings.setting, starts_on: t.sellerSettings.starts_on, value: t.sellerSettings.value, set_at: t.sellerSettings.set_at, set_by: t.users.name })
      .from(t.sellerSettings).leftJoin(t.users, eq(t.users.id, t.sellerSettings.set_by)).where(eq(t.sellerSettings.seller_id, id))
      .orderBy(desc(t.sellerSettings.setting), desc(t.sellerSettings.starts_on)),
    // The secret itself is never read here, only whether there is one (B13).
    database.select({ kind: t.connections.kind, client_id: t.connections.client_id, has_secret: sql<boolean>`${t.connections.secret_encrypted} is not null`,
      secret_saved_at: t.connections.secret_saved_at, permissions: t.connections.permissions, status: t.connections.status,
      last_checked_at: t.connections.last_checked_at, last_error: t.connections.last_error })
      .from(t.connections).where(and(eq(t.connections.seller_id, id), eq(t.connections.system, 'shopify'))),
    database.select({ id: t.auditLog.id, at: t.auditLog.happened_at, by: t.auditLog.user_name }).from(t.auditLog)
      .where(and(eq(t.auditLog.seller_id, id), inArray(t.auditLog.action, ['create_seller', 'change_setup']))).orderBy(desc(t.auditLog.id)).limit(1),
  ]);
  const { profile_picture, profile_picture_type, ...details } = seller;
  return { seller: details, picture: pictureUrl(profile_picture, profile_picture_type), billing, login, accounts, rates, shopify: shopify ?? null, last_change: lastChange ?? null };
}
export type SellerSetup = NonNullable<Awaited<ReturnType<typeof readSetup>>>;

const log = (tx: Transaction, by: Admin, seller: { id: number; code: string }, action: string, detail: unknown) =>
  tx.insert(t.auditLog).values({ user_id: by.user_id, user_name: by.name, role: by.role, action, seller_id: seller.id, seller_code: seller.code,
    made_for_seller: true, in_view_as: by.view_as === seller.id, detail });

const storeTaken = async (tx: Transaction, store: string, except?: number) => (await tx.select({ id: t.sellers.id }).from(t.sellers)
  .where(and(eq(t.sellers.shopify_store, store), except === undefined ? undefined : ne(t.sellers.id, except)))).length > 0;

async function saveShopify(tx: Transaction, sellerId: number, { kind, client_id, secret }: SetupInput['shopify'], storeChanged: boolean): Promise<Change[]> {
  const [before] = await tx.select({ kind: t.connections.kind, client_id: t.connections.client_id }).from(t.connections)
    .where(and(eq(t.connections.seller_id, sellerId), eq(t.connections.system, 'shopify')));
  if (!before && !client_id && !secret) return [];
  const changes: Change[] = [];
  if ((before?.kind ?? null) !== kind) changes.push({ field: 'shopify_connection', from: before?.kind ?? null, to: kind });
  if ((before?.client_id ?? null) !== client_id) changes.push({ field: 'shopify_client_id', from: before?.client_id ?? null, to: client_id });
  if (secret) changes.push({ field: 'shopify_secret', from: null, to: 'replaced' });
  if (changes.length === 0 && !storeChanged) return [];
  const values = {
    kind, client_id, permissions: [], access_token_encrypted: null, access_token_expires_at: null, status: 'not_checked', last_error: null, last_checked_at: null,
    ...(secret ? { secret_encrypted: encryptSecret(secret, shopifySecretOf(sellerId)), secret_saved_at: new Date() }
      // A client secret is not an access token, so a change of kind needs the new key.
      : before && before.kind !== kind ? { secret_encrypted: null, secret_saved_at: null } : {}),
  };
  if (before) await tx.update(t.connections).set(values).where(and(eq(t.connections.seller_id, sellerId), eq(t.connections.system, 'shopify')));
  else await tx.insert(t.connections).values({ system: 'shopify', seller_id: sellerId, ...values });
  return changes;
}

export type SaveResult = { ok: true; code: string; changes: number } | { ok: false; errors: FieldErrors };

export async function createSeller(input: SetupInput, by: Admin, database: Database = getDatabase()): Promise<SaveResult> {
  const password_hash = await hashPassword(input.password!);
  return database.transaction(async (tx): Promise<SaveResult> => {
    if (await storeTaken(tx, input.seller.shopify_store)) return { ok: false, errors: { shopify_store: 'Another seller already has this store.' } };
    // An ID is never used twice, also not that of a seller that was removed (B19).
    let code = newSellerCode();
    while ((await tx.select({ id: t.auditLog.id }).from(t.auditLog).where(eq(t.auditLog.seller_code, code)).limit(1)).length > 0
      || (await tx.select({ id: t.sellers.id }).from(t.sellers).where(eq(t.sellers.code, code))).length > 0) code = newSellerCode();
    const [{ id }] = await tx.insert(t.sellers).values({
      ...input.seller, code, status: 'setup', created_by: by.user_id, profile_picture: input.picture?.bytes, profile_picture_type: input.picture?.type,
    }).returning({ id: t.sellers.id });
    await tx.insert(t.sellerBilling).values({ seller_id: id, ...input.billing, updated_by: by.user_id });
    await tx.insert(t.users).values({ login_name: code, role: 'seller', seller_id: id, name: input.seller.display_name, password_hash, password_set_at: new Date() });
    await tx.insert(t.sellerSettings).values(input.rates.map((rate) => ({ seller_id: id, ...rate, set_by: by.user_id })));
    if (input.ad_accounts.length > 0) await tx.insert(t.adAccounts).values(input.ad_accounts.map((account_id) => ({ seller_id: id, platform: 'meta', account_id })));
    await saveShopify(tx, id, input.shopify, false);
    await log(tx, by, { id, code }, 'create_seller', { ...input.seller, billing: input.billing, ad_accounts: input.ad_accounts, rates: input.rates,
      picture: input.picture ? 'added' : null, password: 'set', shopify_connection: input.shopify.kind, shopify_client_id: input.shopify.client_id, shopify_secret: input.shopify.secret ? 'set' : null });
    return { ok: true, code, changes: 1 };
  });
}

export async function saveSeller(code: string, input: SetupInput, by: Admin, database: Database = getDatabase()): Promise<SaveResult> {
  const password_hash = input.password ? await hashPassword(input.password) : null;
  return database.transaction(async (tx): Promise<SaveResult> => {
    const [seller] = await tx.select().from(t.sellers).where(eq(t.sellers.code, code)).for('update');
    if (!seller) return { ok: false, errors: { form: 'This seller does not exist.' } };
    const id = seller.id;
    const storeChanged = seller.shopify_store !== input.seller.shopify_store;
    if (storeChanged) {
      if (await storeTaken(tx, input.seller.shopify_store, id)) return { ok: false, errors: { shopify_store: 'Another seller already has this store.' } };
      const [order] = await tx.select({ id: t.orders.order_id }).from(t.orders).where(eq(t.orders.seller_id, id)).limit(1);
      if (order) return { ok: false, errors: { shopify_store: 'Orders of the present store are already saved. Add the new store as a new seller.' } };
    }

    const changes: Change[] = [];
    const differ = (before: Record<string, unknown>, after: Record<string, unknown>) => Object.entries(after)
      .filter(([field, to]) => JSON.stringify(before[field] ?? null) !== JSON.stringify(to ?? null))
      .forEach(([field, to]) => changes.push({ field, from: before[field] ?? null, to }));
    differ(seller, input.seller);
    if (input.picture !== undefined) changes.push({ field: 'profile_picture', from: null, to: input.picture ? 'replaced' : 'removed' });
    await tx.update(t.sellers).set({ ...input.seller,
      ...(input.picture === undefined ? {} : { profile_picture: input.picture?.bytes ?? null, profile_picture_type: input.picture?.type ?? null }) }).where(eq(t.sellers.id, id));

    const [billing] = await tx.select().from(t.sellerBilling).where(eq(t.sellerBilling.seller_id, id));
    const before = changes.length;
    differ(billing ?? {}, input.billing);
    if (changes.length > before) {
      const values = { ...input.billing, updated_at: new Date(), updated_by: by.user_id };
      await tx.insert(t.sellerBilling).values({ seller_id: id, ...values }).onConflictDoUpdate({ target: t.sellerBilling.seller_id, set: values });
    }

    const accounts = await tx.select({ account_id: t.adAccounts.account_id, is_active: t.adAccounts.is_active }).from(t.adAccounts)
      .where(and(eq(t.adAccounts.seller_id, id), eq(t.adAccounts.platform, 'meta')));
    const active = accounts.filter((account) => account.is_active).map((account) => account.account_id);
    const added = input.ad_accounts.filter((account) => !active.includes(account));
    const removed = active.filter((account) => !input.ad_accounts.includes(account));
    for (const account_id of added) {
      changes.push({ field: 'ad_account', from: null, to: account_id });
      const fresh = { is_active: true, access_checked_at: null, access_result: null, access_error: null, currency: null, time_zone: null };
      await tx.insert(t.adAccounts).values({ seller_id: id, platform: 'meta', account_id })
        .onConflictDoUpdate({ target: [t.adAccounts.seller_id, t.adAccounts.platform, t.adAccounts.account_id], set: fresh });
    }
    for (const account_id of removed) {
      // Switched off, not deleted: what it spent stays in the past weeks.
      changes.push({ field: 'ad_account', from: account_id, to: null });
      await tx.update(t.adAccounts).set({ is_active: false }).where(and(eq(t.adAccounts.seller_id, id), eq(t.adAccounts.platform, 'meta'), eq(t.adAccounts.account_id, account_id)));
    }

    for (const rate of input.rates) {
      const [old] = await tx.select({ value: t.sellerSettings.value }).from(t.sellerSettings)
        .where(and(eq(t.sellerSettings.seller_id, id), eq(t.sellerSettings.setting, rate.setting), eq(t.sellerSettings.starts_on, rate.starts_on)));
      if (old && Number(old.value) === Number(rate.value)) continue;
      changes.push({ field: `${rate.setting} from ${rate.starts_on}`, from: old?.value ?? null, to: rate.value });
      const values = { value: rate.value, set_at: new Date(), set_by: by.user_id };
      await tx.insert(t.sellerSettings).values({ seller_id: id, setting: rate.setting, starts_on: rate.starts_on, ...values })
        .onConflictDoUpdate({ target: [t.sellerSettings.seller_id, t.sellerSettings.setting, t.sellerSettings.starts_on], set: values });
    }

    const [login] = await tx.select({ id: t.users.id, status: t.users.status }).from(t.users).where(eq(t.users.seller_id, id));
    const status = input.sign_in_allowed ? 'active' : 'switched_off';
    if (login.status !== status) changes.push({ field: 'sign_in', from: login.status, to: status });
    if (password_hash) changes.push({ field: 'password', from: null, to: 'replaced' });
    await tx.update(t.users).set({ name: input.seller.display_name, status,
      ...(password_hash ? { password_hash, password_set_at: new Date(), failed_attempts: 0, locked_until: null } : {}) }).where(eq(t.users.id, login.id));
    if (password_hash || status !== 'active') await tx.delete(t.sessions).where(eq(t.sessions.user_id, login.id));

    changes.push(...await saveShopify(tx, id, input.shopify, storeChanged));
    if (changes.length > 0) await log(tx, by, seller, 'change_setup', { changes });
    // A new ad account's past spend is pulled the same way as at the start. Doing it again is safe (B08).
    if (added.length > 0 && seller.status === 'live') await queue(tx, id, 'backfill', 'onboarding', by);
    return { ok: true, code, changes: changes.length };
  });
}

async function queue(tx: Transaction, sellerId: number, job: 'backfill' | 'full_refresh', trigger: 'onboarding' | 'manual', by: Admin): Promise<void> {
  const [already] = await tx.select({ id: t.syncRuns.id }).from(t.syncRuns)
    .where(and(eq(t.syncRuns.seller_id, sellerId), eq(t.syncRuns.status, 'queued'), eq(t.syncRuns.job, job)));
  if (!already) await tx.insert(t.syncRuns).values({ job, seller_id: sellerId, trigger, started_by: by.user_id, status: 'queued' });
}

/** Saving a connected store together with an AiShyp customer code makes the seller live and starts the first pull. True when it did. */
export function goLiveWhenReady(code: string, by: Admin, database: Database = getDatabase()): Promise<boolean> {
  return database.transaction(async (tx) => {
    const [seller] = await tx.select().from(t.sellers).where(eq(t.sellers.code, code)).for('update');
    if (seller?.status !== 'setup' || !seller.aishyp_customer_code) return false;
    const [shopify] = await tx.select({ status: t.connections.status }).from(t.connections).where(and(eq(t.connections.seller_id, seller.id), eq(t.connections.system, 'shopify')));
    if (shopify?.status !== 'connected') return false;
    await tx.update(t.sellers).set({ status: 'live' }).where(eq(t.sellers.id, seller.id));
    await queue(tx, seller.id, 'backfill', 'onboarding', by);
    await log(tx, by, seller, 'first_pull', null);
    return true;
  });
}

/** Asks for a full refresh of one seller, at most once every 15 minutes. */
export function askForRefresh(code: string, by: Admin, now = new Date(), database: Database = getDatabase()): Promise<string> {
  return database.transaction(async (tx) => {
    const [seller] = await tx.select().from(t.sellers).where(eq(t.sellers.code, code)).for('update');
    if (!seller) return 'This seller does not exist.';
    if (seller.status !== 'live') return 'Connect Shopify and add the AiShyp customer code first. That starts the first pull.';
    const [last] = await tx.select({ at: t.auditLog.happened_at }).from(t.auditLog)
      .where(and(eq(t.auditLog.seller_id, seller.id), eq(t.auditLog.action, 'refresh_now'))).orderBy(desc(t.auditLog.happened_at)).limit(1);
    const wait = last ? REFRESH_EVERY_MINUTES - (now.getTime() - last.at.getTime()) / 60_000 : 0;
    if (wait > 0) return `Already refreshed a moment ago. Try again in ${Math.ceil(wait)} ${Math.ceil(wait) === 1 ? 'minute' : 'minutes'}.`;
    await queue(tx, seller.id, 'full_refresh', 'manual', by);
    await log(tx, by, seller, 'refresh_now', null);
    return '';
  });
}

export function unlockSeller(code: string, by: Admin, database: Database = getDatabase()): Promise<void> {
  return database.transaction(async (tx) => {
    const [seller] = await tx.select({ id: t.sellers.id, code: t.sellers.code }).from(t.sellers).where(eq(t.sellers.code, code));
    if (!seller) return;
    await tx.update(t.users).set({ failed_attempts: 0, locked_until: null }).where(eq(t.users.seller_id, seller.id));
    await log(tx, by, seller, 'unlock_login', null);
  });
}
