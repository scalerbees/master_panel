import { closePool, getPool } from './pool.ts';
import { runMigrations } from './run-migrations.ts';

try {
  await runMigrations(getPool());
  console.log('The database is up to date.');
} finally {
  await closePool();
}
