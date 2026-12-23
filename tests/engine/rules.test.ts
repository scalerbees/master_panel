import { describe, expect, it } from 'vitest';
import { aggregate, type EngineOrder, type EngineShipment } from '../../src/engine/aggregate.ts';
import { computePnl } from '../../src/engine/compute.ts';
import { homeCard } from '../../src/engine/home.ts';
import { type OrderInputs, withOneRate } from '../../src/engine/inputs.ts';
import { roundRupees } from '../../src/engine/money.ts';
import { monthPart, periodOfMonth, periodOfWeek, shownWeeks, weekStart } from '../../src/engine/periods.ts';
import { predictRto } from '../../src/engine/prediction.ts';
import { rateOn, unitCostToSave } from '../../src/engine/rates.ts';
import { orderState } from '../../src/engine/states.ts';

const TODAY = '2026-12-23';

describe('rounding (B01)', () => {
  it.each([[0.5, 1], [-0.5, -1], [2.5, 3], [-2.5, -3], ['1.4999', 1], [0, 0]])('%s becomes %d', (from, to) => {
    expect(Object.is(roundRupees(from), to)).toBe(true);
  });
});

describe('weeks and months (5.3)', () => {
  it.each([
    ['2026-12-14', 'predicted', '2027-01-04'], ['2026-12-07', 'predicted', '2026-12-28'],
    ['2026-11-30', 'settled', '2026-12-21'], ['2026-11-23', 'settled', '2026-12-14'],
    ['2026-11-16', 'settled', '2026-12-07'], ['2026-11-09', 'settled', '2026-11-30'],
    ['2026-12-21', 'running', '2027-01-11'],
  ])('week of %s is %s and settles on %s', (start, status, settlesOn) => {
    expect(periodOfWeek(start, TODAY, 2)).toMatchObject({ status, settles_on: settlesOn });
  });

  it('a week changes on a Monday, not before', () => {
    expect(periodOfWeek('2026-12-07', '2026-12-27', 2).status).toBe('predicted');
    expect(periodOfWeek('2026-12-07', '2026-12-28', 2).status).toBe('settled');
    expect(periodOfWeek('2026-12-21', '2026-12-28', 2).status).toBe('predicted');
  });

  it('shows six completed weeks, newest first, and none from before the go-live week (P05, B21)', () => {
    expect(shownWeeks(TODAY, '2026-01-01', 6)).toEqual(
      ['2026-12-14', '2026-12-07', '2026-11-30', '2026-11-23', '2026-11-16', '2026-11-09']);
    expect(shownWeeks(TODAY, '2026-12-02', 6)).toEqual(['2026-12-14', '2026-12-07', '2026-11-30']);
    expect(shownWeeks(TODAY, '2026-12-22', 6)).toEqual([]);
  });

  it.each([
    ['2026-12-31', 'running'], ['2027-01-01', 'predicted'], ['2027-01-09', 'predicted'], ['2027-01-10', 'settled'],
  ])('December on %s is %s (P12)', (today, status) => {
    expect(periodOfMonth('2026-12-01', today, 10)).toMatchObject({ status, settles_on: '2027-01-10', last_day: '2026-12-31' });
  });

  it('finds the Monday across a year end', () => expect(weekStart('2027-01-01')).toBe('2026-12-28'));

  it('in a predicted month, settled weeks count as they are and newer ones are predicted (5.4.4)', () => {
    const parts = ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'].map((w) =>
      monthPart(w, periodOfMonth('2026-12-01', '2027-01-01', 10), '2027-01-01', 2));
    expect(parts).toEqual(['settled', 'predicted', 'predicted', 'predicted']);
  });

  it('a settled month settles its last weeks too (B25)', () => {
    expect(periodOfWeek('2026-12-28', '2027-01-10', 2).status).toBe('predicted');
    expect(monthPart('2026-12-28', periodOfMonth('2026-12-01', '2027-01-10', 10), '2027-01-10', 2)).toBe('settled');
  });
});

const ship = (state: EngineShipment['state'], created_at = '2026-12-14T06:00:00Z', awb = `${state}-${created_at}`): EngineShipment =>
  ({ awb, state, created_at });

describe('order states (5.2)', () => {
  it.each<[string, boolean, EngineShipment[], string]>([
    ['cancelled in Shopify, no AWB', true, [], 'cancelled'],
    ['no AWB yet', false, [], 'awaiting_awb'],
    ['AWB cancelled before pickup', false, [ship('awb_cancelled')], 'awb_cancelled'],
    ['cancelled in both (B33)', true, [ship('awb_cancelled')], 'awb_cancelled'],
    ['cancelled in Shopify but the parcel is moving', true, [ship('in_transit')], 'in_transit'],
    ['delivered', false, [ship('delivered')], 'delivered'],
    ['returned', false, [ship('rto')], 'rto'],
    ['lost', false, [ship('lost')], 'lost'],
    ['a cancelled AWB, then a live one (B35)', false, [ship('awb_cancelled', '2026-12-15T06:00:00Z'), ship('delivered')], 'delivered'],
    ['two live AWBs: the newest counts (O5)', false, [ship('rto'), ship('in_transit', '2026-12-16T06:00:00Z')], 'in_transit'],
  ])('%s', (_name, cancelled, shipments, state) => {
    expect(orderState(cancelled, shipments)).toBe(state);
  });
});

