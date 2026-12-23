// Layer 2: from period inputs to every P&L row (SPEC.md section 5.4.2).
import type { AdSpend, PeriodInputs } from './inputs.ts';
import { type Amount, Decimal, ratio, roundRupees, total } from './money.ts';

/** A week is one part. A predicted month has one for its settled weeks and one for each newer week (5.4.4). */
export type PeriodPart =
  | { status: 'settled'; inputs: PeriodInputs }
  | { status: 'predicted'; inputs: PeriodInputs; predicted_rto_pct: Amount };

/** Counts and whole rupees. Costs are negative, so Net Sum and Net Profit are plain sums. */
export interface PnlRows {
  total_orders: number;
  cancelled_orders: number;
  awaiting_awb: number;
  awb_generated_orders: number;
  in_transit_orders: number;
  delivered_orders: number;
  rto_orders: number;
  lost_orders: number;
  rto_pct: Decimal;
  delivered_pct: Decimal;
  gross_revenue: number;
  total_sales: number;
  shipping_charge: number;
  shipping_adjusted: number;
  marketing_spend: number;
  meta_spend: number;
  google_spend: number;
  scalerbees_fees: number;
  net_sum_a: number;
  product_cost_b: number;
  net_profit: number;
}

function resultsOf(part: PeriodPart) {
  const { inputs } = part;
  const awb = inputs.awb_orders;
  if (part.status === 'settled') {
    return {
      rto: awb - inputs.delivered_to_date - inputs.lost, // still in transit counts as RTO
      in_transit: 0,
      delivered: inputs.delivered_to_date,
      sales: new Decimal(inputs.delivered_value_to_date),
      cost: new Decimal(inputs.cost_delivered_to_date).plus(inputs.cost_lost),
      salesByRate: inputs.rates.map((share) => new Decimal(share.delivered_value)),
    };
  }
  const predicted = roundRupees(new Decimal(awb).times(part.predicted_rto_pct));
  // Never below the RTO already recorded, and never so high that deliveries already made disappear (P09).
  const rto = Math.min(Math.max(predicted, inputs.rto_to_date), awb - inputs.lost - inputs.delivered_to_date);
  const delivered = awb - rto - inputs.lost;
  const deliveredShare = (amount: Amount) => ratio(new Decimal(amount).times(delivered), awb);
  return {
    rto,
    in_transit: awb - inputs.delivered_to_date - inputs.rto_to_date - inputs.lost,
    delivered,
    sales: deliveredShare(inputs.gross_value_awb),
    cost: deliveredShare(inputs.cost_awb).plus(inputs.cost_lost),
    salesByRate: inputs.rates.map((share) => deliveredShare(share.gross_value)),
  };
}

export function computePnl(parts: PeriodPart[], spend: AdSpend, gstRate: Amount): PnlRows {
  const withGst = new Decimal(1).plus(gstRate);
  const results = parts.map(resultsOf);
  const count = (pick: (inputs: PeriodInputs) => number) => parts.reduce((sum, part) => sum + pick(part.inputs), 0);
  const money = (pick: (inputs: PeriodInputs) => Amount) => total(parts.map((part) => pick(part.inputs)));
  const result = (key: 'rto' | 'in_transit' | 'delivered') => results.reduce((sum, part) => sum + part[key], 0);

  const awb = count((i) => i.awb_orders);
  const rto = result('rto');
  const delivered = result('delivered');

  // Each rupee row is rounded once, from its unrounded total (B01).
  const total_sales = roundRupees(total(results.map((part) => part.sales)));
  const shipping_charge = roundRupees(
    total(parts.flatMap((part) => part.inputs.rates.map((r) => new Decimal(r.flat_shipping_fee).times(r.awbs)))).neg());
  const shipping_adjusted = roundRupees(money((i) => i.refunds_credited).minus(money((i) => i.extra_charges)));
  const meta_spend = roundRupees(new Decimal(spend.meta_spend_ex_gst).times(withGst).neg());
  const google_spend = roundRupees(new Decimal(spend.google_spend_ex_gst).times(withGst).neg());
  const marketing_spend = meta_spend + google_spend;

  // The commission on Total Sales, weighted by the sales under each rate (B24). With one rate this is
  // total_sales x fee_rate x (1 + gst_rate), exactly as the spec writes it.
  const salesByRate = results.flatMap((part) => part.salesByRate);
  const commission = total(parts.flatMap((part) => part.inputs.rates).map((r, i) => salesByRate[i].times(r.commission_rate)));
  const scalerbees_fees = roundRupees(ratio(commission.times(total_sales), total(salesByRate)).times(withGst).neg());

  // Everything after this is a sum of rounded rows, so the rows on screen always add up (B02).
  const net_sum_a = total_sales + shipping_charge + shipping_adjusted + marketing_spend + scalerbees_fees;
  const product_cost_b = roundRupees(total(results.map((part) => part.cost)).neg());
  const total_orders = count((i) => i.total_orders);

  return {
    total_orders,
    cancelled_orders: total_orders - awb,
    awaiting_awb: count((i) => i.awaiting_awb),
    awb_generated_orders: awb,
    in_transit_orders: result('in_transit'),
    delivered_orders: delivered,
    rto_orders: rto,
    lost_orders: count((i) => i.lost),
    rto_pct: ratio(rto, awb),
    delivered_pct: ratio(delivered, awb),
    gross_revenue: roundRupees(money((i) => i.gross_value_awb)),
    total_sales,
    shipping_charge,
    shipping_adjusted,
    marketing_spend,
    meta_spend,
    google_spend,
    scalerbees_fees,
    net_sum_a,
    product_cost_b,
    net_profit: net_sum_a + product_cost_b,
  };
}

/** The % under each rupee row: its share of Total Sales, or 0 when there are none (M21). */
export function shareOfSales(amount: number, totalSales: number): Decimal {
  return ratio(amount, totalSales);
}
