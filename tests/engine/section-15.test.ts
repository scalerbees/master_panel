// The contract: SPEC.md section 15, to the rupee. Never change an expected number to make a test pass.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computePnl, type PnlRows, type PeriodPart, shareOfSales } from '../../src/engine/compute.ts';
import { homeCard } from '../../src/engine/home.ts';
import { type AdSpend, type OrderInputs, withOneRate } from '../../src/engine/inputs.ts';
import { settledRtoPct, predictRto } from '../../src/engine/prediction.ts';

type Inputs = OrderInputs & AdSpend;
interface Week {
  label: string; week_start: string; week_end: string; status: 'Predicted' | 'Settled';
  settled_rto_pct: number | null; predicted_rto_pct: number | null;
  inputs: Inputs; expected: Record<string, number>;
}
const read = (name: string) => JSON.parse(readFileSync(`docs/fixtures/${name}`, 'utf8'));
const fixture = read('pnl_fixtures.json');
const weeks: Week[] = fixture.weeks;
const { gst_rate, fee_rate, flat_shipping_fee, default_rto_pct } = fixture.settings;

const prediction = predictRto(
  weeks.filter((week) => week.status === 'Settled').map((week) => ({ week_start: week.week_start, inputs: week.inputs })),
  default_rto_pct,
);

function pnlOf(week: Week): PnlRows {
  const inputs = withOneRate(week.inputs, { flat_shipping_fee, commission_rate: fee_rate });
  const part: PeriodPart = week.status === 'Settled'
    ? { status: 'settled', inputs }
    : { status: 'predicted', inputs, predicted_rto_pct: prediction.predicted_rto_pct };
  return computePnl([part], week.inputs, gst_rate);
}
const week = (label: string) => weeks.find((w) => w.label === label)!;
const sixDecimals = (value: { toFixed(places: number): string }) => Number(value.toFixed(6));

describe.each(weeks)('expected P&L of $label (15.2)', (w) => {
  const rows = pnlOf(w) as unknown as Record<string, number>;
  it.each(Object.entries(w.expected))('%s is %d', (key, expected) => {
    if (key === 'rto_pct' || key === 'delivered_pct') {
      expect(sixDecimals(rows[key] as never)).toBe(expected);
    } else if (key.endsWith('_pct')) {
      const amount = rows[key.slice(0, -4)];
      expect(sixDecimals(shareOfSales(amount, rows.total_sales))).toBe(expected);
    } else {
      expect(rows[key]).toBe(expected);
    }
  });
});

describe('predicted RTO % (15.1)', () => {
  it.each(weeks.filter((w) => w.settled_rto_pct !== null))('settled RTO % of $label', (w) => {
    expect(sixDecimals(settledRtoPct(w.inputs)!)).toBe(w.settled_rto_pct);
  });
  it('W-1 and W-2 use the average of the four settled weeks', () => {
    expect(sixDecimals(prediction.predicted_rto_pct)).toBe(week('W-1').predicted_rto_pct);
    expect(sixDecimals(prediction.predicted_rto_pct)).toBe(week('W-2').predicted_rto_pct);
  });
});

describe('home cards (15.3)', () => {
  it.each(Object.entries<Record<string, number | string>>(fixture.home_cards_expected))('%s', (_name, card) => {
    const days = fixture.daily.filter((day: { date: string }) => day.date >= String(card.from) && day.date <= String(card.to));
    const found = homeCard(days.map((day: Record<string, number>) => ({
      orders: day.orders_not_cancelled, gross_revenue: day.gross_revenue, ad_spend_ex_gst: day.meta_spend_ex_gst,
    })), gst_rate);
    const { from, to, ...expected } = card;
    expect([from <= to, found]).toEqual([true, expected]);
  });

  it.each(fixture.daily as Record<string, number>[])('ad spend with GST on $date', (day) => {
    const card = homeCard([{ orders: 1, gross_revenue: 0, ad_spend_ex_gst: day.meta_spend_ex_gst }], gst_rate);
    expect(card.ad_spend_incl_gst).toBe(day.ad_spend_incl_gst);
  });
});

