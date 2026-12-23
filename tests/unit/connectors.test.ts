import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { aishypConnector, findUuids } from '../../src/connectors/aishyp.ts';
import { clean } from '../../src/connectors/clean.ts';
import { assertReadOnly, liveTransport, type SourceReply, type SourceRequest, type Transport } from '../../src/connectors/http.ts';
import { metaConnector } from '../../src/connectors/meta.ts';
import { recordingTransport, replayTransport } from '../../src/connectors/samples.ts';
import { missingPermissions, requestShopifyToken, shopifyConnector, shopifyOrigin } from '../../src/connectors/shopify.ts';

const noPause = async () => {};
const answers = (...replies: SourceReply[]) => {
  const requests: SourceRequest[] = [];
  const transport: Transport = async (request) => {
    assertReadOnly(request);
    requests.push(structuredClone(request));
    return structuredClone(replies[requests.length - 1]);
  };
  return { transport, requests };
};
const ok = (body: unknown): SourceReply => ({ status: 200, body });
const folder = () => mkdtempSync(join(tmpdir(), 'samples-'));

describe('B17: only listed reads leave the panel', () => {
  const aishyp = (path: string) => ({ source: 'aishyp', method: 'POST', origin: 'https://backend.aishyp.com', path }) as const;
  it.each(['create', 'cancel', 'assign_courier', 'create_pickup', 'packaging_label'])('refuses AiShyp order/%s', (name) =>
    expect(() => assertReadOnly(aishyp(`/customer_api/order/${name}`))).toThrow('Refused'));
  it('refuses an unknown server, a Meta POST and a GraphQL mutation', () => {
    expect(() => assertReadOnly({ ...aishyp('/customer_api/order/track'), origin: 'https://example.com' })).toThrow('Refused');
    expect(() => assertReadOnly({ source: 'meta', method: 'POST', origin: 'https://graph.facebook.com', path: '/v27.0/act_1/insights?a=1' })).toThrow('Refused');
    const shopify = { source: 'shopify', method: 'POST', origin: 'https://a.myshopify.com', path: '/admin/api/2026-10/graphql.json' } as const;
    for (const query of ['mutation { x }', 'query A { x } mutation B { y }', '{ x }']) {
      expect(() => assertReadOnly({ ...shopify, json: { query } })).toThrow('Refused');
    }
    expect(() => assertReadOnly({ ...shopify, json: { query: 'query A { x }' } })).not.toThrow();
  });
});

describe('live calls', () => {
  const request: SourceRequest = {
    source: 'aishyp', method: 'POST', origin: 'https://testbe.aishyp.com', path: '/customer_api/order/track', headers: { 'x-api-key': 'KEY' }, json: {},
  };
  it('tries again after a server error', async () => {
    let calls = 0;
    const send = async () => new Response('{"a":1}', { status: (calls += 1) < 3 ? 503 : 200 });
    expect(await liveTransport(send, noPause)(request)).toEqual(ok({ a: 1 }));
    expect(calls).toBe(3);
  });
  it('never shows a key in an error (B13)', async () => {
    const send = async () => { throw new Error('failed with KEY'); };
    await expect(liveTransport(send, noPause)(request)).rejects.toThrow(/^Could not reach testbe\.aishyp\.com\.$/);
  });
});

