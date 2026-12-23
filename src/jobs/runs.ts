// Every job run writes a row to sync_runs (SPEC.md section 12).
import { eq } from 'drizzle-orm';
import { SourceError } from '../connectors/http.ts';
import { asJob } from '../data/seller-scope.ts';
import type { Database } from '../db/client.ts';
import { syncRuns } from '../db/schema.ts';

export type JobName = 'full_refresh' | 'light_pull' | 'week_close' | 'month_close' | 'month_settle' | 'product_costs' | 'backfill';
export interface RunStart {
  job: JobName;
  /** Empty for the calculation at the end of a job: its finish time is the "Updated" time on the pages. */
  source?: 'shopify' | 'aishyp' | 'meta';
  trigger: 'schedule' | 'manual' | 'onboarding';
}
export interface RunCounts { rows_read: number; rows_changed: number }

/** Marks a stop that has a plain reason worth showing to the team. */
export class JobError extends Error {}

/** Runs one step and logs it. A failure is logged and returned, so the other sources and sellers still run. */
export async function logged(
  database: Database, sellerId: number, start: RunStart, work: (runId: number) => Promise<RunCounts>,
): Promise<boolean> {
  const [{ id }] = await asJob(sellerId, (tx) => tx.insert(syncRuns).values({ ...start, seller_id: sellerId }).returning({ id: syncRuns.id }), database);
  const finish = (values: Partial<typeof syncRuns.$inferInsert>) => asJob(sellerId, (tx) =>
    tx.update(syncRuns).set({ finished_at: new Date(), ...values }).where(eq(syncRuns.id, id)), database);
  try {
    await finish({ status: 'succeeded', ...await work(id) });
    return true;
  } catch (error) {
    // Only messages known to be free of keys and customer data are kept (B13).
    const safe = error instanceof SourceError || error instanceof JobError;
    const reason = safe ? error.message : `Something unexpected went wrong (${(error as Error)?.name ?? 'unknown'}).`;
    await finish({ status: 'failed', error: reason });
    console.error(`Seller ${sellerId}, ${start.job}${start.source ? `, ${start.source}` : ''}: ${reason}`);
    // A stack names files and lines only. The message could hold data, so it stays out of the log.
    if (!safe) console.error(String((error as Error)?.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line)).slice(0, 6).join('\n'));
    return false;
  }
}
