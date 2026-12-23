'use server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '../../../auth/current.ts';
import { addTeamLogin, changeTeamLogin, saveStatus, type TeamChange } from '../../../data/admin.ts';

export interface AdminState { error?: string; done?: string; at?: number }

const textOf = (form: FormData, name: string) => { const value = form.get(name); return typeof value === 'string' ? value : ''; };
function answer(error: string, done: string): AdminState {
  if (!error) revalidatePath('/team', 'layout');
  return error ? { error } : { done, at: Date.now() };
}

export async function addTeamAction(_before: AdminState, form: FormData): Promise<AdminState> {
  const user = await requireAdmin();
  const name = textOf(form, 'name').trim();
  return answer(await addTeamLogin({ name, email: textOf(form, 'email'), role: textOf(form, 'role'), password: textOf(form, 'password') }, user),
    `${name} can sign in now. Give them the password yourself.`);
}

export async function changeTeamAction(id: number, _before: AdminState, form: FormData): Promise<AdminState> {
  const user = await requireAdmin();
  const what = textOf(form, 'what');
  const changes: Record<string, [TeamChange, string]> = {
    make_admin: [{ role: 'admin' }, 'Now a team admin.'], make_team: [{ role: 'team' }, 'Now a team member.'],
    switch_off: [{ status: 'switched_off' }, 'Switched off.'], switch_on: [{ status: 'active' }, 'Can sign in again.'],
    unlock: [{ unlock: true }, 'Unlocked.'], password: [{ password: textOf(form, 'password') }, 'The new password is set.'],
  };
  const change = Object.hasOwn(changes, what) ? changes[what] : undefined;
  if (!change || !Number.isSafeInteger(id)) return { error: 'Choose what to change.' };
  return answer(await changeTeamLogin(id, change[0], user), change[1]);
}

export async function saveStatusAction(_before: AdminState, form: FormData): Promise<AdminState> {
  const user = await requireAdmin();
  return answer(await saveStatus({ source_status: textOf(form, 'source_status'), state: textOf(form, 'state'), is_final: form.get('is_final') === 'on' }, user),
    'Saved. It counts from the next refresh.');
}
