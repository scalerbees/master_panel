// The made-up seller for trying the panel: it can sign in, and deleting it touches nobody else (B05).
import { beforeAll, expect, it } from 'vitest';
import { signIn } from '../../src/auth/sessions.ts';
import { deleteTestSeller, makeTestSeller, TEST_STORE } from '../../src/data/test-seller.ts';
import { OAKLINE, seed } from '../../src/db/seed/seed.ts';
import { temporaryDatabase } from './temporary-database.ts';

const db = temporaryDatabase();
process.env.SESSION_SECRET ??= Buffer.alloc(32, 8).toString('base64');
beforeAll(() => seed(db.database));
const count = async () => (await db.pool.query(`select (select count(*)::int from sellers) as sellers, (select count(*)::int from users) as users,
  (select count(*)::int from orders) as orders, (select count(*)::int from pnl_weekly) as weeks, (select count(*)::int from seller_settings) as rates`)).rows[0];

it('is made once, signs in, and is deleted alone', async () => {
  const before = await count();
  expect((await deleteTestSeller(db.database)).deleted).toBe(false);
  const { made, code, password } = await makeTestSeller('2026-12-26', db.database);
  expect(made).toBe(true);
  expect((await signIn({ login: code, password: password!, keep: false }, db.database)).ok).toBe(true);
  expect(await makeTestSeller('2026-12-26', db.database)).toEqual({ made: false, code, password: null });
  expect((await deleteTestSeller(db.database)).deleted).toBe(true);
  expect(await count()).toEqual(before);
  expect((await signIn({ login: code, password: password!, keep: false }, db.database)).ok).toBe(false);
});

it('never deletes a seller that has orders', async () => {
  await db.pool.query('update sellers set shopify_store = $1 where code = $2', [TEST_STORE, OAKLINE]);
  const before = await count();
  expect((await deleteTestSeller(db.database)).deleted).toBe(false);
  expect(await count()).toEqual(before);
});
