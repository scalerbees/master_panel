// The worker. A timer starts it, it runs the jobs that are due, and it stops (SPEC.md B45).
import { liveTransport } from '../connectors/http.ts';
import { getDatabase } from '../db/client.ts';
import { closePool, getPool } from '../db/pool.ts';
import { closeCutOffRuns, tick } from '../jobs/tick.ts';

const LOCK = 7_241_509;
const holder = await getPool().connect();
try {
  // One worker at a time. The lock goes when this connection closes, also after a crash.
  const { rows } = await holder.query<{ free: boolean }>('select pg_try_advisory_lock($1) as free', [LOCK]);
  if (!rows[0].free) {
    console.log('Another worker is running. Nothing to do.');
  } else {
    const tools = { database: getDatabase(), transport: liveTransport() };
    await closeCutOffRuns(tools);
    const { jobs, failed } = await tick(tools);
    console.log(`Ran ${jobs} jobs, ${failed} with a failed step.`);
  }
} catch (error) {
  console.error('The worker stopped:', (error as Error)?.name ?? 'unknown error');
  process.exitCode = 1;
} finally {
  // Closed for good rather than handed back, so the lock is surely gone.
  holder.release(true);
  await closePool();
}
