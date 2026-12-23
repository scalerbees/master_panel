// Takes personal data and tokens out of a response before it is written anywhere (B14, B28).
import type { Source } from './http.ts';

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** Splits customerPhone, customer_phone and CustomerPhone into the same words. */
const wordsOf = (key: string) =>
  key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const has = (words: string[], list: Set<string>) => words.some((word) => list.has(word));
const set = (text: string) => new Set(text.split(' '));

const PERSONAL = set('name names firstname lastname fullname username user person phone phones mobile telephone contact '
  + 'email mail whatsapp address address1 address2 addresses street landmark house consignee consignor customer buyer '
  + 'receiver recipient sender driver rider agent executive employee by signature otp pod image photo url link lat '
  + 'latitude lng long longitude gst gstin pan dob token key secret password');
/** These are names of things, not of people: courierName, status_name, cityName. */
const NAMED_THING = set('courier status service lsp event city state');
const FREE_TEXT = set('location remark remarks comment comments note notes instruction instructions');
const PLACE = set('city state pincode pin zip country');
const IDENTIFIER = set('awb awbs uuid id ids ref reference refrence lrnum docket waybill wbn');
const PLAIN = set('status code type mode payment service category courier lsp currency success event scan stage direction');

const DATE = /^(\d{4}-\d{2}-\d{2}|\d{1,2}[-/ ](\d{1,2}|[a-z]{3,9})[-/ ,]+\d{2,4})([T ,].{0,30})?$/i;
const isMoment = (value: number) => value >= 1.4e12 && value < 2.2e12;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
const PHONE = /(?:\+?91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/g;
const HANDED_TO = /\b((?:delivered|handed(?: over)?|given|received|collected|accepted|signed)\s+(?:to|by|for))\s+(?!(?:the\s+)?(?:origin|consignee|customer|shipper|seller|warehouse|hub|courier)\s*$).+/gi;
const scrub = (text: string) => text.replace(EMAIL, '[removed]').replace(PHONE, '[removed]').replace(HANDED_TO, '$1 [removed]');

/**
 * AiShyp's fields are unknown (O1), so this works the safe way round: text is kept only when its
 * field name says it is a status, a date, an identifier or a place. The rest shows its length, not its content.
 */
function cleanUnknown(value: Json, words: string[], personal: boolean): Json {
  if (Array.isArray(value)) return value.map((item) => cleanUnknown(item, words, personal));
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => {
      const own = wordsOf(key);
      // A field inside "customer" or "address" is personal unless it is a place. An AWB used as a field name is fine.
      const thing = own.length > 1 && own.every((word) => word === 'name' || NAMED_THING.has(word));
      return [scrubKey(key), cleanUnknown(item, own, !thing && (has(own, PERSONAL) || (personal && !has(own, PLACE))))];
    }));
  }
  if (value === null || typeof value === 'boolean' || value === '') return value;
  if (personal) return '[removed]';
  const identifier = has(words, IDENTIFIER);
  if (typeof value === 'number') return identifier || Math.abs(value) < 1e9 || isMoment(value) ? value : '[removed]';
  if (identifier) return /^[\w#/.:-]{1,64}$/.test(value) ? value : '[removed]';
  if (DATE.test(value)) return scrub(value);
  if (!has(words, FREE_TEXT) && (has(words, PLAIN) || has(words, PLACE))) return scrub(value);
  // Amounts and weights often arrive as text.
  if (/^-?\d{1,7}(\.\d+)?$/.test(value)) return value;
  return `[removed text, ${value.length} characters]`;
}
const scrubKey = (key: string) => key.replace(EMAIL, '[removed]');

/** Shopify answers only what we ask for, and we never ask for names, phones, e-mail or streets. */
function cleanShopify(value: Json): Json {
  if (Array.isArray(value)) return value.map(cleanShopify);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => {
    // The area is enough for a sample. Tags are free text typed by the seller's staff.
    if (key === 'zip' && typeof item === 'string') return [key, item.replace(/\d{3}$/, '000')];
    if (key === 'tags' && Array.isArray(item)) return [key, item.map(() => '[removed]')];
    return [key, cleanShopify(item)];
  }));
}

/** Meta puts the access token inside its "next page" links. */
function cleanMeta(value: Json): Json {
  if (Array.isArray(value)) return value.map(cleanMeta);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key, item]) => !(['next', 'previous'].includes(key) && typeof item === 'string') && !/token/i.test(key))
    .map(([key, item]) => [key, cleanMeta(item)]));
}

export function clean(source: Source, body: unknown): unknown {
  // A page of HTML or text is an error page. It is of no use as a sample and could hold anything.
  if (typeof body === 'string') return `[removed text, ${body.length} characters]`;
  if (source === 'shopify') return cleanShopify(body as Json);
  if (source === 'meta') return cleanMeta(body as Json);
  return cleanUnknown(body as Json, [], false);
}
