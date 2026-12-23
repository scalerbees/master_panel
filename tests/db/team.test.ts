// View-as, Seller setup and the admin page: who may do what, and what is written down.
import { beforeAll, describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret, shopifySecretOf } from '../../src/auth/secrets.ts';
import { readSession, signIn, startViewAs } from '../../src/auth/sessions.ts';
import { addTeamLogin, changeTeamLogin, readAudit, saveStatus } from '../../src/data/admin.ts';
import { askForRefresh, createSeller, goLiveWhenReady, readSetup, saveSeller, unlockSeller } from '../../src/data/seller-setup.ts';
import { phoneNumber, readSetupForm } from '../../src/data/setup-form.ts';
import { readMaster } from '../../src/data/team-pages.ts';
import { KESAR, OAKLINE, SAMPLE_PASSWORD, seed } from '../../src/db/seed/seed.ts';
import { checkAdAccess, checkShopify } from '../../src/jobs/checks.ts';
import type { Transport } from '../../src/connectors/http.ts';
import { totalsOf } from '../../src/lib/totals.ts';
import { temporaryDatabase } from './temporary-database.ts';

const db = temporaryDatabase();
const TODAY = '2026-12-23';
process.env.SECRETS_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
process.env.SESSION_SECRET ??= Buffer.alloc(32, 8).toString('base64');
const admin = { user_id: 0, name: 'Ananya R.', role: 'admin' as const, view_as: null };
beforeAll(async () => {
  await seed(db.database);
  admin.user_id = (await db.pool.query("select id::int from users where role = 'admin'")).rows[0].id;
});

const enter = async (login: string, password = SAMPLE_PASSWORD) => {
  const result = await signIn({ login, password, keep: false }, db.database);
  if (!result.ok) throw new Error(result.reason);
  return { token: result.token, user: (await readSession(result.token, db.database))! };
};
const typed = (changes: Record<string, string | string[]> = {}) => {
  const form = new FormData();
  const all: Record<string, string | string[]> = {
    display_name: 'Chai Leaf Co.', first_name: 'Asha', email: 'asha@chaileaf.example', contact_number: '98765 43210', gst_number: '27abcde1234f1z5',
    company_name: 'Chai Leaf', billing_address: '1 Hill Road', pincode: '400050', city: 'Mumbai', state: 'Maharashtra', ad_account: ['act_123456789'],
    shipping_fee: '₹90', commission: '3%', password: 'first-password', connect_with: 'client_credentials', shopify_client_id: 'CID', shopify_secret: 'SECRET-ONE',
    shopify_store: 'Chai-Leaf', aishyp_customer_code: 'CHAI01', went_live_on: '2026-12-01', sign_in_allowed: 'on', ...changes,
  };
  for (const [name, value] of Object.entries(all)) for (const one of [value].flat()) form.append(name, one);
  return form;
};
const read = (changes = {}, creating = true) => readSetupForm(typed(changes), { creating, today: TODAY });
const saved = { shipping_fee: '', commission: '', password: '', shopify_secret: '' };

describe('A3 view-as', () => {
  it('opens one seller for a team member, logs it, and stays with that session', async () => {
    const { token, user } = await enter('dev@scalerbees.example');
    expect(user.view_as).toBeNull();
    expect(await startViewAs(token, user, OAKLINE, db.database)).toBe(true);
    const oakline = (await db.pool.query('select id::int from sellers where code = $1', [OAKLINE])).rows[0].id;
    expect((await readSession(token, db.database))!.view_as).toBe(oakline);
    const other = await enter('dev@scalerbees.example');
    expect(other.user.view_as).toBeNull();
    expect((await readAudit(null, OAKLINE, db.database))[0]).toMatchObject({ action: 'view_as', user_name: 'Dev S.', in_view_as: true });
  });
  it('is refused for a seller, also when the session row is tampered with', async () => {
    const { token, user } = await enter(KESAR);
    expect(await startViewAs(token, user, OAKLINE, db.database)).toBe(false);
    await db.pool.query('update sessions set view_as_seller_id = (select id from sellers where code = $1) where user_id = $2', [OAKLINE, user.user_id]);
    expect((await readSession(token, db.database))!.view_as).toBeNull();
  });
});

