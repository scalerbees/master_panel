// Layer 1: from orders to the inputs of one period (SPEC.md section 5.4.1).
import type { PeriodInputs, RateShare } from './inputs.ts';
import { type Amount, Decimal, total } from './money.ts';
import { type DatedRate, rateOn } from './rates.ts';
import { orderState, type ShipmentState } from './states.ts';

export interface EngineShipment {
  awb: string;
  state: ShipmentState;
  created_at: string | Date | null;
}

export interface EngineLedgerLine {
  awb: string | null;
  type: 'fee' | 'refund' | 'weight_difference' | 'compensation' | 'other';
  /** Positive is money back to the seller, negative is a charge. */
  amount: Amount;
}

export interface EngineOrder {
  order_id: string;
  ist_date: string;
  is_test: boolean;
  is_cancelled: boolean;
  order_value: Amount;
  items: { unit_cost: Amount; quantity: number }[];
  shipments: EngineShipment[];
  ledger: EngineLedgerLine[];
}

export interface SellerRates {
  flat_shipping_fee: DatedRate[];
  commission_rate: DatedRate[];
}

/** Shipping Adjusted for one order: refunds, charges, and the part still waiting for a ledger line. */
export function orderAdjustments(order: EngineOrder, fee: Amount) {
  const cancelledAwbs = new Set(order.shipments.filter((s) => s.state === 'awb_cancelled').map((s) => s.awb));
  const isRefundOfCancelled = (line: EngineLedgerLine) =>
    line.type === 'refund' && line.awb !== null && cancelledAwbs.has(line.awb);

  const posted = new Set(order.ledger.filter(isRefundOfCancelled).map((line) => line.awb));
  // A cancelled AWB is refunded at the fee the seller was charged, whatever AiShyp paid back (B22, B23).
  const refundOfFees = new Decimal(fee).times(cancelledAwbs.size);
  // The fee itself is our flat fee (M13), so AiShyp's own fee lines are left out.
  const passedOn = order.ledger
    .filter((line) => line.type !== 'fee' && !isRefundOfCancelled(line))
    .map((line) => new Decimal(line.amount));
  return {
    credited: refundOfFees.plus(total(passedOn.filter((amount) => amount.isPositive()))),
    charged: total(passedOn.filter((amount) => amount.isNegative())).abs(),
    estimated: new Decimal(fee).times(cancelledAwbs.size - posted.size),
  };
}

export function aggregate(orders: EngineOrder[], rates: SellerRates): PeriodInputs {
  const counts = {
    total_orders: 0, awb_orders: 0, awaiting_awb: 0, awb_cancelled_before_pickup: 0,
    delivered_to_date: 0, rto_to_date: 0, lost: 0, orders_with_many_awbs: 0,
  };
  const zero = new Decimal(0);
  const money = {
    gross_value_awb: zero, delivered_value_to_date: zero, cost_awb: zero, cost_delivered_to_date: zero,
    cost_lost: zero, refunds_credited: zero, extra_charges: zero, refunds_estimated: zero,
  };
  const add = (key: keyof typeof money, amount: Amount) => { money[key] = money[key].plus(amount); };
  const shares = new Map<string, RateShare>();

  for (const order of orders) {
    if (order.is_test) continue;
    counts.total_orders += 1;
    const state = orderState(order.is_cancelled, order.shipments);
    if (state === 'awaiting_awb') counts.awaiting_awb += 1;
    // Nothing below applies to an order that never had an AWB.
    if (order.shipments.length === 0) continue;

    if (order.shipments.length > 1) counts.orders_with_many_awbs += 1;
    counts.awb_cancelled_before_pickup += order.shipments.filter((s) => s.state === 'awb_cancelled').length;
    const flat_shipping_fee = rateOn(rates.flat_shipping_fee, order.ist_date);
    const commission_rate = rateOn(rates.commission_rate, order.ist_date);
    const key = `${flat_shipping_fee}|${commission_rate}`;
    const share = shares.get(key) ?? { flat_shipping_fee, commission_rate, awbs: 0, gross_value: zero, delivered_value: zero };
    shares.set(key, share);
    share.awbs += order.shipments.length;

    const adjustments = orderAdjustments(order, flat_shipping_fee);
    add('refunds_credited', adjustments.credited);
    add('extra_charges', adjustments.charged);
    add('refunds_estimated', adjustments.estimated);
    if (state === 'awb_cancelled') continue;

    const cost = total(order.items.map((item) => new Decimal(item.unit_cost).times(item.quantity)));
    counts.awb_orders += 1;
    add('gross_value_awb', order.order_value);
    add('cost_awb', cost);
    share.gross_value = new Decimal(share.gross_value).plus(order.order_value);
    if (state === 'delivered') {
      counts.delivered_to_date += 1;
      add('delivered_value_to_date', order.order_value);
      add('cost_delivered_to_date', cost);
      share.delivered_value = new Decimal(share.delivered_value).plus(order.order_value);
    } else if (state === 'rto') {
      counts.rto_to_date += 1;
    } else if (state === 'lost') {
      counts.lost += 1;
      add('cost_lost', cost);
    }
  }
  return { ...counts, ...money, rates: [...shares.values()] };
}
