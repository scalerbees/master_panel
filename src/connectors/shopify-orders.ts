// From a Shopify order to our own rows. A plain function, so parsing can be run again from the raw copy (B07).
import { z } from 'zod';

const money = z.object({ shopMoney: z.object({ amount: z.string(), currencyCode: z.string() }) });
const moment = z.iso.datetime({ offset: true }).transform((text) => new Date(text));

const order = z.object({
  id: z.string(), legacyResourceId: z.string(), name: z.string(),
  createdAt: moment, updatedAt: moment, cancelledAt: moment.nullable(), cancelReason: z.string().nullable(), test: z.boolean(),
  totalPriceSet: money, currentTotalPriceSet: money, totalRefundedSet: money, totalDiscountsSet: money.nullable(),
  totalShippingPriceSet: money, totalTaxSet: money.nullable(),
  paymentGatewayNames: z.array(z.string()), displayFinancialStatus: z.string().nullable(),
  shippingAddress: z.object({ zip: z.string().nullable(), city: z.string().nullable(), province: z.string().nullable() }).nullable(),
  sourceName: z.string().nullable(), tags: z.array(z.string()),
  customerJourneySummary: z.object({ lastVisit: z.object({ source: z.string(), utmParameters: z.record(z.string(), z.string().nullable()).nullable() }).nullable() }).nullable(),
  lineItems: z.object({ nodes: z.array(z.object({
    id: z.string(), sku: z.string().nullable(), title: z.string(), quantity: z.int(),
    originalUnitPriceSet: money, discountedUnitPriceAfterAllDiscountsSet: money,
    variant: z.object({ id: z.string(), inventoryItem: z.object({ unitCost: z.object({ amount: z.string() }).nullable() }).nullable() }).nullable(),
  })) }),
});

const isCod = (gateway: string) => /cash[\s_-]*on[\s_-]*delivery|\bcod\b/i.test(gateway);

export function parseShopifyOrder(payload: unknown) {
  const o = order.parse(payload);
  const amount = (value: z.infer<typeof money> | null) => value?.shopMoney.amount ?? null;
  const cod = o.paymentGatewayNames.filter(isCod).length;
  return {
    order: {
      order_id: o.id, legacy_id: o.legacyResourceId, name: o.name, created_at: o.createdAt, updated_at: o.updatedAt,
      cancelled_at: o.cancelledAt, cancel_reason: o.cancelReason, is_test: o.test,
      order_value: o.totalPriceSet.shopMoney.amount, currency: o.totalPriceSet.shopMoney.currencyCode,
      current_total: amount(o.currentTotalPriceSet), refunded_total: amount(o.totalRefundedSet), discount: amount(o.totalDiscountsSet),
      shipping_charged: amount(o.totalShippingPriceSet), tax: amount(o.totalTaxSet),
      payment_mode: o.paymentGatewayNames.length === 0 ? null : cod === 0 ? 'prepaid' : cod === o.paymentGatewayNames.length ? 'cod' : 'partial_cod',
      financial_status: o.displayFinancialStatus, pincode: o.shippingAddress?.zip ?? null, city: o.shippingAddress?.city ?? null,
      state: o.shippingAddress?.province ?? null, sales_channel: o.sourceName,
      utm: o.customerJourneySummary?.lastVisit?.utmParameters ?? null, tags: o.tags,
    },
    items: o.lineItems.nodes.map((item) => ({
      line_item_id: item.id, order_id: o.id, variant_id: item.variant?.id ?? null, sku: item.sku, title: item.title, quantity: item.quantity,
      selling_price: item.originalUnitPriceSet.shopMoney.amount,
      discounted_price: item.discountedUnitPriceAfterAllDiscountsSet.shopMoney.amount,
      shopify_cost: item.variant?.inventoryItem?.unitCost?.amount ?? null,
    })),
  };
}
