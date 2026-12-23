// Makes made-up orders whose totals are exactly the period inputs of SPEC.md section 15.
// The same input always gives the same orders. Plain functions, no database.

export interface WeekInputs {
  total_orders: number;
  awb_orders: number;
  awaiting_awb: number;
  awb_cancelled_before_pickup: number;
  delivered_to_date: number;
  rto_to_date: number;
  lost: number;
  gross_value_awb: number;
  delivered_value_to_date: number;
  cost_awb: number;
  cost_delivered_to_date: number;
  cost_lost: number;
  refunds_credited: number;
  extra_charges: number;
  meta_spend_ex_gst: number;
}

export interface SampleWeek {
  week_start: string;
  inputs: WeekInputs;
}

export interface SampleDay {
  date: string;
  meta_spend_ex_gst: number;
  orders_placed: number;
  cancelled_in_shopify: number;
  orders_not_cancelled: number;
  gross_revenue: number;
}

export type SampleState = 'cancelled' | 'awaiting_awb' | 'awb_cancelled' | 'in_transit' | 'delivered' | 'rto' | 'lost';

export interface SampleOrder {
  date: string;
  minuteOfDay: number;
  state: SampleState;
  value: number;
  cost: number;
}

export interface SampleLedgerLine {
  order: SampleOrder;
  type: 'refund' | 'compensation' | 'weight_difference';
  amount: number;
}

export interface SampleData {
  orders: SampleOrder[];
  ledger: SampleLedgerLine[];
  spend: { date: string; amount: number }[];
}

/** Repeatable numbers from 0 to 1. */
function makeRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export const sum = (numbers: number[]): number => numbers.reduce((total, n) => total + n, 0);

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Splits a whole number by weight into whole numbers that add up to it exactly. */
export function split(total: number, weights: number[]): number[] {
  const all = sum(weights);
  if (all === 0) {
    if (total !== 0) throw new Error(`Nothing to split ${total} over.`);
    return weights.map(() => 0);
  }
  let used = 0;
  let given = 0;
  return weights.map((weight) => {
    used += weight;
    const upTo = Math.round((total * used) / all);
    const part = upTo - given;
    given = upTo;
    return part;
  });
}

/** Fills in the days of a week that the daily table does not cover, from what is left of the week. */
function daysOfWeek(week: SampleWeek, known: Map<string, SampleDay>): SampleDay[] {
  const { inputs } = week;
  const dates = Array.from({ length: 7 }, (_, i) => addDays(week.week_start, i));
  const given = dates.flatMap((date) => known.get(date) ?? []);
  const open = dates.filter((date) => !known.has(date));
  const rest = (total: number, key: Exclude<keyof SampleDay, 'date'>) => total - sum(given.map((day) => day[key]));

  const placedAndKept = inputs.awb_orders + inputs.awaiting_awb;
  const averageValue = inputs.awb_orders ? inputs.gross_value_awb / inputs.awb_orders : 0;
  const revenue = inputs.gross_value_awb + Math.round(averageValue * inputs.awaiting_awb);
  const even = open.map(() => 1);
  const kept = split(rest(placedAndKept, 'orders_not_cancelled'), even);
  const cancelled = split(rest(inputs.total_orders - placedAndKept, 'cancelled_in_shopify'), even);
  const money = open.length ? split(rest(revenue, 'gross_revenue'), kept) : [];
  const spend = open.length ? split(rest(inputs.meta_spend_ex_gst, 'meta_spend_ex_gst'), even) : [];
  const made = open.map((date, i): SampleDay => ({
    date,
    meta_spend_ex_gst: spend[i],
    orders_placed: kept[i] + cancelled[i],
    cancelled_in_shopify: cancelled[i],
    orders_not_cancelled: kept[i],
    gross_revenue: money[i],
  }));
  return [...given, ...made].sort((a, b) => a.date.localeCompare(b.date));
}

/** Gives a group of orders values that vary but add up to the total. */
function giveValues(orders: SampleOrder[], total: number, random: () => number): void {
  const parts = split(total, orders.map(() => 0.75 + random() * 0.5));
  orders.forEach((order, i) => { order.value = parts[i]; });
}

function giveCosts(orders: SampleOrder[], total: number): void {
  const parts = split(total, orders.map((order) => order.value));
  orders.forEach((order, i) => { order.cost = parts[i]; });
}

/** Values where each day adds up to its revenue and delivered orders add up to their own total. */
function fitValues(days: SampleDay[], shipped: SampleOrder[], deliveredTotal: number, random: () => number): void {
  const cells = days.map((day) => {
    const ofDay = shipped.filter((order) => order.date === day.date);
    return {
      total: day.gross_revenue,
      delivered: ofDay.filter((order) => order.state === 'delivered'),
      other: ofDay.filter((order) => order.state !== 'delivered'),
    };
  });
  // Days of one kind only are fixed by their total. The rest share what is left.
  const fixed = (cell: (typeof cells)[number]) => !cell.delivered.length || !cell.other.length;
  const mixed = cells.filter((cell) => !fixed(cell));
  const left = deliveredTotal - sum(cells.filter((c) => fixed(c) && c.delivered.length).map((c) => c.total));
  const naturalShare = mixed.map((c) => (c.total * c.delivered.length) / (c.delivered.length + c.other.length));
  const correction = split(left - sum(naturalShare.map(Math.round)), mixed.map((c) => c.delivered.length));
  for (const cell of cells) {
    const at = mixed.indexOf(cell);
    const delivered = at >= 0 ? Math.round(naturalShare[at]) + correction[at] : cell.delivered.length ? cell.total : 0;
    giveValues(cell.delivered, delivered, random);
    giveValues(cell.other, cell.total - delivered, random);
  }
}

