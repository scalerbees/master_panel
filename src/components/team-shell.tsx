import Link from 'next/link';
import type { ReactNode } from 'react';
import { signOutAction } from '../app/login/actions.ts';
import type { SignedIn } from '../auth/sessions.ts';
import { updatedAt } from '../lib/format.ts';
import { Logo } from './logo.tsx';
import { NameTag } from './seller-shell.tsx';

/** The dark top bar of the team's pages. */
export function TeamShell({ page, user, updated, now, children }: {
  page: 'sellers' | 'setup' | 'admin'; user: SignedIn; updated?: Date | null; now: Date; children: ReactNode;
}) {
  const menu = [
    { page: 'sellers', text: 'All sellers', href: '/team' },
    ...(user.role === 'admin' ? [{ page: 'admin', text: 'Admin', href: '/team/admin' }] : []),
  ];
  return (
    <div className="min-h-screen tabular-nums">
      <header className="border-b border-white/13 bg-ink text-white">
        <div className="mx-auto flex max-w-page flex-wrap items-center gap-x-9 gap-y-1 px-5 py-3.5 sm:gap-y-3 sm:px-8">
          <Link href="/team" className="flex min-h-11 items-center gap-2.5">
            <Logo /><span className="rounded-pill bg-gold px-2.5 py-[3px] text-xs font-bold tracking-[0.04em] text-ink uppercase">Team</span>
          </Link>
          <nav aria-label="Main" className="order-3 -mx-2 flex w-full gap-1 sm:order-none sm:mx-0 sm:w-auto">
            {menu.map((item) => (
              <Link key={item.page} href={item.href} aria-current={item.page === page ? 'page' : undefined}
                className={`rounded-pill px-[18px] py-3 text-[15px] leading-5 ${item.page === page ? 'bg-ink-2 font-semibold text-white' : 'font-medium text-on-dark hover:text-white'}`}>
                {item.text}
              </Link>
            ))}
          </nav>
          <div className="contents sm:ml-auto sm:flex sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-2">
            {updated !== undefined && <span className="order-5 pb-1 text-sm text-muted-on-dark sm:order-none sm:pb-0">{updatedAt(updated, now)}</span>}
            <NameTag name={user.name} note={user.role === 'admin' ? 'Admin' : 'Team'} />
            <form action={signOutAction} className="ml-auto sm:ml-0">
              <button type="submit" className="min-h-11 cursor-pointer px-1 text-sm font-medium text-on-dark underline hover:text-white">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
