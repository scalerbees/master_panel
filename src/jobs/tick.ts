// What the worker does each time it starts: asked-for runs first, then every job that is due, seller by seller.
import { and, asc, eq, gte, inArray, isNull, lt, ne, sql } from 'drizzle-orm';
import * as t from '../db/schema.ts';
import { type JobTools, runJob } from './refresh.ts';
import type { JobName, RunStart } from './runs.ts';
import { dueJobs, latestSlots, type ScheduledJob } from './schedule.ts';

async function takeQueued({ database }: JobTools) {
  // Taking a request out of the queue and reading it is one step, so it can never run twice.
  const [taken] = await database.delete(t.syncRuns).where(eq(t.syncRuns.id, sql`(select id from sync_runs where status = 'queued' order by id limit 1 for update skip locked)`))
    .returning({ seller_id: t.syncRuns.seller_id, job: t.syncRuns.job, trigger: t.syncRuns.trigger });
  return taken;
}

export async function tick(tools: JobTools): Promise<{ jobs: number; failed: number }> {
  const { database, now = () => new Date() } = tools;
  const done = { jobs: 0, failed: 0 };
  const run = async (sellerId: number, job: JobName, trigger: RunStart['trigger']) => {
    done.jobs += 1;
    if (!await runJob(tools, sellerId, job, trigger)) done.failed += 1;
  };
  const queue = async () => {
    for (let next = await takeQueued(tools); next; next = await takeQueued(tools)) {
      if (next.seller_id !== null) await run(next.seller_id, next.job as JobName, next.trigger as RunStart['trigger']);
    }
  };
  await queue();

  const moment = now();
  const slots = latestSlots(moment);
  const sellers = await database.select({ id: t.sellers.id }).from(t.sellers).where(eq(t.sellers.status, 'live')).orderBy(asc(t.sellers.id));
  for (const { id } of sellers) {
    const history: Parameters<typeof dueJobs>[1] = {};
    for (const job of Object.keys(slots) as ScheduledJob[]) {
      const runs = await database.select({ source: t.syncRuns.source, status: t.syncRuns.status, at: t.syncRuns.started_at }).from(t.syncRuns)
        .where(and(eq(t.syncRuns.seller_id, id), inArray(t.syncRuns.job, job === 'full_refresh' ? [job, 'backfill'] : [job]), ne(t.syncRuns.status, 'queued'), gte(t.syncRuns.started_at, slots[job])));
      const steps = Map.groupBy(runs, (one) => one.source ?? 'calculation');
      const tries = Math.max(0, ...[...steps.values()].map((list) => list.length));
      // Every step has to have gone well since the slot. The next try repeats them all, which is safe (B08).
      const well = steps.size > 0 && [...steps.values()].every((list) => list.some((one) => one.status === 'succeeded'));
      history[job] = { tries_since_slot: tries, ...(well ? { succeeded_at: moment } : {}) };
    }
    for (const job of dueJobs(moment, history)) await run(id, job, 'schedule');
  }
  await queue();
  await database.delete(t.sessions).where(lt(t.sessions.expires_at, new Date()));
  return done;
}

/** A run that was cut off, for example by a restart, is closed so the pages do not wait for it. */
export async function closeCutOffRuns({ database }: JobTools): Promise<void> {
  await database.update(t.syncRuns).set({ status: 'failed', finished_at: new Date(), error: 'The run was cut off before it finished.' })
    .where(and(eq(t.syncRuns.status, 'running'), isNull(t.syncRuns.finished_at)));
}
