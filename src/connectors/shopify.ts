// Shopify, read through the GraphQL Admin API (S01 to S13). Field paths checked on 23 Dec 2026 against version 2026-10.
import { z } from 'zod';
import { SourceError, type SourceReply, type Transport } from './http.ts';

export const SHOPIFY_API_VERSION = '2026-10';
export const SHOPIFY_PERMISSIONS = ['read_orders', 'read_all_orders', 'read_products', 'read_inventory'] as const;

class TooCostly extends SourceError {}

export interface ShopifyToken { access_token: string; expires_at: Date; permissions: string[] }
export type ShopifyOrder = { id: string; name: string } & Record<string, unknown>;
export interface OrderWindow {
  /** Backfill reads by created date, every refresh by updated date (B30). */
  by: 'created_at' | 'updated_at';
  from: Date;
  to: Date;
}

export interface ShopifyConnector {
  /** Yields one page of orders at a time, oldest first, each with all its items. */
  orders(window: OrderWindow, pageSize?: number): AsyncGenerator<ShopifyOrder[]>;
  /** Yields the present cost of every variant, a page at a time. */
  variantCosts(): AsyncGenerator<VariantCost[]>;
  shop(): Promise<Shop>;
}
export interface VariantCost { variant_id: string; unit_cost: string | null; currency: string }
/** Permissions are read from Shopify, so they are also known for a store with an existing app token. */
export interface Shop { name: string; created_at: Date; currency: string; time_zone: string; permissions: string[] }

/** Accepts "my-store", "my-store.myshopify.com" or the full address. */
export function shopifyOrigin(store: string): string {
  const name = store.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/\.myshopify\.com$/, '');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
    throw new SourceError('shopify', 'The store name must be its myshopify.com name, such as my-store.myshopify.com.');
  }
  return `https://${name}.myshopify.com`;
}

const tokenReply = z.object({ access_token: z.string().min(1), scope: z.string().default(''), expires_in: z.number().positive() });

/** Exchanges an app's client ID and secret for a 24-hour token (S13). Shopify ignores a scope parameter, so none is sent. */
export async function requestShopifyToken(
  transport: Transport, store: string, clientId: string, clientSecret: string, now = new Date(),
): Promise<ShopifyToken> {
  const reply = await transport({
    source: 'shopify', method: 'POST', origin: shopifyOrigin(store), path: '/admin/oauth/access_token',
    form: { grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret },
  });
  const parsed = tokenReply.safeParse(reply.body);
  if (reply.status !== 200 || !parsed.success) {
    const text = JSON.stringify(reply.body);
    const known: [string, string][] = [
      ['shop_not_permitted', 'the app and the store are not in the same Shopify organisation (shop_not_permitted)'],
      ['app_not_installed', 'the app is not installed on this store (app_not_installed)'],
      ['invalid_client', 'the client ID or client secret is not right (invalid_client)'],
      ['application_cannot_be_found', 'no app has this client ID (application_cannot_be_found)'],
    ];
    const reason = known.find(([code]) => text.includes(code))?.[1] ?? 'Shopify refused the client ID and secret for this store';
    throw new SourceError('shopify', `Shopify gave no access token: ${reason}.`, reply.status);
  }
  const { access_token, scope, expires_in } = parsed.data;
  return { access_token, expires_at: new Date(now.getTime() + expires_in * 1000), permissions: scope.split(',').map((s) => s.trim()).filter(Boolean) };
}

/** The permissions the panel needs that a token lacks. A write permission includes its read permission. */
export function missingPermissions(granted: string[]): string[] {
  return SHOPIFY_PERMISSIONS.filter((name) => !granted.includes(name) && !granted.includes(name.replace('read_', 'write_')));
}

const MONEY = '{ shopMoney { amount currencyCode } }';
const ITEMS = `
  pageInfo { hasNextPage endCursor }
  nodes {
    id sku title quantity
    originalUnitPriceSet ${MONEY}
    discountedUnitPriceAfterAllDiscountsSet ${MONEY}
    variant { id inventoryItem { id unitCost { amount currencyCode } } }
  }`;

// No customer name, phone, e-mail or street is asked for (B28).
const ORDERS_QUERY = `query PanelOrders($first: Int!, $after: String, $filter: String!, $sort: OrderSortKeys!) {
  orders(first: $first, after: $after, query: $filter, sortKey: $sort) {
    pageInfo { hasNextPage endCursor }
    nodes {
      id legacyResourceId name createdAt updatedAt cancelledAt cancelReason test
      totalPriceSet ${MONEY}
      currentTotalPriceSet ${MONEY}
      totalRefundedSet ${MONEY}
      totalDiscountsSet ${MONEY}
      totalShippingPriceSet ${MONEY}
      totalTaxSet ${MONEY}
      paymentGatewayNames displayFinancialStatus
      shippingAddress { zip city province provinceCode }
      sourceName tags
      customerJourneySummary { ready lastVisit { source utmParameters { source medium campaign content term } } }
      lineItems(first: 25) {${ITEMS}}
    }
  }
}`;

const MORE_ITEMS_QUERY = `query PanelOrderItems($id: ID!, $after: String) {
  order(id: $id) { lineItems(first: 100, after: $after) {${ITEMS}} }
}`;

const VARIANTS_QUERY = `query PanelVariantCosts($after: String) {
  productVariants(first: 100, after: $after) {
    pageInfo { hasNextPage endCursor }
    nodes { id inventoryItem { unitCost { amount currencyCode } } }
  }
}`;

