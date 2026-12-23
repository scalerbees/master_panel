// The data-health note of the Master panel (SPEC.md section 8; B36, B37).
import { istDay } from '../engine/periods.ts';
import { clockTime, dayMonth } from './format.ts';

export interface HealthFacts {
  now: Date;
  setup_finished: boolean;
  /** A first pull or a refresh has been asked for and is not done yet. */
  waiting: boolean;
  /** The sample sellers have no live sources. */
  sample: boolean;
  /** Status of the stored Shopify connection, or null when there is none. */
  shopify: string | null;
  failed: { source: string | null; at: Date | null }[];
  last_good: { shopify?: Date; meta?: Date; aishyp?: Date; costs?: Date; calculation?: Date };
  products_missing_cost: number;
  has_ledger: boolean;
  has_aishyp_code: boolean;
  unmapped: string[];
  meta_token_expires_on: string | null;
}

export interface Health {
  level: 'ok' | 'look' | 'failed';
  note: string;
  /** Other things to know. They are shown quietly and count for nothing (B37). */
  quiet: string[];
}

const HOUR = 3_600_000;
const NAMES: Record<string, string> = { shopify: 'Shopify', meta: 'Meta', aishyp: 'AiShyp' };
const older = (moment: Date | undefined, now: Date, hours: number) => !moment || now.getTime() - moment.getTime() >= hours * HOUR;

export function healthOf(facts: HealthFacts): Health {
  const { now, last_good } = facts;
  const problems: { level: 'look' | 'failed'; note: string }[] = [];
  const failed = (note: string) => problems.push({ level: 'failed', note });
  const look = (note: string) => problems.push({ level: 'look', note });
  const time = (moment: Date | null) => {
    if (!moment) return '';
    const day = istDay(moment);
    return `, ${day === istDay(now) ? '' : `${dayMonth(day)}, `}${clockTime(moment)}`;
  };

  if (!facts.setup_finished) look('Setup not finished');
  else if (!facts.sample) {
    if (facts.shopify !== 'connected') failed('Shopify not connected');
    for (const run of facts.failed) {
      if (run.source === 'shopify' && facts.shopify !== 'connected') continue;
      failed(run.source ? `${NAMES[run.source] ?? run.source} sync failed${time(run.at)}` : `Calculation failed${time(run.at)}`);
    }
    if (problems.length === 0) {
      if (facts.waiting) look('Data is being pulled');
      else if (older(last_good.shopify, now, 13) || older(last_good.meta, now, 13)) look('Last refresh is over 13 hours old');
      else if (older(last_good.costs, now, 25)) look('Product costs are over 25 hours old');
    }
    // Deliveries and RTO cannot be counted without it, so it never hides behind "Up to date" (O1).
    if (!last_good.aishyp) look('AiShyp not connected yet');
  }
  if (facts.unmapped.length > 0) look(`Unmapped AiShyp status: ${facts.unmapped[0]}${facts.unmapped.length > 1 ? ` and ${facts.unmapped.length - 1} more` : ''}`);
  if (facts.products_missing_cost > 0) look(`${facts.products_missing_cost} ${facts.products_missing_cost === 1 ? 'product' : 'products'} missing cost`);
  if (!facts.sample && facts.meta_token_expires_on && Date.parse(facts.meta_token_expires_on) - now.getTime() < 7 * 24 * HOUR) look('Meta token expiring');

  const quiet = facts.setup_finished && !facts.has_ledger ? ['Ledger missing'] : [];
  const worst = problems.find((problem) => problem.level === 'failed') ?? problems[0];
  if (!worst) return { level: 'ok', note: 'Up to date', quiet };
  return { ...worst, quiet: [...problems.filter((problem) => problem !== worst).map((problem) => problem.note), ...quiet] };
}
