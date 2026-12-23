// The one shared place that limits a query to one seller (B05, A1).
// The database enforces it too: inside these functions, rows of any other seller do not exist.
import { sql } from 'drizzle-orm';
import { type Database, getDatabase, type Transaction } from '../db/client.ts';

async function withRole<T>(
  role: 'panel_seller' | 'panel_job',
  sellerId: number,
  work: (tx: Transaction) => Promise<T>,
  database: Database,
): Promise<T> {
  if (!Number.isSafeInteger(sellerId) || sellerId < 1) throw new Error('A seller is needed for this query.');
  return database.transaction(async (tx) => {
    // Both settings end with the transaction, so the next user of this connection starts clean.
    await tx.execute(sql`select set_config('app.seller_id', ${String(sellerId)}, true)`);
    await tx.execute(sql.raw(`set local role ${role}`));
    return work(tx);
  });
}

/** For a seller's pages. The seller comes from the session or from view-as, never from the page address. */
export function asSeller<T>(sellerId: number, work: (tx: Transaction) => Promise<T>, database = getDatabase()) {
  return withRole('panel_seller', sellerId, work, database);
}

/** For the scheduled jobs, one seller at a time. */
export function asJob<T>(sellerId: number, work: (tx: Transaction) => Promise<T>, database = getDatabase()) {
  return withRole('panel_job', sellerId, work, database);
}