const example = fixture.worked_example;
const examplePnl = (() => {
  const i = example.inputs;
  const awb = i['Total orders'] - i['Cancelled orders'];
  const delivered = awb * i['Share of shipped orders delivered'];
  const value = i['Average order value (₹)'];
  const cost = i['Product cost per delivered order (₹)'];
  const inputs: OrderInputs = {
    total_orders: i['Total orders'], awb_orders: awb, awaiting_awb: 0, awb_cancelled_before_pickup: 0,
    delivered_to_date: delivered, rto_to_date: awb - delivered, lost: 0,
    gross_value_awb: awb * value, delivered_value_to_date: delivered * value,
    cost_awb: awb * cost, cost_delivered_to_date: delivered * cost, cost_lost: 0,
    refunds_credited: i['Shipping adjustments, net (₹)'], extra_charges: 0,
  };
  return computePnl([{ status: 'settled', inputs: withOneRate(inputs, {
    flat_shipping_fee: i['Flat shipping fee per AWB (₹)'], commission_rate: i['Scalerbees fee rate, before GST'],
  }) }], { meta_spend_ex_gst: i['Meta ad spend, excluding GST (₹)'], google_spend_ex_gst: 0 }, i['GST rate']);
})();

it("the worked example from the owner's brief (15.4)", () => {
  const r = examplePnl;
  expect({
    'Total Orders': r.total_orders, 'Cancelled Orders': r.cancelled_orders, 'AWB Generated Orders': r.awb_generated_orders,
    'Delivered Orders': r.delivered_orders, 'RTO Orders': r.rto_orders, 'RTO %': r.rto_pct.toNumber(),
    'Gross Revenue (shipped orders)': r.gross_revenue, 'Total Sales (delivered orders)': r.total_sales,
    'Shipping Charge': r.shipping_charge, 'Shipping Adjusted': r.shipping_adjusted, 'Marketing Spend*': r.marketing_spend,
    'Scalerbees Fees': r.scalerbees_fees, 'Net Sum [A]': r.net_sum_a, 'Product Cost [B]': r.product_cost_b,
    'Net Profit [A+B]': r.net_profit,
  }).toEqual(example.expected);
});

describe('checks the build must pass (15.5)', () => {
  const w1 = pnlOf(week('W-1'));
  const w3 = pnlOf(week('W-3'));
  it('T1 worked example: Net Profit', () => expect(examplePnl.net_profit).toBe(2357));
  it('T2 worked example: Net Profit %', () =>
    expect(shareOfSales(examplePnl.net_profit, examplePnl.total_sales).times(100).toFixed(2)).toBe('5.24'));
  it('T3 W-3 Net Profit', () => expect(w3.net_profit).toBe(13422));
  it('T4 W-1 RTO Orders', () => expect(w1.rto_orders).toBe(57));
  it('T5 W-1 Net Profit', () => expect(w1.net_profit).toBe(17723));
  it('T6 Total Orders = Cancelled + AWB Generated', () =>
    expect(w1.total_orders).toBe(w1.cancelled_orders + w1.awb_generated_orders));
  it.each([w1, w3])('T7 AWB Generated = Delivered + RTO + Lost', (r) =>
    expect(r.awb_generated_orders).toBe(r.delivered_orders + r.rto_orders + r.lost_orders));
  it('T8 a settled week counts what is still in transit as RTO', () => {
    const i = week('W-3').inputs;
    const inTransit = i.awb_orders - i.delivered_to_date - i.rto_to_date - i.lost;
    expect(inTransit).toBeGreaterThan(0);
    expect(w3.rto_orders).toBe(i.rto_to_date + inTransit);
  });
  it('T9 Net Profit is the sum of its rows', () =>
    expect(w3.net_profit).toBe(w3.total_sales + w3.shipping_charge + w3.shipping_adjusted + w3.marketing_spend
      + w3.scalerbees_fees + w3.product_cost_b));
});

describe('the worked monthly example (B44, waiting for approval)', () => {
  const monthly = read('monthly_example.json');
  it.each(['on_1_january', 'on_10_january'])('%s', (day) => {
    const { parts, month_spend, expected } = monthly[day];
    const rates = { flat_shipping_fee: monthly.settings.flat_shipping_fee, commission_rate: monthly.settings.fee_rate };
    const rows = computePnl(parts.map((part: { status: 'settled' | 'predicted'; inputs: OrderInputs }) => ({
      status: part.status, inputs: withOneRate(part.inputs, rates), predicted_rto_pct: monthly.predicted_rto_pct,
    })), month_spend, monthly.settings.gst_rate);
    expect(rows).toMatchObject(expected);
  });
});