const rates = { flat_shipping_fee: [{ starts_on: '2026-11-09', value: 90 }, { starts_on: '2027-01-01', value: 95 }],
  commission_rate: [{ starts_on: '2026-11-09', value: 0.03 }] };
const order = (id: string, extra: Partial<EngineOrder> = {}): EngineOrder => ({
  order_id: id, ist_date: '2026-12-14', is_test: false, is_cancelled: false, order_value: '1000.00',
  items: [{ unit_cost: '200.00', quantity: 2 }], shipments: [], ledger: [], ...extra,
});

describe('adding orders up (5.4.1)', () => {
  it('leaves out test orders', () => {
    expect(aggregate([order('1', { is_test: true, shipments: [ship('delivered')] })], rates).total_orders).toBe(0);
  });

  it('gives a cancelled AWB an estimated refund of the full fee until its ledger line arrives (B22, B23)', () => {
    const cancelled = { shipments: [ship('awb_cancelled', undefined, 'A1')] };
    const waiting = aggregate([order('1', cancelled)], rates);
    expect([Number(waiting.refunds_credited), Number(waiting.refunds_estimated)]).toEqual([90, 90]);
    const posted = aggregate([order('1', { ...cancelled, ledger: [{ awb: 'A1', type: 'refund', amount: '62.00' }] })], rates);
    expect([Number(posted.refunds_credited), Number(posted.refunds_estimated)]).toEqual([90, 0]);
    const rows = computePnl([{ status: 'settled', inputs: waiting }], { meta_spend_ex_gst: 0, google_spend_ex_gst: 0 }, 0.18);
    expect([rows.cancelled_orders, rows.shipping_charge, rows.shipping_adjusted, rows.net_profit]).toEqual([1, -90, 90, 0]);
  });

  it("passes other ledger lines on, and ignores AiShyp's own fee lines", () => {
    const inputs = aggregate([order('1', { shipments: [ship('lost', undefined, 'A1')], ledger: [
      { awb: 'A1', type: 'fee', amount: '-62.00' }, { awb: 'A1', type: 'weight_difference', amount: '-35.50' },
      { awb: 'A1', type: 'compensation', amount: '400.00' }, { awb: null, type: 'refund', amount: '20.00' },
    ] })], rates);
    expect([Number(inputs.refunds_credited), Number(inputs.extra_charges)]).toEqual([420, 35.5]);
  });

  it('charges both AWBs of a re-booked order and refunds the cancelled one (B35)', () => {
    const inputs = aggregate([order('1', { shipments: [ship('awb_cancelled'), ship('delivered', '2026-12-15T06:00:00Z')] })], rates);
    expect(inputs).toMatchObject({ total_orders: 1, awb_orders: 1, awb_cancelled_before_pickup: 1, delivered_to_date: 1, orders_with_many_awbs: 1 });
    const rows = computePnl([{ status: 'settled', inputs }], { meta_spend_ex_gst: 0, google_spend_ex_gst: 0 }, 0.18);
    expect([rows.shipping_charge, rows.shipping_adjusted]).toEqual([-180, 90]);
  });

  it('counts product cost for delivered and lost orders only (M19)', () => {
    const inputs = aggregate([order('1', { shipments: [ship('delivered')] }), order('2', { shipments: [ship('lost')] }),
      order('3', { shipments: [ship('rto')] })], rates);
    const rows = computePnl([{ status: 'settled', inputs }], { meta_spend_ex_gst: 0, google_spend_ex_gst: 0 }, 0.18);
    expect(rows.product_cost_b).toBe(-800);
  });
});

