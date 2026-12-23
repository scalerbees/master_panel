import Link from 'next/link';
import type { ReactNode } from 'react';
import { signOutAction } from '../app/login/actions.ts';
import type { SellerCard } from '../data/seller-pages.ts';
import { updatedAt } from '../lib/format.ts';
import { Logo } from './logo.tsx';

const MENU = [
  { page: 'home', text: 'Home', href: '/home' },
  { page: 'pnl', text: 'P&L', href: '/pnl' },
  { page: 'history', text: 'History', href: '/history' },
] as const;

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join('');

/** The dark top bar of every seller page, and the page under it. */
export function SellerShell({ page, seller, updated, now, children }: {
  page: (typeof MENU)[number]['page']; seller: SellerCard; updated: Date | null; now: Date; children: ReactNode;
}) {
  return (
    <div className="min-h-screen tabular-nums">
      <header className="border-b border-white/13 bg-ink text-white">
        <div className="mx-auto flex max-w-page flex-wrap items-center gap-x-9 gap-y-1 px-5 py-3.5 sm:gap-y-3 sm:px-8">
          <Link href="/home" className="flex min-h-11 items-center"><Logo /></Link>
          <nav aria-label="Main" className="order-3 -mx-2 flex w-full gap-1 sm:order-none sm:mx-0 sm:w-auto">
            {MENU.map((item) => (
              <Link key={item.page} href={item.href} aria-current={item.page === page ? 'page' : undefined}
                className={`rounded-pill px-[18px] py-3 text-[15px] leading-5 ${item.page === page ? 'bg-ink-2 font-semibold text-white' : 'font-medium text-on-dark hover:text-white'}`}>
                {item.text}
              </Link>
            ))}
          </nav>
          <div className="contents sm:ml-auto sm:flex sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-2">
            <span className="order-5 pb-1 text-sm text-muted-on-dark sm:order-none sm:pb-0">{updatedAt(updated, now)}</span>
            <span className="order-4 flex items-center gap-2.5 rounded-pill border border-white/13 py-2 pr-3.5 pl-2 text-sm font-semibold sm:order-none">
              <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-pill bg-gold text-[13px] font-bold text-ink">{initials(seller.display_name)}</span>
              {seller.display_name}
              <span className="font-medium text-muted-on-dark">{seller.code}</span>
            </span>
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

/** The dark band under the top bar, with the page title. */
export function TitleBand({ label, title, children, action }: { label: string; title: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="bg-ink bg-[radial-gradient(70%_120%_at_88%_0%,rgba(233,188,85,.15),transparent_60%)] text-white">
      <div className="mx-auto flex max-w-page flex-wrap items-end justify-between gap-x-10 gap-y-6 px-5 py-9 sm:px-8 sm:py-11">
        <div className="min-w-0 flex-[1_1_520px] max-sm:basis-full">
          <p className="text-sm font-bold tracking-[0.08em] text-gold uppercase">{label}</p>
          <h1 className="mt-3.5 text-[clamp(36px,4.2vw,52px)] leading-[1.05] font-semibold tracking-[-0.035em]">{title}</h1>
          <p className="mt-3.5 max-w-[640px] text-[17px] leading-normal text-on-dark">{children}</p>
        </div>
        {action}
      </div>
    </section>
  );
}

export function PageMain({ children }: { children: ReactNode }) {
  return <main className="mx-auto flex max-w-page flex-col gap-6 px-5 pt-8 pb-16 sm:px-8">{children}</main>;
}