describe('section 9: what the form takes', () => {
  it('cleans phone numbers', () => {
    for (const number of ['9876543210', '+91 98765 43210', '098765-43210', '919876543210']) expect(phoneNumber(number)).toBe('+919876543210');
    for (const number of ['98765', '+1 9876543210', 'abc']) expect(phoneNumber(number)).toBeNull();
  });
  it('takes a complete form', () => {
    const { input, errors } = read();
    expect(errors).toEqual({});
    expect(input.seller).toMatchObject({ shopify_store: 'chai-leaf.myshopify.com', contact_number: '+919876543210' });
    expect(input.billing.gst_number).toBe('27ABCDE1234F1Z5');
    expect(input.ad_accounts).toEqual(['123456789']);
    expect(input.rates).toEqual([{ setting: 'flat_shipping_fee', starts_on: '2026-12-01', value: '90.00' }, { setting: 'commission_rate', starts_on: '2026-12-01', value: '0.030000' }]);
  });
  it.each([
    ['display_name', ''], ['email', 'nobody'], ['gst_number', '123'], ['pincode', '40'], ['contact_number', '12'], ['shipping_fee', 'abc'], ['commission', '100'],
    ['password', 'short'], ['shopify_store', 'https://shop.example/a b'], ['went_live_on', '2026-02-31'], ['shopify_secret', 'has a space'], ['custom_domain', 'not a site'],
  ])('refuses %s: %s', (name, value) => expect(Object.keys(read({ [name]: value }).errors)).toContain(name));
  it('refuses the same ad account twice, and a picture that is not one', () => {
    expect(read({ ad_account: ['123456', 'act_123456'] }).errors.ad_accounts).toBeTruthy();
    expect(read({ picture: 'data:image/svg+xml;base64,PHN2Zz4=' }).errors.picture).toBeTruthy();
    expect(read({ picture: `data:image/png;base64,${Buffer.from('<script>').toString('base64')}` }).errors.picture).toBeTruthy();
  });
  it('B10: a new rate cannot start in the past', () =>
    expect(read({ ...saved, shipping_fee: '95', shipping_fee_from: '2026-12-22' }, false).errors.shipping_fee_from).toBeTruthy());
});

