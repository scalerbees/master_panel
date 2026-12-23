import { expect, it } from 'vitest';
import { runMigrations } from '../../src/db/run-migrations.ts';
import { temporaryDatabase } from './temporary-database.ts';

const db = temporaryDatabase({ migrate: false });

const SECTION_11 = [
  'raw_shopify_orders', 'raw_aishyp_tracking', 'raw_aishyp_ledger', 'raw_ad_insights',
  'sellers', 'seller_billing', 'seller_settings', 'users', 'ad_accounts', 'connections', 'orders', 'order_items',
  'variant_costs', 'shipments', 'shipment_events', 'shipping_ledger', 'ad_spend_daily',
  'order_facts', 'daily_metrics', 'pnl_weekly', 'pnl_monthly', 'rto_predictions',
  'sync_runs', 'audit_log', 'exports',
];

it('migrations make every table on an empty database, and running them again changes nothing', async () => {
  const state = async () => ({
    tables: (await db.pool.query("select tablename from pg_tables where schemaname = 'public' order by 1")).rows
      .map((row) => row.tablename),
    applied: (await db.pool.query('select hash from drizzle.__drizzle_migrations order by id')).rows,
    settings: (await db.pool.query('select setting, value from global_settings order by 1')).rows,
  });
  await runMigrations(db.pool);
  const first = await state();
  expect(first.tables).toEqual([...SECTION_11, 'sessions', 'global_settings', 'aishyp_status_map'].sort());
  await runMigrations(db.pool);
  expect(await state()).toEqual(first);
});
