// The three cards of the home page (SPEC.md section 6).
import { type Amount, Decimal, ratio, roundRupees, total } from './money.ts';

export interface DayTotals {
  /** Orders placed that day that Shopify has not marked cancelled (F05), and their value. */
  orders: number;
  gross_revenue: Amount;
  ad_spend_ex_gst: Amount;
}

export function homeCard(days: DayTotals[], gstRate: Amount) {
  const orders = days.reduce((sum, day) => sum + day.orders, 0);
  const gross_revenue = roundRupees(total(days.map((day) => day.gross_revenue)));
  const ad_spend_incl_gst = roundRupees(
    total(days.map((day) => day.ad_spend_ex_gst)).times(new Decimal(1).plus(gstRate)));
  return {
    ad_spend_incl_gst,
    orders,
    gross_revenue,
    roas: ratio(gross_revenue, ad_spend_incl_gst).toDecimalPlaces(2).toNumber(),
    cost_per_order: roundRupees(ratio(ad_spend_incl_gst, orders)),
    avg_order_value: roundRupees(ratio(gross_revenue, orders)),
  };
}