describe('creating and changing a seller', () => {
  let code: string;
  it('B19, B13: makes the ID, scrambles the password and encrypts the secret', async () => {
    const result = await createSeller(read().input, admin, db.database);
    if (!result.ok) throw new Error('not created');
    code = result.code;
    expect(code).toMatch(/^SB-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    expect((await enter(code.toLowerCase().replaceAll('-', ''), 'first-password')).user.role).toBe('seller');
    const { rows: [row] } = await db.pool.query('select c.secret_encrypted, c.seller_id::int from connections c join sellers s on s.id = c.seller_id where s.code = $1', [code]);
    expect(row.secret_encrypted.toString('latin1')).not.toContain('SECRET-ONE');
    expect(decryptSecret(row.secret_encrypted, shopifySecretOf(row.seller_id))).toBe('SECRET-ONE');
    expect(() => decryptSecret(row.secret_encrypted, shopifySecretOf(row.seller_id + 1))).toThrow();
    expect(encryptSecret('same', 'x')).not.toEqual(encryptSecret('same', 'x'));
  });
  it('A6: what the page and the log get holds no secret', async () => {
    const text = JSON.stringify([await readSetup(code, db.database), await readAudit(null, null, db.database)]);
    for (const secret of ['SECRET-ONE', 'first-password', '$argon2']) expect(text).not.toContain(secret);
  });
  it('refuses a store another seller has', async () =>
    expect(await createSeller(read({ shopify_store: 'oakline-home' }).input, admin, db.database)).toEqual({ ok: false, errors: { shopify_store: 'Another seller already has this store.' } }));

  it('B18: a change is logged with the old and new value and who made it', async () => {
    const { input, errors } = read({ ...saved, city: 'Pune', shipping_fee: '95', shipping_fee_from: '2027-01-01', ad_account: ['222333444'] }, false);
    expect(errors).toEqual({});
    expect(await saveSeller(code, input, admin, db.database)).toMatchObject({ ok: true, changes: 4 });
    const [entry] = await readAudit(null, code, db.database);
    expect(entry).toMatchObject({ user_name: 'Ananya R.', action: 'change_setup', made_for_seller: true });
    expect((entry.detail as { changes: unknown[] }).changes).toContainEqual({ field: 'city', from: 'Mumbai', to: 'Pune' });
    const setup = (await readSetup(code, db.database))!;
    expect(setup.accounts.map((account) => account.account_id)).toEqual(['222333444']);
    expect(setup.rates.filter((rate) => rate.setting === 'flat_shipping_fee').map((rate) => [rate.starts_on, Number(rate.value)])).toEqual([['2027-01-01', 95], ['2026-12-01', 90]]);
    expect(setup.shopify!.has_secret).toBe(true);
  });
  it('saving the same again changes and logs nothing', async () => {
    const { input } = read({ ...saved, city: 'Pune', ad_account: ['222333444'] }, false);
    expect(await saveSeller(code, input, admin, db.database)).toMatchObject({ ok: true, changes: 0 });
  });
  it('a new password or switching sign-in off ends open sessions', async () => {
    const { token } = await enter(code, 'first-password');
    await saveSeller(code, read({ ...saved, city: 'Pune', ad_account: ['222333444'], password: 'second-password' }, false).input, admin, db.database);
    expect(await readSession(token, db.database)).toBeNull();
    const again = await enter(code, 'second-password');
    await saveSeller(code, read({ ...saved, city: 'Pune', ad_account: ['222333444'], sign_in_allowed: '' }, false).input, admin, db.database);
    expect(await readSession(again.token, db.database)).toBeNull();
    await expect(enter(code, 'second-password')).rejects.toThrow('wrong');
  });

  it('checks the connection, and the first pull starts once', async () => {
    const { id } = (await db.pool.query('select id::int from sellers where code = $1', [code])).rows[0];
    let scopes = ['read_orders'];
    const transport: Transport = async (request) => (request.source === 'meta'
      ? { status: 200, body: { id: 'act_222333444', currency: 'INR', timezone_name: 'Asia/Kolkata' } }
      : request.form ? { status: 200, body: { access_token: 'T', scope: '', expires_in: 86399 } }
        : { status: 200, body: { data: { shop: { name: 'Chai', createdAt: '2024-03-01T20:00:00Z', currencyCode: 'INR', ianaTimezone: 'Asia/Kolkata' }, currentAppInstallation: { accessScopes: scopes.map((handle) => ({ handle })) } } } });
    await checkShopify(id, db.database, transport);
    expect((await readSetup(code, db.database))!.shopify).toMatchObject({ status: 'failed', last_error: expect.stringContaining('read_all_orders') });
    expect(await goLiveWhenReady(code, admin, db.database)).toBe(false);
    expect(await askForRefresh(code, admin, new Date(), db.database)).toContain('Connect Shopify');
    scopes = ['read_orders', 'read_all_orders', 'write_products', 'read_inventory'];
    await checkShopify(id, db.database, transport);
    expect(await goLiveWhenReady(code, admin, db.database)).toBe(true);
    expect(await goLiveWhenReady(code, admin, db.database)).toBe(false);
    const setup = (await readSetup(code, db.database))!;
    // 1 March 2024, 8 PM in London is already 2 March in India.
    expect(setup.seller).toMatchObject({ status: 'live', store_created_on: '2024-03-02' });
    expect((await db.pool.query("select job from sync_runs where status = 'queued'")).rows).toEqual([{ job: 'backfill' }]);
    process.env.META_ACCESS_TOKEN = 'M';
    await checkAdAccess(id, db.database, transport);
    expect((await readSetup(code, db.database))!.accounts[0]).toMatchObject({ access_result: 'can_read', currency: 'INR' });
  });
  it('refresh now works once every 15 minutes', async () => {
    const now = new Date();
    expect(await askForRefresh(code, admin, now, db.database)).toBe('');
    expect(await askForRefresh(code, admin, new Date(now.getTime() + 60_000), db.database)).toContain('Try again in');
    expect(await askForRefresh(code, admin, new Date(now.getTime() + 16 * 60_000), db.database)).toBe('');
  });
  it('an admin can open a locked login', async () => {
    for (let i = 0; i < 5; i += 1) await signIn({ login: KESAR, password: 'nope', keep: false }, db.database);
    await expect(enter(KESAR)).rejects.toThrow('locked');
    await unlockSeller(KESAR, admin, db.database);
    expect((await enter(KESAR)).user.role).toBe('seller');
  });
});

describe('section 8: the Master panel', () => {
  it('has one row per seller, and works the total from the totals', async () => {
    const { rows } = await readMaster('weekly', '2026-11-30', new Date('2026-12-23T14:00:00+05:30'), db.database);
    expect(rows.map((row) => row.display_name)).toEqual(['Oakline Home', 'Kesar Kitchenware', 'Chai Leaf Co.']);
    expect(rows[0]).toMatchObject({ total_sales: expect.any(Number), health: { level: 'ok', note: 'Up to date' } });
    expect(rows[2].total_orders).toBeNull();
    const total = totalsOf(rows);
    expect(total.total_sales).toBe(rows[0].total_sales! + rows[1].total_sales!);
    expect(Number(total.rto_pct)).toBeCloseTo((rows[0].rto! + rows[1].rto!) / (rows[0].awb! + rows[1].awb!), 6);
  });
});

describe('B42: the admin page', () => {
  it('adds a team login, once per e-mail', async () => {
    const person = { name: 'Riya', email: 'Riya@Scalerbees.example', role: 'team', password: 'riya-password' };
    expect(await addTeamLogin(person, admin, db.database)).toBe('');
    expect(await addTeamLogin(person, admin, db.database)).toContain('already');
    expect(await addTeamLogin({ ...person, role: 'owner' }, admin, db.database)).toContain('Choose');
    expect((await enter('riya@scalerbees.example', 'riya-password')).user.role).toBe('team');
  });
  it('switching a login off ends its session, and nobody can lock themselves out', async () => {
    const { token, user } = await enter('riya@scalerbees.example', 'riya-password');
    expect(await changeTeamLogin(user.user_id, { status: 'switched_off' }, admin, db.database)).toBe('');
    expect(await readSession(token, db.database)).toBeNull();
    expect(await changeTeamLogin(admin.user_id, { role: 'team' }, admin, db.database)).toContain('another admin');
  });
  it('cannot be used to change a seller’s login', async () => {
    const { user } = await enter(OAKLINE);
    expect(await changeTeamLogin(user.user_id, { role: 'admin' }, admin, db.database)).toContain('does not exist');
  });
  it('logs a change to the AiShyp status table', async () => {
    expect(await saveStatus({ source_status: 'Sample status', state: 'delivered', is_final: true }, admin, db.database)).toBe('');
    expect((await readAudit(null, null, db.database))[0]).toMatchObject({ action: 'change_status_table' });
  });
});
