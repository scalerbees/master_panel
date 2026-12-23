// Turns a saved setup into what the form shows. Nothing secret is in here, because it goes to the browser (A6).
import { showPhone } from '../../../data/setup-form.ts';
import type { SellerSetup } from '../../../data/seller-setup.ts';
import { Decimal } from '../../../engine/money.ts';
import { addDays, istDay } from '../../../engine/periods.ts';
import { momentWords, shortDate } from '../../../lib/format.ts';

export type Tone = 'ok' | 'look' | 'failed';
export interface Rate { name: string; value: string; from: string; to: string; scheduled: boolean; in_force: boolean; set_by: string }
export interface Tile { value: string; note: string; next: string | null }

const rupeeRate = (value: string) => { const amount = new Decimal(value); return `₹${amount.isInteger() ? amount.toFixed(0) : amount.toFixed(2)}`; };
const share = (value: Decimal) => `${value.times(100).toDecimalPlaces(4).toString()}%`;

export function viewOf(setup: SellerSetup, gst: string, now: Date) {
  const { seller, billing, login, shopify } = setup;
  const today = istDay(now);
  const day = (moment: Date) => shortDate(istDay(moment));

  const ratesOf = (setting: string) => setup.rates.filter((rate) => rate.setting === setting);
  const show = (setting: string, value: string) => (setting === 'commission_rate' ? share(new Decimal(value)) : rupeeRate(value));
  const history: Rate[] = setup.rates.map((rate) => {
    const later = ratesOf(rate.setting).filter((other) => other.starts_on > rate.starts_on).at(-1);
    return {
      name: rate.setting === 'commission_rate' ? 'Commission, before GST' : 'Flat shipping fee', value: show(rate.setting, rate.value),
      from: shortDate(rate.starts_on), to: later ? shortDate(addDays(later.starts_on, -1)) : '–', scheduled: rate.starts_on > today,
      in_force: rate.starts_on <= today && !(later && later.starts_on <= today), set_by: `${rate.set_by ? `${rate.set_by}, ` : ''}${day(rate.set_at)}`,
    };
  });
  const tile = (setting: string): Tile => {
    const rates = ratesOf(setting);
    const current = rates.find((rate) => rate.starts_on <= today) ?? rates.at(-1);
    const next = rates.filter((rate) => rate.starts_on > today && rate !== current).at(-1);
    if (!current) return { value: '–', note: 'Not set yet.', next: null };
    const withGst = setting === 'commission_rate' ? `${share(new Decimal(current.value).times(new Decimal(1).plus(gst)))} with GST. ` : '';
    return { value: show(setting, current.value), next: next ? `${show(setting, next.value)} from ${shortDate(next.starts_on)}` : null,
      note: `${withGst}${current.starts_on > today ? 'Starts' : 'In force since'} ${shortDate(current.starts_on)}.` };
  };

  const accounts = setup.accounts.map((account) => {
    const differs = [account.currency && account.currency !== 'INR' ? `currency is ${account.currency}, not INR` : '',
      account.time_zone && !['Asia/Kolkata', 'Asia/Calcutta'].includes(account.time_zone) ? `time zone is ${account.time_zone}, not Asia/Kolkata` : ''].filter(Boolean);
    const checked = account.access_checked_at ? `checked ${momentWords(account.access_checked_at, now)}` : '';
    if (!account.access_result) return { id: account.account_id, tone: 'look' as Tone, chip: 'Not checked yet', note: 'Press Check access.' };
    if (account.access_result === 'no_access') {
      return { id: account.account_id, tone: 'failed' as Tone, chip: 'No access', note: `Give access in Meta’s business settings and check again. ${account.access_error ?? ''} (${checked})` };
    }
    return { id: account.account_id, tone: (differs.length ? 'look' : 'ok') as Tone, chip: 'Can read',
      note: `${differs.length ? `The ${differs.join(' and the ')}` : `${account.currency} · ${account.time_zone}`} · ${checked}` };
  });

  const locked = Boolean(login?.locked_until && login.locked_until > now);
  const status = login?.status === 'switched_off' ? { chip: 'Switched off', tone: 'look' as Tone } : locked ? { chip: 'Locked', tone: 'failed' as Tone } : { chip: 'Active', tone: 'ok' as Tone };
  const shopifyState = shopify?.status === 'connected'
    ? { tone: 'ok' as Tone, chip: 'Connected', note: `Checked ${momentWords(shopify.last_checked_at!, now)}${shopify.kind === 'client_credentials' ? ' · token renews by itself every day' : ''}` }
    : shopify?.status === 'failed'
      ? { tone: 'failed' as Tone, chip: 'Not connected', note: `${shopify.last_error ?? 'Shopify refused the connection.'}${shopify.last_checked_at ? ` Checked ${momentWords(shopify.last_checked_at, now)}.` : ''}` }
      : { tone: 'look' as Tone, chip: 'Not checked yet', note: shopify?.has_secret ? 'Press Check connection.' : 'Add the app’s client ID and secret, then check the connection.' };

  return {
    code: seller.code, status: seller.status, version: `${setup.last_change?.id ?? 0}`,
    values: {
      display_name: seller.display_name, first_name: seller.first_name ?? '', last_name: seller.last_name ?? '', email: seller.email ?? '',
      contact_number: showPhone(seller.contact_number), whatsapp_number: showPhone(seller.whatsapp_number), additional_login_number: showPhone(seller.additional_login_number),
      custom_domain: seller.custom_domain ?? '', description: seller.description ?? '', shopify_store: seller.shopify_store ?? '', aishyp_customer_code: seller.aishyp_customer_code ?? '',
      went_live_on: seller.went_live_on, gst_number: billing?.gst_number ?? '', company_name: billing?.company_name ?? '', billing_address: billing?.billing_address ?? '',
      pincode: billing?.pincode ?? '', city: billing?.city ?? '', state: billing?.state ?? '', shopify_client_id: shopify?.client_id ?? '',
    } as Record<string, string>,
    payment_modes: seller.payment_modes, picture: setup.picture, accounts, rates: history, shipping_fee: tile('flat_shipping_fee'), commission: tile('commission_rate'),
    gst: share(new Decimal(gst)), today,
    login: { ...status, locked, allowed: login?.status === 'active', password_set: login?.password_set_at ? `Set on ${day(login.password_set_at)}` : 'Not set yet',
      last: login?.last_login_at ? `Last signed in ${momentWords(login.last_login_at, now)}` : 'Has not signed in yet' },
    shopify: { ...shopifyState, kind: (shopify?.kind ?? 'client_credentials') as 'client_credentials' | 'existing_token', has_secret: shopify?.has_secret ?? false,
      secret_saved: shopify?.secret_saved_at ? `Saved on ${day(shopify.secret_saved_at)}.` : '', checked: Boolean(shopify?.last_checked_at), permissions: shopify?.permissions ?? [] },
    live_since: shortDate(seller.went_live_on), last_change: setup.last_change ? `${day(setup.last_change.at)}, by ${setup.last_change.by}` : null,
  };
}
export type SetupView = ReturnType<typeof viewOf>;
