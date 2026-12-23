// The predicted RTO %, a stand-in until the owner's own logic arrives (O6, B12).
// Replace predictRto and nothing else changes.
import type { OrderInputs } from './inputs.ts';
import { type Amount, Decimal, ratio, total } from './money.ts';

type WeekCounts = Pick<OrderInputs, 'awb_orders' | 'delivered_to_date' | 'lost'>;

/** That week's RTO %, with anything still in transit counted as RTO. Empty when nothing shipped. */
export function settledRtoPct(week: WeekCounts): Decimal | null {
  return week.awb_orders === 0 ? null : ratio(week.awb_orders - week.delivered_to_date - week.lost, week.awb_orders);
}

export interface Prediction {
  predicted_rto_pct: Decimal;
  method: 'average_of_settled_weeks' | 'default';
  /** Saved with the result, so a past prediction can be traced. */
  inputs: { week_start: string; rto_pct: string }[];
}

/**
 * Give it the settled weeks W-3 to W-6. The answer is the simple average of their percentages (F06),
 * leaving out weeks with nothing shipped, or the default when none is left.
 */
export function predictRto(settledWeeks: { week_start: string; inputs: WeekCounts }[], defaultPct: Amount): Prediction {
  const used = [...settledWeeks]
    .sort((a, b) => b.week_start.localeCompare(a.week_start))
    .slice(0, 4)
    .flatMap((week) => {
      const pct = settledRtoPct(week.inputs);
      return pct ? [{ week_start: week.week_start, pct }] : [];
    });
  if (used.length === 0) return { predicted_rto_pct: new Decimal(defaultPct), method: 'default', inputs: [] };
  return {
    predicted_rto_pct: total(used.map((week) => week.pct)).div(used.length),
    method: 'average_of_settled_weeks',
    inputs: used.map((week) => ({ week_start: week.week_start, rto_pct: week.pct.toFixed(6) })),
  };
}
