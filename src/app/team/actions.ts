'use server';
import { redirect } from 'next/navigation';
import { requireTeam, sessionToken } from '../../auth/current.ts';
import { leaveViewAs, startViewAs } from '../../auth/sessions.ts';
import { toLoginName } from '../../auth/login-name.ts';

/** Opens a seller's panel, exactly as the seller sees it (A3). */
export async function openSellerAction(form: FormData): Promise<void> {
  const user = await requireTeam();
  const token = await sessionToken();
  const code = toLoginName(String(form.get('code') ?? ''));
  redirect(token && await startViewAs(token, user, code) ? '/home' : '/team');
}

export async function leaveSellerAction(): Promise<void> {
  await requireTeam();
  const token = await sessionToken();
  if (token) await leaveViewAs(token);
  redirect('/team');
}