const SHOP_QUERY = `query PanelShop {
  shop { name createdAt currencyCode ianaTimezone }
  currentAppInstallation { accessScopes { handle } }
}`;

const pageInfo = z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable() });
const items = z.object({ pageInfo, nodes: z.array(z.unknown()) });
const ordersData = z.object({
  orders: z.object({ pageInfo, nodes: z.array(z.looseObject({ id: z.string(), name: z.string(), lineItems: items })) }),
});
const moreItemsData = z.object({ order: z.object({ lineItems: items }).nullable() });
const variantsData = z.object({ productVariants: z.object({ pageInfo, nodes: z.array(z.object({
  id: z.string(), inventoryItem: z.object({ unitCost: z.object({ amount: z.string(), currencyCode: z.string() }).nullable() }).nullable(),
})) }) });
const shopData = z.object({
  shop: z.object({ name: z.string(), createdAt: z.iso.datetime({ offset: true }), currencyCode: z.string(), ianaTimezone: z.string() }),
  currentAppInstallation: z.object({ accessScopes: z.array(z.object({ handle: z.string() })) }),
});
const graphqlError = z.array(z.looseObject({
  message: z.string(), extensions: z.looseObject({ code: z.string().optional() }).optional(),
}));

export function shopifyConnector(
  { transport, store, accessToken, pause = (ms: number) => new Promise((resolve) => { setTimeout(resolve, ms); }) }:
  { transport: Transport; store: string; accessToken: string; pause?: (ms: number) => Promise<unknown> },
): ShopifyConnector {
  const origin = shopifyOrigin(store);

  async function ask<T>(query: string, variables: Record<string, unknown>, shape: z.ZodType<T>): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      const reply: SourceReply = await transport({
        source: 'shopify', method: 'POST', origin, path: `/admin/api/${SHOPIFY_API_VERSION}/graphql.json`,
        headers: { 'X-Shopify-Access-Token': accessToken }, json: { query, variables },
      });
      if (reply.status === 401) throw new SourceError('shopify', 'Shopify did not accept the access token.', 401);
      const body = (typeof reply.body === 'object' && reply.body !== null ? reply.body : {}) as { data?: unknown; errors?: unknown };
      const errors = graphqlError.safeParse(body.errors);
      if (errors.success && errors.data.length > 0) {
        // Shopify refills its allowance every second, so a throttled query works again after a short wait.
        if (errors.data.some((error) => error.extensions?.code === 'THROTTLED') && attempt < 6) {
          await pause(2000 * attempt);
          continue;
        }
        const { message, extensions } = errors.data[0];
        if (extensions?.code === 'MAX_COST_EXCEEDED') throw new TooCostly('shopify', `Shopify says the query is too large: ${message}`, reply.status);
        throw new SourceError('shopify', `Shopify refused the query${extensions?.code ? ` (${extensions.code})` : ''}: ${message}`, reply.status);
      }
      if (reply.status !== 200) throw new SourceError('shopify', `Shopify answered with status ${reply.status}.`, reply.status);
      const parsed = shape.safeParse(body.data);
      if (!parsed.success) {
        throw new SourceError('shopify', `Shopify's answer has an unexpected shape at ${parsed.error.issues[0].path.join('.') || 'the top'}.`, reply.status);
      }
      return parsed.data;
    }
  }

  return {
    async *orders({ by, from, to }, pageSize = 25) {
      const filter = `${by}:>='${from.toISOString()}' ${by}:<'${to.toISOString()}'`;
      let after: string | null = null;
      let first = pageSize;
      for (;;) {
        let orders: z.infer<typeof ordersData>['orders'];
        try {
          ({ orders } = await ask(ORDERS_QUERY, { first, after, filter, sort: by.toUpperCase() }, ordersData));
        } catch (error) {
          // Shopify limits the size of one query, so ask for fewer orders at a time.
          if (!(error instanceof TooCostly) || first === 1) throw error;
          first = Math.floor(first / 2);
          continue;
        }
        for (const order of orders.nodes) {
          let { pageInfo: more } = order.lineItems;
          while (more.hasNextPage) {
            const { order: rest }: z.infer<typeof moreItemsData> = await ask(
              MORE_ITEMS_QUERY, { id: order.id, after: more.endCursor }, moreItemsData);
            if (!rest) break;
            order.lineItems.nodes.push(...rest.lineItems.nodes);
            more = rest.lineItems.pageInfo;
          }
          order.lineItems.pageInfo = more;
        }
        if (orders.nodes.length > 0) yield orders.nodes;
        if (!orders.pageInfo.hasNextPage) return;
        after = orders.pageInfo.endCursor;
      }
    },
    async *variantCosts() {
      let after: string | null = null;
      for (;;) {
        const { productVariants }: z.infer<typeof variantsData> = await ask(VARIANTS_QUERY, { after }, variantsData);
        yield productVariants.nodes.map(({ id, inventoryItem }) => ({
          variant_id: id, unit_cost: inventoryItem?.unitCost?.amount ?? null, currency: inventoryItem?.unitCost?.currencyCode ?? 'INR',
        }));
        if (!productVariants.pageInfo.hasNextPage) return;
        after = productVariants.pageInfo.endCursor;
      }
    },
    async shop() {
      const { shop, currentAppInstallation } = await ask(SHOP_QUERY, {}, shopData);
      return {
        name: shop.name, created_at: new Date(shop.createdAt), currency: shop.currencyCode, time_zone: shop.ianaTimezone,
        permissions: currentAppInstallation.accessScopes.map(({ handle }) => handle),
      };
    },
  };
}
