'use server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { homeOf, setSessionCookie, takeSessionCookie } from '../../auth/current.ts';
import { endSession, signIn } from '../../auth/sessions.ts';

export interface SignInState { error?: string; login?: string }

export async function signInAction(_before: SignInState, form: FormData): Promise<SignInState> {
  const text = (name: string) => { const value = form.get(name); return typeof value === 'string' ? value : ''; };
  const login = text('login').slice(0, 200);
  const password = text('password');
  if (!login.trim() || !password) return { login, error: 'Fill in both fields to sign in.' };
  if (password.length > 200) return { login, error: 'That ID and password do not match. Check both and try again.' };

  // The host adds the address it saw last. Anything before it could be made up. It is only written in the log.
  const ip = (await headers()).get('x-forwarded-for')?.split(',').at(-1)?.trim();
  const result = await signIn({ login, password, keep: form.get('keep') === 'on', ip });
  if (!result.ok) {
    return { login, error: result.reason === 'locked'
      ? 'Too many wrong passwords. Wait 15 minutes, then try again.'
      : 'That ID and password do not match. Check both and try again.' };
  }
  await setSessionCookie(result.token, result.keep);
  redirect(homeOf(result));
}

export async function signOutAction(): Promise<void> {
  const token = await takeSessionCookie();
  if (token) await endSession(token);
  redirect('/login');
}
