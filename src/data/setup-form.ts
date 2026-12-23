// Reads what a team admin typed in Seller setup (SPEC.md section 9). A plain function, so every rule can be tested.
import { Decimal } from '../engine/money.ts';

export type FieldErrors = Record<string, string>;
export interface SetupInput {
  seller: {
    display_name: string; first_name: string; last_name: string | null; email: string; contact_number: string; whatsapp_number: string | null;
    additional_login_number: string | null; custom_domain: string | null; description: string | null; payment_modes: string[];
    shopify_store: string; aishyp_customer_code: string | null; went_live_on: string;
  };
  billing: { gst_number: string; company_name: string; billing_address: string; pincode: string; city: string; state: string };
  /** A new picture, null to take the present one away, or nothing to leave it. */
  picture?: { bytes: Buffer; type: string } | null;
  ad_accounts: string[];
  rates: { setting: 'flat_shipping_fee' | 'commission_rate'; value: string; starts_on: string }[];
  password: string | null;
  sign_in_allowed: boolean;
  shopify: { kind: 'client_credentials' | 'existing_token'; client_id: string | null; secret: string | null };
}

const MODES = ['online', 'cod', 'partial_cod'];
export const SHORTEST_PASSWORD = 10;

/** "98765 43210", "+91 98765 43210" or "098765 43210" as +919876543210. Null when it is not an Indian number. */
export function phoneNumber(typed: string): string | null {
  const digits = typed.replace(/[\s()-]/g, '').replace(/^\+91|^0(?=\d{10}$)|^91(?=\d{10}$)/, '');
  return /^\d{10}$/.test(digits) ? `+91${digits}` : null;
}
export const showPhone = (saved: string | null) => saved?.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2') ?? '';

function pictureOf(typed: string): SetupInput['picture'] | 'bad' {
  if (typed === '') return undefined;
  if (typed === 'remove') return null;
  const found = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(typed);
  if (!found || typed.length > 300_000) return 'bad';
  const bytes = Buffer.from(found[2], 'base64');
  const start = found[1] === 'png' ? '89504e47' : 'ffd8ff';
  return bytes.toString('hex', 0, 4).startsWith(start) ? { bytes, type: `image/${found[1]}` } : 'bad';
}

export function checkPassword(password: string): string | null {
  if (password.length < SHORTEST_PASSWORD) return `Use at least ${SHORTEST_PASSWORD} characters.`;
  return password.length > 200 ? 'Use at most 200 characters.' : null;
}

