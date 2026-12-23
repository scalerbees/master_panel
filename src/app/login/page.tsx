// S1 Login.
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser, homeOf } from '../../auth/current.ts';
import { Logo, LogoMark } from '../../components/logo.tsx';
import { Accent } from '../../components/parts.tsx';
import { SignInForm } from './form.tsx';

export const metadata: Metadata = { title: 'Sign in · Scalerbees' };

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const user = await currentUser();
  if (user) redirect(homeOf(user));
  const team = (await searchParams).as === 'team';
  return (
    <div className="flex min-h-screen flex-wrap">
      <section className="relative flex flex-[1.15_1_480px] flex-col justify-between gap-12 overflow-hidden bg-ink bg-[radial-gradient(80%_70%_at_90%_100%,rgba(233,188,85,.2),transparent_62%)] px-5 py-8 text-white max-sm:basis-full sm:min-h-[440px] sm:px-14 sm:pt-11 sm:pb-10">
        <LogoMark plain className="absolute right-12 bottom-[72px] size-[280px] opacity-8 max-sm:hidden" />
        <div className="relative"><Logo large /></div>
        <div className="relative max-w-[560px]">
          <h1 className="text-[clamp(38px,4.6vw,60px)] leading-[1.04] font-semibold tracking-[-0.035em]">Your ads show sales. We make them show <Accent>profit.</Accent></h1>
          <p className="mt-[22px] max-w-[460px] text-[19px] leading-normal text-on-dark">Sign in to see what your store earned, week by week, after ads, shipping and product cost.</p>
        </div>
        <p className="relative text-sm text-muted-on-dark">Marketing and shipping for D2C brands, run by Scalerbees.</p>
      </section>
      <main className="flex flex-[1_1_420px] items-center justify-center px-5 py-8 max-sm:basis-full sm:px-8 sm:py-12">
        <div className="flex w-full max-w-[430px] flex-col gap-[22px] rounded-3xl border border-line bg-white p-6 shadow-[0_1px_2px_rgba(14,42,32,.04),0_24px_48px_-24px_rgba(14,42,32,.22)] sm:p-10">
          <div>
            <h2 className="text-[32px] leading-[1.1] font-semibold tracking-[-0.03em]">{team ? 'Team sign in' : 'Sign in to your panel'}</h2>
            <p className="mt-2.5 text-base leading-normal text-muted">{team ? 'Use your Scalerbees e-mail and password.' : 'Use the seller ID and password Scalerbees gave you.'}</p>
          </div>
          <SignInForm key={team ? 'team' : 'seller'} team={team} />
          <div id="help" className="border-t border-line pt-5 text-[15px] leading-normal text-muted">
            <p>{team ? 'Lost your password? A team admin can set a new one.' : 'Lost your password? Your Scalerbees account manager can reset it.'}</p>
            <Link href={team ? '/login' : '/login?as=team'} className="block pt-3 leading-5 font-semibold text-ink underline hover:text-gold-text">
              {team ? 'Seller sign in →' : 'Scalerbees team sign in →'}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
