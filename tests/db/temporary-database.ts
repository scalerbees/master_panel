import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import pg from 'pg';
import { afterAll, beforeAll } from 'vitest';
import { type Database, makeDatabase } from '../../src/db/client.ts';
import { runMigrations } from '../../src/db/run-migrations.ts';

if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');

/** Gives a test file its own empty database, so the one you are using is never touched. */
export function temporaryDatabase(options: { migrate: boolean } = { migrate: true }) {
  const name = `panel_test_${randomBytes(6).toString('hex')}`;
  const held = {} as { pool: pg.Pool; database: Database };
  let admin: pg.Pool | undefined;

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? '');
    admin = new pg.Pool({ connectionString: url.href, max: 1 });
    await admin.query(`create database ${name}`);
    url.pathname = `/${name}`;
    held.pool = new pg.Pool({ connectionString: url.href });
    held.database = makeDatabase(held.pool);
    if (options.migrate) await runMigrations(held.pool);
  });

  afterAll(async () => {
    await held.pool?.end();
    await admin?.query(`drop database if exists ${name}`);
    await admin?.end();
  });
  return held;
}
