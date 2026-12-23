// The live step of M3. Runs on the owner's computer, reads the keys from .env, only reads from the
// sources, and saves cleaned responses under docs/samples/. Nothing is sent anywhere else.
import { relative } from 'node:path';
import { aishypConnector, findUuids } from '../src/connectors/aishyp.ts';
import { liveTransport, SourceError } from '../src/connectors/http.ts';
import { metaConnector } from '../src/connectors/meta.ts';
import { recordingTransport } from '../src/connectors/samples.ts';
import { missingPermissions, requestShopifyToken, shopifyConnector } from '../src/connectors/shopify.ts';
import { addDays, istDay } from '../src/engine/periods.ts';

class Stop extends Error {}
const DAY = 24 * 60 * 60 * 1000;

function setting(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Stop(`${name} is empty in your .env file. Fill it in, save the file and run this again.`);
  return value;
}

const recorder = (source: string) => recordingTransport(liveTransport(), `docs/samples/${source}`,
  (file) => console.log(`  saved ${relative('.', file)}`));

async function shopify() {
  const [store, id, secret] = ['STORE', 'CLIENT_ID', 'CLIENT_SECRET'].map((name) => setting(`TEST_SELLER_SHOPIFY_${name}`));
  const transport = recorder('shopify');
  const token = await requestShopifyToken(transport, store, id, secret);
  console.log('Shopify accepted the client ID and secret.');
  const missing = missingPermissions(token.permissions);
  if (missing.length > 0) console.log(`  The app still lacks these permissions: ${missing.join(', ')}.`);
  const now = new Date();
  const pages = shopifyConnector({ transport, store, accessToken: token.access_token })
    .orders({ by: 'created_at', from: new Date(now.getTime() - 45 * DAY), to: now }, 20);
  // One page is enough to build from.
  const { value: orders } = await pages.next();
  console.log(orders ? `Read ${orders.length} orders.` : 'Shopify returned no orders from the last 45 days.');
}

async function meta() {
  const connector = metaConnector({
    transport: recorder('meta'), accountId: setting('TEST_SELLER_META_AD_ACCOUNT_ID'), accessToken: setting('META_ACCESS_TOKEN'),
  });
  const account = await connector.account();
  console.log(`Meta can read the account. Currency ${account.currency}, time zone ${account.timezone_name}.`);
  const today = istDay(new Date());
  const days = await connector.dailySpend(addDays(today, -30), today);
  console.log(`Read ${days.length} days of spend.`);
}

async function aishyp(words: string[]) {
  const server = words.includes('--production') ? 'production' : 'test';
  const pairs = words.filter((word) => word !== '--production').map((word) => word.split(':'));
  if (pairs.length === 0 || pairs.some((pair) => pair.length > 2 || !pair.every((part) => /^#?[\w-]{3,40}$/.test(part)))) {
    throw new Stop('Give one or more AWB numbers, each with its Shopify order number if you know it: 1234567890:1001');
  }
  if (pairs.length > 15) throw new Stop('Give at most 15 AWB numbers.');
  const apiKey = setting(server === 'production' ? 'AISHYP_PRODUCTION_API_KEY' : 'AISHYP_TEST_API_KEY');
  const connector = aishypConnector({ transport: recorder('aishyp'), server, apiKey });

  const uuids = new Set<string>();
  for (const [awb] of pairs) {
    const reply = await connector.track({ awbs: [awb] });
    console.log(`Tracking ${awb}: status ${reply.status}`);
    findUuids(reply.body).forEach((uuid) => uuids.add(uuid));
  }
  // Which Shopify reference AiShyp keeps is open (O2), so the order number is tried with and without the #.
  const order = pairs.find((pair) => pair.length === 2)?.[1].replace('#', '');
  if (order) {
    for (const reference of [`#${order}`, order]) {
      const reply = await connector.track({ ref_ids: [reference] });
      console.log(`Looking up order ${reference}: status ${reply.status}`);
      findUuids(reply.body).forEach((uuid) => uuids.add(uuid));
    }
  }
  for (const uuid of [...uuids].slice(0, 15)) {
    const reply = await connector.orderByUuid(uuid);
    console.log(`Order detail: status ${reply.status}`);
  }
  if (uuids.size === 0) console.log('No AiShyp order ID was in the answers, so no order detail was read.');
}

const [source, ...rest] = process.argv.slice(2);
try {
  if (source === 'shopify') await shopify();
  else if (source === 'meta') await meta();
  else if (source === 'aishyp') await aishyp(rest);
  else throw new Stop('Say which source: npm run samples -- shopify, npm run samples -- meta, or npm run samples -- aishyp AWB:ORDER');
  console.log('Done. Look through the saved files before you commit them.');
} catch (error) {
  // Only messages written for the owner are shown. Anything else could hold a request with a key in it.
  console.error(error instanceof Stop || error instanceof SourceError ? error.message : `Something unexpected went wrong (${(error as Error)?.name}).`);
  process.exitCode = 1;
}
