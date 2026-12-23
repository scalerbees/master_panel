// The worker. A timer wakes it, it runs the jobs that are due, and it stops (SPEC.md B45).
// The jobs of SPEC.md section 12 arrive in milestones M3 and M6.
import { closePool, databaseVersion } from '../db/pool.ts';

try {
  const version = await databaseVersion();
  console.log(`Worker connected to PostgreSQL ${version}. No jobs are set up yet.`);
} finally {
  await closePool();
}