function makeWeek(week: SampleWeek, known: Map<string, SampleDay>, fee: number, random: () => number): SampleData {
  const { inputs } = week;
  const days = daysOfWeek(week, known);
  const inTransit = inputs.awb_orders - inputs.delivered_to_date - inputs.rto_to_date - inputs.lost;
  const cancelledPlain = inputs.total_orders - inputs.awb_orders - inputs.awaiting_awb - inputs.awb_cancelled_before_pickup;
  const repeat = (state: SampleState, times: number) => Array<SampleState>(times).fill(state);

  // An AWB cancelled before pickup belongs to an order that is also cancelled in Shopify.
  const keptStates = shuffle([
    ...repeat('delivered', inputs.delivered_to_date), ...repeat('rto', inputs.rto_to_date),
    ...repeat('lost', inputs.lost), ...repeat('in_transit', inTransit), ...repeat('awaiting_awb', inputs.awaiting_awb),
  ], random);
  const cancelledStates = shuffle([
    ...repeat('cancelled', cancelledPlain), ...repeat('awb_cancelled', inputs.awb_cancelled_before_pickup),
  ], random);

  const orders: SampleOrder[] = [];
  for (const day of days) {
    const states = [
      ...keptStates.splice(0, day.orders_not_cancelled),
      ...cancelledStates.splice(0, day.cancelled_in_shopify),
    ];
    for (const state of states) {
      orders.push({ date: day.date, minuteOfDay: 480 + Math.floor(random() * 900), state, value: 0, cost: 0 });
    }
  }

  const of = (...states: SampleState[]) => orders.filter((order) => states.includes(order.state));
  const shipped = of('delivered', 'rto', 'lost', 'in_transit');
  const awaiting = of('awaiting_awb');
  const revenue = sum(days.map((day) => day.gross_revenue));
  giveValues(awaiting, revenue - inputs.gross_value_awb, random);
  const shippedDays = days.map((day) => ({
    ...day,
    gross_revenue: day.gross_revenue - sum(awaiting.filter((o) => o.date === day.date).map((o) => o.value)),
  }));
  fitValues(shippedDays, shipped, inputs.delivered_value_to_date, random);
  const never = of('cancelled', 'awb_cancelled');
  giveValues(never, never.length * 1000, random);

  giveCosts(of('delivered'), inputs.cost_delivered_to_date);
  giveCosts(of('lost'), inputs.cost_lost);
  giveCosts(of('rto', 'in_transit'), inputs.cost_awb - inputs.cost_delivered_to_date - inputs.cost_lost);
  for (const order of of('awaiting_awb', 'cancelled', 'awb_cancelled')) order.cost = Math.round(order.value * 0.4);

  const refunds = of('awb_cancelled').map((order): SampleLedgerLine => ({ order, type: 'refund', amount: fee }));
  const compensation = split(
    inputs.refunds_credited - fee * refunds.length, of('lost').map(() => 1),
  ).map((amount, i): SampleLedgerLine => ({ order: of('lost')[i], type: 'compensation', amount }));
  const charged = inputs.extra_charges ? of('delivered').slice(0, 2) : [];
  const charges = split(inputs.extra_charges, charged.map(() => 1))
    .map((amount, i): SampleLedgerLine => ({ order: charged[i], type: 'weight_difference', amount: -amount }));

  return {
    orders,
    ledger: [...refunds, ...compensation, ...charges],
    spend: days.map((day) => ({ date: day.date, amount: day.meta_spend_ex_gst })),
  };
}

/** Days after the last full week: placed orders, not shipped yet. */
function makeRunningDay(day: SampleDay, random: () => number): SampleData {
  const make = (state: SampleState, times: number) => Array.from({ length: times }, (): SampleOrder => (
    // Before 2 PM, because the last of these days is still running.
    { date: day.date, minuteOfDay: 60 + Math.floor(random() * 770), state, value: 0, cost: 0 }
  ));
  const kept = make('awaiting_awb', day.orders_not_cancelled);
  const cancelled = make('cancelled', day.cancelled_in_shopify);
  giveValues(kept, day.gross_revenue, random);
  giveValues(cancelled, cancelled.length * 1000, random);
  const orders = [...kept, ...cancelled];
  for (const order of orders) order.cost = Math.round(order.value * 0.4);
  return { orders, ledger: [], spend: [{ date: day.date, amount: day.meta_spend_ex_gst }] };
}

export function makeSample(weeks: SampleWeek[], daily: SampleDay[], fee: number, seed: number): SampleData {
  const random = makeRandom(seed);
  const known = new Map(daily.map((day) => [day.date, day]));
  const oldestFirst = [...weeks].sort((a, b) => a.week_start.localeCompare(b.week_start));
  const afterLastWeek = addDays(oldestFirst[oldestFirst.length - 1].week_start, 7);
  const parts = [
    ...oldestFirst.map((week) => makeWeek(week, known, fee, random)),
    ...daily.filter((day) => day.date >= afterLastWeek).map((day) => makeRunningDay(day, random)),
  ];
  return {
    orders: parts.flatMap((part) => part.orders)
      .sort((a, b) => a.date.localeCompare(b.date) || a.minuteOfDay - b.minuteOfDay),
    ledger: parts.flatMap((part) => part.ledger),
    spend: parts.flatMap((part) => part.spend),
  };
}
