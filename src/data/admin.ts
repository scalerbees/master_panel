// The admin page: team logins, the AiShyp status table and the audit log (B42). For pages behind requireAdmin only.
import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import { hashPassword } from '../auth/password.ts';
import type { SignedIn } from '../auth/sessions.ts';
import { type Database, getDatabase } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { checkPassword } from './setup-form.ts';

type Admin = Pick<SignedIn, 'user_id' | 'name' | 'role'>;

export const readTeam = (database: Database = getDatabase()) => database.select({
  id: t.users.id, name: t.users.name, login_name: t.users.login_name, role: t.users.role, status: t.users.status, locked_until: t.users.locked_until, last_login_at: t.users.last_login_at,
}).from(t.users).where(inArray(t.users.role, ['team', 'admin'])).orderBy(asc(sql`lower(${t.users.name})`));

/** Adds a team login. Returns what is wrong, or an empty text. */
export async function addTeamLogin(typed: { name: string; email: string; role: string; password: string }, by: Admin | null, database: Database = getDatabase()): Promise<string> {
  const name = typed.name.trim();
  const login_name = typed.email.trim().toLowerCase();
  if (!name || name.length > 80) return 'Type the person’s name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login_name) || login_name.length > 200) return 'This is not an e-mail address.';
  if (typed.role !== 'team' && typed.role !== 'admin') return 'Choose what this person can do.';
  const problem = checkPassword(typed.password);
  if (problem) return `Password: ${problem}`;
  const password_hash = await hashPassword(typed.password);
  return database.transaction(async (tx) => {
    const added = await tx.insert(t.users).values({ login_name, name, role: typed.role, password_hash, password_set_at: new Date() }).onConflictDoNothing().returning({ id: t.users.id });
    if (added.length === 0) return 'Someone already signs in with this e-mail.';
    await tx.insert(t.auditLog).values({ user_id: by?.user_id ?? added[0].id, user_name: by?.name ?? name, role: by?.role ?? typed.role, action: 'add_team_login', detail: { name, login_name, role: typed.role } });
    return '';
  });
}

export type TeamChange = { role: 'team' | 'admin' } | { status: 'active' | 'switched_off' } | { password: string } | { unlock: true };

/** Changes one team login. An admin cannot take their own access away, so there is always one left. */
export async function changeTeamLogin(id: number, change: TeamChange, by: Admin, database: Database = getDatabase()): Promise<string> {
  if (id === by.user_id && ('role' in change || 'status' in change)) return 'Ask another admin to change your own access.';
  if ('password' in change) { const problem = checkPassword(change.password); if (problem) return problem; }
  const values = 'password' in change ? { password_hash: await hashPassword(change.password), password_set_at: new Date(), failed_attempts: 0, locked_until: null }
    : 'unlock' in change ? { failed_attempts: 0, locked_until: null } : change;
  return database.transaction(async (tx) => {
    const [user] = await tx.select().from(t.users).where(and(eq(t.users.id, id), inArray(t.users.role, ['team', 'admin']))).for('update');
    if (!user) return 'This login does not exist.';
    await tx.update(t.users).set(values).where(eq(t.users.id, id));
    // A new password, or a login that is switched off, ends the sessions that are open.
    if ('password' in change || ('status' in change && change.status !== 'active')) await tx.delete(t.sessions).where(eq(t.sessions.user_id, id));
    await tx.insert(t.auditLog).values({ user_id: by.user_id, user_name: by.name, role: by.role, action: 'change_team_login', detail: {
      login_name: user.login_name, ...('password' in change ? { password: 'replaced' } : 'unlock' in change ? { unlocked: true }
        : 'role' in change ? { role: { from: user.role, to: change.role } } : { status: { from: user.status, to: change.status } }) } });
    return '';
  });
}

export async function readStatusTable(database: Database = getDatabase()) {
  const rows = await database.select().from(t.aishypStatusMap).orderBy(asc(t.aishypStatusMap.source_status));
  const unknown = await database.selectDistinct({ source_status: t.shipments.source_status }).from(t.shipments)
    .leftJoin(t.aishypStatusMap, eq(t.aishypStatusMap.source_status, t.shipments.source_status))
    .where(and(isNotNull(t.shipments.source_status), isNull(t.aishypStatusMap.source_status)));
  return { rows, unknown: unknown.map((row) => row.source_status!) };
}

export async function saveStatus(typed: { source_status: string; state: string; is_final: boolean }, by: Admin, database: Database = getDatabase()): Promise<string> {
  const source_status = typed.source_status.trim();
  if (!source_status || source_status.length > 200) return 'Type the status exactly as AiShyp writes it.';
  const state = t.SHIPMENT_STATES.find((one) => one === typed.state);
  if (!state) return 'Choose what the status means.';
  return database.transaction(async (tx) => {
    const [before] = await tx.select().from(t.aishypStatusMap).where(eq(t.aishypStatusMap.source_status, source_status));
    const values = { state, is_final: typed.is_final, updated_at: new Date(), updated_by: by.user_id };
    await tx.insert(t.aishypStatusMap).values({ source_status, ...values }).onConflictDoUpdate({ target: t.aishypStatusMap.source_status, set: values });
    await tx.insert(t.auditLog).values({ user_id: by.user_id, user_name: by.name, role: by.role, action: 'change_status_table', detail: {
      source_status, from: before ? { state: before.state, is_final: before.is_final } : null, to: { state, is_final: typed.is_final } } });
    return '';
  });
}

export const AUDIT_PAGE = 50;
export const readAudit = (before: number | null, sellerCode: string | null, database: Database = getDatabase()) => database.select().from(t.auditLog)
  .where(and(before ? lt(t.auditLog.id, before) : undefined, sellerCode ? eq(t.auditLog.seller_code, sellerCode) : undefined))
  .orderBy(desc(t.auditLog.id)).limit(AUDIT_PAGE + 1);
