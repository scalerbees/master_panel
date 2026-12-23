// Sign in, stay signed in, sign out (SPEC.md section 3; B39). Only a hash of the cookie is stored.
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, sql } from 'drizzle-orm';
import { type Database, getDatabase } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { toLoginName } from './login-name.ts';
import { passwordMatches } from './password.ts';

const HOUR = 3_600_000;
const IDLE = 12 * HOUR;
export const KEEP_SIGNED_IN = 30 * 24 * HOUR;
const WRONG_TRIES = 5;
const LOCK_MINUTES = 15;

const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

export interface SignedIn {
  user_id: number;
  name: string;
  role: 'seller' | 'team' | 'admin';
  /** Set for a seller's login, empty for the team. */
  seller_id: number | null;
}

export type SignInResult =
  | { ok: true; token: string; keep: boolean; role: SignedIn['role'] }
  | { ok: false; reason: 'wrong' | 'locked' };

export async function signIn(
  typed: { login: string; password: string; keep: boolean; ip?: string }, database: Database = getDatabase(), now = new Date(),
): Promise<SignInResult> {
  const [user] = await database.select().from(t.users)
    .where(eq(sql`lower(${t.users.login_name})`, toLoginName(typed.login).toLowerCase()));
  if (user?.locked_until && user.locked_until > now) return { ok: false, reason: 'locked' };

  const matches = await passwordMatches(user?.password_hash, typed.password);
  if (!user || !matches || user.status !== 'active') {
    if (!user || matches) return { ok: false, reason: 'wrong' };
    // Counted in the database, so tries made at the same moment all count.
    const [after] = await database.update(t.users).set({
      failed_attempts: sql`case when ${t.users.failed_attempts} + 1 >= ${WRONG_TRIES} then 0 else ${t.users.failed_attempts} + 1 end`,
      locked_until: sql`case when ${t.users.failed_attempts} + 1 >= ${WRONG_TRIES}
        then ${now.toISOString()}::timestamptz + make_interval(mins => ${LOCK_MINUTES}) else ${t.users.locked_until} end`,
    }).where(eq(t.users.id, user.id)).returning({ locked_until: t.users.locked_until });
    return { ok: false, reason: after?.locked_until && after.locked_until > now ? 'locked' : 'wrong' };
  }

  const token = randomBytes(32).toString('base64url');
  // Team sessions always end after 12 hours without activity (B39).
  const keep = typed.keep && user.role === 'seller';
  await database.transaction(async (tx) => {
    await tx.insert(t.sessions).values({
      token_hash: hashOf(token), user_id: user.id, keep_signed_in: keep, created_at: now, last_seen_at: now,
      expires_at: new Date(now.getTime() + (keep ? KEEP_SIGNED_IN : IDLE)),
    });
    await tx.update(t.users).set({ failed_attempts: 0, locked_until: null, last_login_at: now }).where(eq(t.users.id, user.id));
    await tx.insert(t.auditLog).values({
      user_id: user.id, user_name: user.name, role: user.role, action: 'sign_in', seller_id: user.seller_id,
      seller_code: user.role === 'seller' ? user.login_name : null, ip_address: typed.ip,
    });
  });
  return { ok: true, token, keep, role: user.role as SignedIn['role'] };
}

export async function readSession(token: string, database: Database = getDatabase(), now = new Date()): Promise<SignedIn | null> {
  const [found] = await database.select({
    user_id: t.users.id, name: t.users.name, role: t.users.role, seller_id: t.users.seller_id,
    keep: t.sessions.keep_signed_in, last_seen_at: t.sessions.last_seen_at,
  }).from(t.sessions).innerJoin(t.users, eq(t.users.id, t.sessions.user_id))
    .where(and(eq(t.sessions.token_hash, hashOf(token)), gt(t.sessions.expires_at, now), eq(t.users.status, 'active')));
  if (!found) return null;
  const { keep, last_seen_at, role, ...user } = found;
  // One write every few minutes is enough to know the session is in use.
  if (now.getTime() - last_seen_at.getTime() > 5 * 60_000) {
    await database.update(t.sessions)
      .set({ last_seen_at: now, ...(keep ? {} : { expires_at: new Date(now.getTime() + IDLE) }) })
      .where(eq(t.sessions.token_hash, hashOf(token)));
  }
  return { ...user, role: role as SignedIn['role'] };
}

export async function endSession(token: string, database: Database = getDatabase()): Promise<void> {
  await database.delete(t.sessions).where(eq(t.sessions.token_hash, hashOf(token)));
}
