import { beforeAll, describe, expect, it } from 'vitest';
import { endSession, readSession, signIn } from '../../src/auth/sessions.ts';
import { KESAR, OAKLINE, SAMPLE_PASSWORD, seed } from '../../src/db/seed/seed.ts';
import { temporaryDatabase } from './temporary-database.ts';

const db = temporaryDatabase();
const NOW = new Date('2026-12-23T08:30:00Z');
const after = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const enter = (login: string, password = SAMPLE_PASSWORD, now = NOW, keep = false) =>
  signIn({ login, password, keep }, db.database, now);
const tokenOf = async (...args: Parameters<typeof enter>) => {
  const result = await enter(...args);
  if (!result.ok) throw new Error(result.reason);
  return result.token;
};

beforeAll(async () => { await seed(db.database); });

describe('signing in', () => {
  it('B19 takes a seller ID in any case, with or without dashes', async () => {
    for (const typed of ['SB-7K4M-2QXP', 'sb7k4m2qxp', ' sb-7k4m-2qxp ']) expect(await enter(typed)).toMatchObject({ ok: true, role: 'seller' });
  });
  it('B43 takes a team e-mail', async () =>
    expect(await enter('Ananya@Scalerbees.example')).toMatchObject({ ok: true, role: 'admin' }));
  it('gives the same answer for an unknown login and a wrong password', async () => {
    expect(await enter('SB-0000-0000')).toEqual({ ok: false, reason: 'wrong' });
    expect(await enter(OAKLINE, 'nope')).toEqual({ ok: false, reason: 'wrong' });
  });
  it('locks for 15 minutes after five wrong passwords, also for the right one', async () => {
    const tries = [];
    for (let i = 0; i < 5; i += 1) tries.push(await enter(KESAR, 'nope'));
    expect(tries.map((result) => !result.ok && result.reason)).toEqual(['wrong', 'wrong', 'wrong', 'wrong', 'locked']);
    expect(await enter(KESAR, SAMPLE_PASSWORD, after(14))).toEqual({ ok: false, reason: 'locked' });
    expect(await enter(KESAR, SAMPLE_PASSWORD, after(16))).toMatchObject({ ok: true });
  });
  it('refuses a login that is switched off, and ends its sessions', async () => {
    const token = await tokenOf('dev@scalerbees.example');
    await db.pool.query("update users set status = 'switched_off' where login_name = 'dev@scalerbees.example'");
    expect(await readSession(token, db.database, NOW)).toBeNull();
    expect(await enter('dev@scalerbees.example')).toEqual({ ok: false, reason: 'wrong' });
  });
  it('A2, A4 stores no readable password or cookie, and logs the sign-in', async () => {
    const token = await tokenOf(OAKLINE);
    const { rows } = await db.pool.query('select u.password_hash, s.token_hash from users u join sessions s on s.user_id = u.id');
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(rows[0].password_hash).toMatch(/^\$argon2id\$/);
    const log = await db.pool.query("select count(*)::int as n from audit_log where action = 'sign_in' and seller_code = $1", [OAKLINE]);
    expect(log.rows[0].n).toBeGreaterThan(0);
  });
});

describe('B39 how long a session lasts', () => {
  it('12 hours without activity, counted from the last visit', async () => {
    const token = await tokenOf(OAKLINE);
    expect(await readSession(token, db.database, after(11 * 60))).toMatchObject({ role: 'seller' });
    expect(await readSession(token, db.database, after(22 * 60))).not.toBeNull();
    expect(await readSession(token, db.database, after(35 * 60))).toBeNull();
  });
  it('30 days for a seller who asked to stay signed in, never for the team', async () => {
    const seller = await tokenOf(OAKLINE, SAMPLE_PASSWORD, NOW, true);
    const team = await tokenOf('ananya@scalerbees.example', SAMPLE_PASSWORD, NOW, true);
    expect(await readSession(seller, db.database, after(29 * 24 * 60))).not.toBeNull();
    expect(await readSession(seller, db.database, after(31 * 24 * 60))).toBeNull();
    expect(await readSession(team, db.database, after(13 * 60))).toBeNull();
  });
  it('ends on signing out', async () => {
    const token = await tokenOf(OAKLINE);
    await endSession(token, db.database);
    expect(await readSession(token, db.database, NOW)).toBeNull();
  });
});
