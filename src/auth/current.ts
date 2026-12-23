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

export const sessionToken = async () => (await cookies()).get(COOKIE)?.value;

/** The one seller this request may read: the signed-in seller, or the one a team member has open (A1, A3). */
export const sellerOf = (user: SignedIn) => (user.role === 'seller' ? user.seller_id : user.view_as);

export type Viewer = SignedIn & { seller_id: number };

/** For every seller page. Someone who is not signed in goes to the login page. */
export async function requireSeller(): Promise<Viewer> {
  const user = await currentUser();
  if (!user) redirect('/login');
  const seller_id = sellerOf(user);
  if (seller_id === null) redirect('/team');
  return { ...user, seller_id };
}

/** For every team page and team action. */
export async function requireTeam(): Promise<SignedIn & { role: 'team' | 'admin' }> {
  const user = await currentUser();
  if (!user) redirect('/login?as=team');
  if (user.role === 'seller') redirect('/home');
  return { ...user, role: user.role };
}

/** For Seller setup and the admin page (B18). */
export async function requireAdmin(): Promise<SignedIn & { role: 'admin' }> {
  const user = await requireTeam();
  if (user.role !== 'admin') redirect('/team');
  return { ...user, role: 'admin' };
}
