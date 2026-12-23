import pg from 'pg';
import { readEnv } from '../config/env.ts';

let pool: pg.Pool | undefined;

/** One shared pool per process. Opened on first use, so a build needs no database. */
export function getPool(): pg.Pool {
  if (!pool) {
    pool = new pg.Pool({
      connectionString: readEnv().DATABASE_URL,
      max: 5,
      connectionTimeoutMillis: 10_000,
    });
    // An idle connection can be closed by the host, which sleeps on the free plan. The pool replaces it.
    pool.on('error', (error) => console.error('Database connection closed:', error.message));
  }
  return pool;
}

export async function closePool(): Promise<void> {
  const open = pool;
  pool = undefined;
  await open?.end();
}

export async function databaseVersion(): Promise<string> {
  const { rows } = await getPool().query<{ server_version: string }>('show server_version');
  return rows[0].server_version;
}