describe('Shopify', () => {
  const item = (id: number) => ({ id: `gid://shopify/LineItem/${id}`, quantity: 1 });
  const page = (id: string, items: unknown[], next: string | null, moreItems = false) => ok({ data: { orders: {
    pageInfo: { hasNextPage: next !== null, endCursor: next },
    nodes: [{ id, name: '#1', lineItems: { pageInfo: { hasNextPage: moreItems, endCursor: 'i1' }, nodes: items } }],
  } } });
  const window = { by: 'updated_at', from: new Date('2026-12-01T00:00:00Z'), to: new Date('2026-12-02T00:00:00Z') } as const;
  const read = async (transport: Transport) => {
    const pages = [];
    for await (const orders of shopifyConnector({ transport, store: 'a', accessToken: 'T', pause: noPause }).orders(window, 20)) pages.push(orders);
    return pages.flat();
  };

  it('S13 exchanges the client ID and secret for a token', async () => {
    const { transport, requests } = answers(ok({ access_token: 'T', scope: 'read_orders,write_products', expires_in: 86399 }));
    const token = await requestShopifyToken(transport, 'https://My-Store.myshopify.com/admin', 'id', 'secret', new Date('2026-12-23T00:00:00Z'));
    expect(requests[0]).toMatchObject({ origin: 'https://my-store.myshopify.com', form: { grant_type: 'client_credentials' } });
    expect(token.expires_at.toISOString()).toBe('2026-12-23T23:59:59.000Z');
    expect(missingPermissions(token.permissions)).toEqual(['read_all_orders', 'read_inventory']);
  });
  it('explains a refused token without showing the secret', async () => {
    const { transport } = answers({ status: 400, body: 'Oauth error shop_not_permitted secret' });
    await expect(requestShopifyToken(transport, 'a', 'id', 'secret')).rejects.toThrow('not in the same Shopify organisation');
    expect(() => shopifyOrigin('my store')).toThrow('myshopify.com name');
  });
  it('S01 reads every page and every item of a long order', async () => {
    const { transport, requests } = answers(
      page('o1', [item(1)], 'c1', true),
      ok({ data: { order: { lineItems: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [item(2)] } } } }),
      page('o2', [item(3)], null),
    );
    const orders = await read(transport);
    expect(orders.map((order) => (order.lineItems as { nodes: unknown[] }).nodes.length)).toEqual([2, 1]);
    expect(requests[0].json).toMatchObject({ variables: {
      sort: 'UPDATED_AT', filter: "updated_at:>='2026-12-01T00:00:00.000Z' updated_at:<'2026-12-02T00:00:00.000Z'" } });
    expect(requests[2].json).toMatchObject({ variables: { after: 'c1' } });
  });
  it('waits when throttled and asks for less when a query is too large', async () => {
    const error = (code: string) => ok({ errors: [{ message: 'no', extensions: { code } }] });
    const { transport, requests } = answers(error('THROTTLED'), error('MAX_COST_EXCEEDED'), page('o1', [], null));
    expect(await read(transport)).toHaveLength(1);
    expect(requests.map((request) => (request.json as { variables: { first: number } }).variables.first)).toEqual([20, 20, 10]);
  });
  it('B28 asks for no name, phone, e-mail or street', async () => {
    const { transport, requests } = answers(page('o1', [], null));
    await read(transport);
    expect((requests[0].json as { query: string }).query).not.toMatch(/firstName|lastName|phone|email|address1|address2|\bcustomer\b/);
  });
});

describe('Meta', () => {
  const day = (n: number) => ({ date_start: '2026-12-01', date_stop: '2026-12-01', spend: `${n}.50`, account_currency: 'INR' });
  it('FB01 reads daily spend and follows the cursor', async () => {
    const { transport, requests } = answers(
      ok({ data: Array.from({ length: 100 }, (_, n) => day(n)), paging: { cursors: { after: 'c' }, next: 'https://x?access_token=T' } }),
      ok({ data: [day(100)], paging: { cursors: { after: 'd' } } }));
    const days = await metaConnector({ transport, accountId: 'act_12', accessToken: 'T' }).dailySpend('2026-01-01', '2026-12-01');
    expect(days).toHaveLength(101);
    expect(days[0]).toEqual({ date: '2026-12-01', spend: '0.50', currency: 'INR' });
    expect(new URLSearchParams(requests[1].path.split('?')[1]).get('after')).toBe('c');
    expect(requests.every((request) => !request.path.includes('access_token'))).toBe(true);
  });
  it('passes on the reason Meta gives, without the token', async () => {
    const { transport } = answers({ status: 403, body: { error: { message: 'No access for TOKEN9', code: 200 } } });
    await expect(metaConnector({ transport, accountId: '12', accessToken: 'TOKEN9' }).account())
      .rejects.toThrow('Meta refused the request (code 200): No access for [removed]');
  });
});

