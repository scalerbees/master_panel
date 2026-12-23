import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { runMigrations } from '../../src/db/run-migrations.ts';

if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');

// Each run gets its own empty database, so the one you are using is never touched.
const name = `panel_test_${randomBytes(6).toString('hex')}`;
let admin: pg.Pool;
let pool: pg.Pool;

beforeAll(async () => {
  const url = new URL(process.env.DATABASE_URL ?? '');
  admin = new pg.Pool({ connectionString: url.href, max: 1 });
  await admin.query(`create database ${name}`);
  url.pathname = `/${name}`;
  pool = new pg.Pool({ connectionString: url.href });
});

afterAll(async () => {
  await pool?.end();
  await admin?.query(`drop database if exists ${name}`);
  await admin?.end();
});

it('migrations run on an empty database, and running them again changes nothing', async () => {
  const state = async () => {
    const tables = await pool.query(
      `select table_schema, table_name from information_schema.tables
       where table_schema not in ('pg_catalog', 'information_schema') order by 1, 2`,
    );
    const applied = await pool.query('select hash from drizzle.__drizzle_migrations order by id');
    return { tables: tables.rows, applied: applied.rows };
  };
  await runMigrations(pool);
  const first = await state();
  await runMigrations(pool);
  expect(await state()).toEqual(first);
});
