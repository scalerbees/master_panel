import type { Amount } from './money.ts';

/** The order side of the period inputs (SPEC.md section 5.4.1). */
export interface OrderInputs {
  total_orders: number;
  awb_orders: number;
  awaiting_awb: number;
  /** AWBs, not orders: an order can have a cancelled AWB and a live one (B35). */
  awb_cancelled_before_pickup: number;
  delivered_to_date: number;
  rto_to_date: number;
  lost: number;
  gross_value_awb: Amount;
  delivered_value_to_date: Amount;
  cost_awb: Amount;
  cost_delivered_to_date: Amount;
  cost_lost: Amount;
  refunds_credited: Amount;
  extra_charges: Amount;
}

/** Ad spend for the period's dates, as the platforms report it: without GST. */
export interface AdSpend {
  meta_spend_ex_gst: Amount;
  google_spend_ex_gst: Amount;
}

export interface Rates {
  flat_shipping_fee: Amount;
  /** A share: 0.03 is 3%. */
  commission_rate: Amount;
}

/** The part of a period that falls under one pair of rates. Most periods have one (B24). */
export interface RateShare extends Rates {
  /** AWBs that carry the fee, cancelled ones included. */
  awbs: number;
  gross_value: Amount;
  delivered_value: Amount;
}

export interface PeriodInputs extends OrderInputs {
  rates: RateShare[];
  /** The part of refunds_credited that waits for its ledger line (B22). */
  refunds_estimated: Amount;
  /** Orders with more than one AWB, for the owner to look at (O5). */
  orders_with_many_awbs: number;
}

/** Period inputs where one fee and one commission were in force throughout. */
export function withOneRate(inputs: OrderInputs, rates: Rates): PeriodInputs {
  return {
    ...inputs,
    rates: [{
      flat_shipping_fee: rates.flat_shipping_fee,
      commission_rate: rates.commission_rate,
      awbs: inputs.awb_orders + inputs.awb_cancelled_before_pickup,
      gross_value: inputs.gross_value_awb,
      delivered_value: inputs.delivered_value_to_date,
    }],
    refunds_estimated: 0,
    orders_with_many_awbs: 0,
  };
}