describe('AiShyp', () => {
  it('sends the AWBs as text when a list is refused, and finds order IDs', async () => {
    const { transport, requests } = answers({ status: 400, body: {} }, ok({ data: [{ orderUUID: 'abcd-1234-efgh' }] }));
    const reply = await aishypConnector({ transport, server: 'test', apiKey: 'K' }).track({ awbs: ['1', '2'] });
    expect(requests.map((request) => request.json)).toEqual([{ awbs: ['1', '2'] }, { awbs: '1,2' }]);
    expect(findUuids(reply.body)).toEqual(['abcd-1234-efgh']);
  });
});

describe('B14, B28: personal data never reaches a saved response', () => {
  // Made up. AiShyp's real fields are unknown, so this holds the shapes a courier service usually answers with.
  const made = { data: [{
    awbNumber: '14344942817736', clientRefrenceNumber: '#1001', orderUUID: '6f1c2d3e-aaaa', current_status: 'RTO Initiated',
    courierName: 'Delhivery', name: 'Asha Rao', customerName: 'Asha Rao', phone: 9876543210, altNo: '9876543210', createdBy: 'Asha Rao',
    created_at: '2026-12-01T10:00:00Z', eddMs: 1796083200000, weightKg: '0.5', codAmount: 999, pickupLocation: '12 MG Road',
    address: { line1: '12 MG Road', city: 'Pune', pinCode: '411001', nearby: 'Asha Stores' }, message: 'Call Asha',
    scans: [{ status: 'Delivered to Asha Rao', remark: 'Left with Asha', scanLocation: 'Asha Nagar' }, { status: 'Delivered to consignee' },
      { status: 'OTP sent to 98765 43210 and asha@example.com' }, 'Asha'],
  }] };
  const cleaned = clean('aishyp', made) as typeof made;
  it('removes names, numbers, e-mail, streets and free text', () =>
    expect(JSON.stringify(cleaned)).not.toMatch(/asha|rao|mg road|98765|example\.com/i));
  it('keeps what the status table and the parser need', () => {
    expect(cleaned.data[0]).toMatchObject({
      awbNumber: '14344942817736', clientRefrenceNumber: '#1001', orderUUID: '6f1c2d3e-aaaa', current_status: 'RTO Initiated',
      courierName: 'Delhivery', created_at: '2026-12-01T10:00:00Z', eddMs: 1796083200000, weightKg: '0.5', codAmount: 999,
      address: { city: 'Pune', pinCode: '411001' },
    });
    expect((cleaned.data[0].scans[1] as { status: string }).status).toBe('Delivered to consignee');
  });
  it('removes the token from Meta links, and tags and full pincodes from Shopify samples', () => {
    expect(clean('meta', { data: [], paging: { cursors: { after: 'c' }, next: 'https://x?access_token=T' } })).toEqual({ data: [], paging: { cursors: { after: 'c' } } });
    expect(clean('shopify', { tags: ['Asha'], shippingAddress: { zip: '411001' } })).toEqual({ tags: ['[removed]'], shippingAddress: { zip: '411000' } });
  });
});

describe('saved responses', () => {
  it('replays what was recorded, and never saves a key or a token request', async () => {
    const dir = folder();
    const { transport } = answers(
      ok({ access_token: 'TOKEN9', scope: '', expires_in: 86399 }), ok({ id: 'act_12', currency: 'INR', timezone_name: 'Asia/Kolkata' }));
    const recorder = recordingTransport(transport, dir);
    await requestShopifyToken(recorder, 'a', 'id', 'SECRET9');
    const live = await metaConnector({ transport: recorder, accountId: '12', accessToken: 'KEY9' }).account();

    expect(readdirSync(dir)).toHaveLength(1);
    expect(readFileSync(join(dir, readdirSync(dir)[0]), 'utf8')).not.toMatch(/TOKEN9|SECRET9|KEY9/);
    const replayed = metaConnector({ transport: replayTransport(dir), accountId: '12', accessToken: 'any' });
    expect(await replayed.account()).toEqual(live);
    await expect(replayed.dailySpend('2026-12-01', '2026-12-02')).rejects.toThrow('No saved response');
  });
});
