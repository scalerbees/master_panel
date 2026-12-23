// Daily Meta spend per ad account, stored as Meta reports it: without GST (FB01).
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Transport } from '../connectors/http.ts';
import { META_API_VERSION, metaConnector } from '../connectors/meta.ts';
import { asJob } from '../data/seller-scope.ts';
import type { Database } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { addDays } from '../engine/periods.ts';
import { payloadHash } from './raw.ts';
import { JobError, type RunCounts } from './runs.ts';

export function metaToken(): string {
  const token = process.env.META_ACCESS_TOKEN?.trim();
  if (!token) throw new JobError('The Meta access token is not set yet.');
  return token;
}

/** Meta answers for at most a few months at a time without strain, so a long range is asked in parts. */
const PART = 90;

export async function pullSpend(database: Database, transport: Transport, sellerId: number, runId: number, since: string, until: string): Promise<RunCounts> {
  const accounts = await asJob(sellerId, (tx) => tx.select({ account_id: t.adAccounts.account_id }).from(t.adAccounts)
    .where(and(eq(t.adAccounts.seller_id, sellerId), eq(t.adAccounts.platform, 'meta'), eq(t.adAccounts.is_active, true))), database);
  if (accounts.length === 0) throw new JobError('No Meta ad account has been added yet.');
  const accessToken = metaToken();
  const counts = { rows_read: 0, rows_changed: 0 };
  for (const { account_id } of accounts) {
    const meta = metaConnector({ transport, accountId: account_id, accessToken });
    for (let first = since; first <= until; first = addDays(first, PART)) {
      const last = addDays(first, PART - 1) < until ? addDays(first, PART - 1) : until;
      const days = await meta.dailySpend(first, last);
      if (days.length === 0) continue;
      counts.rows_read += days.length;
      counts.rows_changed += await asJob(sellerId, async (tx) => {
        const key = { seller_id: sellerId, platform: 'meta', account_id };
        const raw = t.rawAdInsights;
        const newest = await tx.selectDistinctOn([raw.date], { date: raw.date, hash: raw.payload_hash }).from(raw)
          .where(and(eq(raw.seller_id, sellerId), eq(raw.platform, 'meta'), eq(raw.account_id, account_id), inArray(raw.date, days.map((day) => day.date))))
          .orderBy(raw.date, desc(raw.pulled_at), desc(raw.id));
        const known = new Map(newest.map((row) => [row.date, row.hash]));
        const changed = days.map((day) => ({ day, hash: payloadHash(day) })).filter(({ day, hash }) => known.get(day.date) !== hash);
        if (changed.length === 0) return 0;
        await tx.insert(raw).values(changed.map(({ day, hash }) => ({
          ...key, date: day.date, api_version: META_API_VERSION, payload: day, payload_hash: hash, sync_run_id: runId })));
        await tx.insert(t.adSpendDaily).values(changed.map(({ day }) => ({ ...key, date: day.date, spend_ex_gst: day.spend, currency: day.currency })))
          .onConflictDoUpdate({
            target: [t.adSpendDaily.seller_id, t.adSpendDaily.platform, t.adSpendDaily.account_id, t.adSpendDaily.date],
            set: { spend_ex_gst: sql`excluded.spend_ex_gst`, currency: sql`excluded.currency`, pulled_at: new Date() },
          });
        return changed.length;
      }, database);
    }
  }
  return counts;
}
