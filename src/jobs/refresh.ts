// One job for one seller: pull from each source, then calculate. Each step is logged on its own (section 12).
import { and, desc, eq, inArray } from 'drizzle-orm';
import type { Transport } from '../connectors/http.ts';
import { asJob } from '../data/seller-scope.ts';
import type { Database } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { addDays, istDay } from '../engine/periods.ts';
import { pullSpend } from './pull-meta.ts';
import { pullCosts, pullOrders } from './pull-shopify.ts';
import { recalculate } from './recalculate.ts';
import { type JobName, logged, type RunStart } from './runs.ts';

export interface JobTools { database: Database; transport: Transport; now?: () => Date }

const HOUR = 3_600_000;
/** Jobs that read every order changed since the one before. A light pull reads only today's new orders, so it does not count. */
const CATCHES_CHANGES: JobName[] = ['backfill', 'full_refresh', 'week_close', 'month_close'];
/** Meta answers for 37 months back at most (FB01). A day is kept as margin. */
const META_DAYS_BACK = 37 * 30;

export async function runJob({ database, transport, now = () => new Date() }: JobTools, sellerId: number, job: JobName, trigger: RunStart['trigger']): Promise<boolean> {
  const started = now();
  const today = istDay(started);
  const step = (source: RunStart['source'], work: Parameters<typeof logged>[3]) => logged(database, sellerId, { job, source, trigger }, work);

  if (job === 'product_costs') return step('shopify', () => pullCosts(database, transport, sellerId));
  if (job === 'month_settle') return step(undefined, (run) => recalculate(database, sellerId, run, started));

  const [seller] = await asJob(sellerId, (tx) => tx.select({ created: t.sellers.store_created_on, live: t.sellers.went_live_on })
    .from(t.sellers).where(eq(t.sellers.id, sellerId)), database);
  // Orders are pulled from the day the store was created (Q43).
  const firstDay = seller.created ?? seller.live;

  if (job === 'light_pull') {
    const orders = await step('shopify', (run) => pullOrders(database, transport, sellerId, run, {
      by: 'created_at', from: new Date(`${today}T00:00:00+05:30`), to: started }));
    const spend = await step('meta', (run) => pullSpend(database, transport, sellerId, run, today, today));
    const days = await step(undefined, (run) => recalculate(database, sellerId, run, started, 'days'));
    return orders && spend && days;
  }

  // Everything changed since the last pull that went well, with an hour's overlap. The first pull reads by created date (B30).
  const [last] = await asJob(sellerId, (tx) => tx.select({ at: t.syncRuns.started_at }).from(t.syncRuns)
    .where(and(eq(t.syncRuns.seller_id, sellerId), eq(t.syncRuns.source, 'shopify'), eq(t.syncRuns.status, 'succeeded'), inArray(t.syncRuns.job, CATCHES_CHANGES)))
    .orderBy(desc(t.syncRuns.started_at)).limit(1), database);
  const first = job === 'backfill' || !last;
  const orders = await step('shopify', (run) => pullOrders(database, transport, sellerId, run, first
    ? { by: 'created_at', from: new Date(`${firstDay}T00:00:00+05:30`), to: started }
    : { by: 'updated_at', from: new Date(last.at.getTime() - HOUR), to: started }));
  const oldest = addDays(today, -META_DAYS_BACK);
  const [spent] = await asJob(sellerId, (tx) => tx.select({ at: t.syncRuns.started_at }).from(t.syncRuns)
    .where(and(eq(t.syncRuns.seller_id, sellerId), eq(t.syncRuns.source, 'meta'), eq(t.syncRuns.status, 'succeeded'), inArray(t.syncRuns.job, CATCHES_CHANGES)))
    .orderBy(desc(t.syncRuns.started_at)).limit(1), database);
  // The last 7 days, or further back when Meta has not answered for longer than that.
  const caughtUpTo = spent && [addDays(istDay(spent.at), -6), addDays(today, -6)].sort()[0];
  const spend = await step('meta', (run) => pullSpend(database, transport, sellerId, run, job === 'backfill' || !caughtUpTo ? (firstDay > oldest ? firstDay : oldest) : caughtUpTo, today));
  // AiShyp's shipments join here once its real answers are known (O1).
  const result = await step(undefined, (run) => recalculate(database, sellerId, run, started));
  return orders && spend && result;
}
