import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';
import { getPool } from './pool.ts';
import * as schema from './schema.ts';

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export function makeDatabase(pool: Pool): Database {
  return drizzle(pool, { schema });
}

let database: Database | undefined;

export function getDatabase(): Database {
  database ??= makeDatabase(getPool());
  return database;
}
