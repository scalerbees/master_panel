// Who is asking, taken from the session cookie. Pages get their seller from here and nowhere else (A1).
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { KEEP_SIGNED_IN, readSession, type SignedIn } from './sessions.ts';

const COOKIE = 'panel_session';

export async function setSessionCookie(token: string, keep: boolean): Promise<void> {
  // Hosted pages are always https. On http://localhost some browsers refuse a secure cookie.
  const secure = (await headers()).get('x-forwarded-proto')?.split(',')[0].trim() === 'https';
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure, path: '/', ...(keep ? { maxAge: KEEP_SIGNED_IN / 1000 } : {}),
  });
}

export async function takeSessionCookie(): Promise<string | undefined> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  jar.delete(COOKIE);
  return token;
}

export const currentUser = cache(async (): Promise<SignedIn | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? readSession(token) : null;
});

export const homeOf = (user: Pick<SignedIn, 'role'>) => (user.role === 'seller' ? '/home' : '/team');

/** For every seller page. Someone who is not signed in goes to the login page. */
export async function requireSeller(): Promise<SignedIn & { seller_id: number }> {
  const user = await currentUser();
  if (!user) redirect('/login');
  if (user.seller_id === null) redirect('/team');
  return { ...user, seller_id: user.seller_id };
}