describe('rates by date (B10, B24)', () => {
  it('uses the value in force on the day', () => {
    expect(rateOn(rates.flat_shipping_fee, '2026-12-31')).toBe(90);
    expect(rateOn(rates.flat_shipping_fee, '2027-01-01')).toBe(95);
    expect(() => rateOn(rates.flat_shipping_fee, '2026-11-08')).toThrow('No rate');
  });

  it('charges each order its own rates when they change inside a week', () => {
    const changing = { flat_shipping_fee: rates.flat_shipping_fee, commission_rate: [{ starts_on: '2026-11-09', value: 0.03 }, { starts_on: '2027-01-01', value: 0.05 }] };
    const inputs = aggregate([
      order('1', { ist_date: '2026-12-31', shipments: [ship('delivered')] }),
      order('2', { ist_date: '2027-01-01', order_value: '3000.00', shipments: [ship('delivered')] }),
      order('3', { ist_date: '2027-01-02', order_value: '2000.00', shipments: [ship('rto')] }),
    ], changing);
    const spend = { meta_spend_ex_gst: 0, google_spend_ex_gst: 0 };
    const settled = computePnl([{ status: 'settled', inputs }], spend, 0.18);
    expect(settled.shipping_charge).toBe(-(90 + 95 + 95));
    expect(settled.scalerbees_fees).toBe(-Math.round((1000 * 0.03 + 3000 * 0.05) * 1.18));
    // Predicted: 1 of 3 returns, sales are 6000 x 2/3 = 4000, split 1000 to 5000 by gross revenue.
    const predicted = computePnl([{ status: 'predicted', inputs, predicted_rto_pct: 0.3 }], spend, 0.18);
    expect(predicted.total_sales).toBe(4000);
    expect(predicted.scalerbees_fees).toBe(-Math.round((4000 * (1000 * 0.03 + 5000 * 0.05)) / 6000 * 1.18));
  });

  it('a missing cost is 25% of the price after discounts, and is flagged (B09, B27)', () => {
    expect(unitCostToSave(null, '799.00', 0.25)).toEqual({ unit_cost: '199.75', cost_source: 'estimated' });
    expect(unitCostToSave('310.5', '799.00', 0.25)).toEqual({ unit_cost: '310.50', cost_source: 'shopify' });
  });
});

const inputs = (some: Partial<OrderInputs>): OrderInputs => ({
  total_orders: 0, awb_orders: 0, awaiting_awb: 0, awb_cancelled_before_pickup: 0, delivered_to_date: 0, rto_to_date: 0,
  lost: 0, gross_value_awb: 0, delivered_value_to_date: 0, cost_awb: 0, cost_delivered_to_date: 0, cost_lost: 0,
  refunds_credited: 0, extra_charges: 0, ...some,
});

describe('prediction (P09)', () => {
  const settledWeek = (week_start: string, awb_orders: number, delivered_to_date: number) =>
    ({ week_start, inputs: inputs({ awb_orders, delivered_to_date }) });
  it('is 35% with no settled week', () => {
    expect(predictRto([], 0.35)).toMatchObject({ method: 'default' });
    expect(predictRto([settledWeek('2026-11-30', 0, 0)], 0.35).predicted_rto_pct.toNumber()).toBe(0.35);
  });
  it('skips weeks with nothing shipped and averages the weekly percentages, not the totals (F06)', () => {
    const p = predictRto([settledWeek('2026-11-30', 10, 5), settledWeek('2026-11-23', 0, 0), settledWeek('2026-11-16', 1000, 900)], 0.35);
    expect(p.predicted_rto_pct.toNumber()).toBe(0.3);
  });
  it('uses only the four newest of the weeks it gets', () => {
    const p = predictRto(['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']
      .map((w, i) => settledWeek(w, 100, i === 0 ? 0 : 80)), 0.35);
    expect(p.predicted_rto_pct.toNumber()).toBe(0.2);
  });

  const predicted = (some: Partial<OrderInputs>, pct: number) => computePnl([{ status: 'predicted', predicted_rto_pct: pct,
    inputs: withOneRate(inputs(some), { flat_shipping_fee: 90, commission_rate: 0.03 }) }], { meta_spend_ex_gst: 0, google_spend_ex_gst: 0 }, 0.18);
  it('is never below the RTO already recorded', () => {
    expect(predicted({ total_orders: 10, awb_orders: 10, rto_to_date: 6 }, 0.3)).toMatchObject({ rto_orders: 6, delivered_orders: 4 });
  });
  it('never puts deliveries below those already made', () => {
    expect(predicted({ total_orders: 10, awb_orders: 10, delivered_to_date: 9 }, 0.3)).toMatchObject({ rto_orders: 1, delivered_orders: 9 });
  });
});

describe('empty periods', () => {
  it('show zeros, not errors', () => {
    const rows = computePnl([{ status: 'predicted', predicted_rto_pct: 0.35,
      inputs: withOneRate(inputs({}), { flat_shipping_fee: 90, commission_rate: 0.03 }) }], { meta_spend_ex_gst: 100, google_spend_ex_gst: 0 }, 0.18);
    expect(rows).toMatchObject({ total_sales: 0, scalerbees_fees: 0, shipping_charge: 0, net_profit: -118 });
    expect([rows.rto_pct.toNumber(), rows.delivered_pct.toNumber()]).toEqual([0, 0]);
    expect(Object.values(rows).some((value) => Object.is(value, -0))).toBe(false);
  });
  it('a home card with no orders or spend shows 0', () => {
    expect(homeCard([], 0.18)).toEqual({ ad_spend_incl_gst: 0, orders: 0, gross_revenue: 0, roas: 0, cost_per_order: 0, avg_order_value: 0 });
  });
});