export function readSetupForm(form: FormData, { creating, today }: { creating: boolean; today: string }): { input: SetupInput; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const text = (name: string) => { const value = form.get(name); return typeof value === 'string' ? value.trim() : ''; };
  const needed = (name: string, words: string, longest = 200) => {
    const value = text(name);
    if (!value) errors[name] = `${words} is needed.`;
    else if (value.length > longest) errors[name] = `Use at most ${longest} characters.`;
    return value;
  };
  const optional = (name: string, longest = 200) => {
    const value = text(name);
    if (value.length > longest) errors[name] = `Use at most ${longest} characters.`;
    return value || null;
  };
  const phone = (name: string, must: boolean) => {
    const typed = text(name);
    if (!typed && !must) return null;
    const number = phoneNumber(typed);
    if (!number) errors[name] = typed ? 'Use +91 and 10 digits.' : 'Contact number is needed.';
    return number;
  };
  const day = (name: string) => {
    const value = text(name);
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value) ? value : null;
  };

  const email = needed('email', 'E-mail');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'This is not an e-mail address.';
  const custom_domain = optional('custom_domain')?.toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '') ?? null;
  if (custom_domain && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(custom_domain)) errors.custom_domain = 'Use a web address, such as mystore.in.';
  const store = needed('shopify_store', 'The Shopify store').toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/\.myshopify\.com$/, '');
  if (store && !/^[a-z0-9][a-z0-9-]*$/.test(store)) errors.shopify_store = 'Use the myshopify.com name, such as my-store.myshopify.com.';
  const went_live_on = day('went_live_on');
  if (!went_live_on) errors.went_live_on = 'Choose the date the seller went live.';

  const gst_number = needed('gst_number', 'GST number').toUpperCase().replace(/\s/g, '');
  if (gst_number && !/^[0-9A-Z]{15}$/.test(gst_number)) errors.gst_number = 'A GST number has 15 letters and digits.';
  const pincode = needed('pincode', 'Pincode').replace(/\s/g, '');
  if (pincode && !/^\d{6}$/.test(pincode)) errors.pincode = 'A pincode has 6 digits.';

  const typedAccounts = form.getAll('ad_account').map((value) => String(value).trim().replace(/^act_/, '')).filter(Boolean);
  if (typedAccounts.some((account) => !/^\d{5,20}$/.test(account))) errors.ad_accounts = 'An ad account ID is digits only.';
  else if (new Set(typedAccounts).size !== typedAccounts.length) errors.ad_accounts = 'The same ad account is listed twice.';

  const rates: SetupInput['rates'] = [];
  for (const [setting, name, words] of [['flat_shipping_fee', 'shipping_fee', 'shipping fee'], ['commission_rate', 'commission', 'commission']] as const) {
    const typed = text(name).replace(/[₹%,\s]/g, '');
    const starts = creating && !text(`${name}_from`) ? went_live_on : day(`${name}_from`);
    if (!typed) {
      if (creating) errors[name] = `The ${words} is needed.`;
      else if (text(`${name}_from`)) errors[name] = 'Type the new rate, or clear its date.';
      continue;
    }
    const decimals = setting === 'commission_rate' ? 4 : 2;
    if (!new RegExp(`^\\d{1,6}(\\.\\d{1,${decimals}})?$`).test(typed)) { errors[name] = `Use a number with at most ${decimals} decimals.`; continue; }
    if (setting === 'commission_rate' && Number(typed) >= 100) { errors[name] = 'A commission is below 100%.'; continue; }
    if (!starts) { if (!creating || went_live_on) errors[`${name}_from`] = 'Choose the date it starts from.'; continue; }
    // Past weeks do not move, so a new rate cannot start in the past.
    if (!creating && starts < today) { errors[`${name}_from`] = 'Choose today or a later date. Past weeks keep their rate.'; continue; }
    rates.push({ setting, starts_on: starts, value: setting === 'commission_rate' ? new Decimal(typed).div(100).toFixed(6) : new Decimal(typed).toFixed(2) });
  }

  const passwordTyped = typeof form.get('password') === 'string' ? form.get('password') as string : '';
  if (creating && !passwordTyped) errors.password = 'Set the first password.';
  else if (passwordTyped) { const problem = checkPassword(passwordTyped); if (problem) errors.password = problem; }

  const kind = text('connect_with') === 'existing_token' ? 'existing_token' : 'client_credentials';
  const secret = text('shopify_secret') || null;
  const client_id = kind === 'client_credentials' ? optional('shopify_client_id') : null;
  if (kind === 'client_credentials' && secret && !client_id) errors.shopify_client_id = 'The client ID is needed with the secret.';
  if (secret && (secret.length > 500 || /\s/.test(secret))) errors.shopify_secret = 'This does not look like a key from Shopify.';

  const picture = pictureOf(text('picture'));
  if (picture === 'bad') errors.picture = 'Use a PNG or JPEG picture.';

  return {
    errors,
    input: {
      seller: {
        display_name: needed('display_name', 'Display name', 80), first_name: needed('first_name', 'First name', 80), last_name: optional('last_name', 80), email,
        contact_number: phone('contact_number', true) ?? '', whatsapp_number: phone('whatsapp_number', false), additional_login_number: phone('additional_login_number', false),
        custom_domain, description: optional('description', 1000), payment_modes: form.getAll('payment_modes').map(String).filter((mode) => MODES.includes(mode)),
        shopify_store: `${store}.myshopify.com`, aishyp_customer_code: optional('aishyp_customer_code', 80), went_live_on: went_live_on ?? '',
      },
      billing: {
        gst_number, company_name: needed('company_name', 'Company name'), billing_address: needed('billing_address', 'Billing address', 500),
        pincode, city: needed('city', 'Town or city', 80), state: needed('state', 'State', 80),
      },
      picture: picture === 'bad' ? undefined : picture, ad_accounts: typedAccounts, rates, password: passwordTyped || null,
      sign_in_allowed: creating || form.get('sign_in_allowed') === 'on', shopify: { kind, client_id, secret },
    },
  };
}
