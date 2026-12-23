// Where the team lands after signing in. The Master panel replaces it in M5.
import { redirect } from 'next/navigation';
import { currentUser } from '../../auth/current.ts';
import { Logo } from '../../components/logo.tsx';
import { EmptyCard } from '../../components/parts.tsx';
import { PageMain } from '../../components/seller-shell.tsx';
import { signOutAction } from '../login/actions.ts';

export default async function TeamPage() {
  const user = await currentUser();
  if (!user) redirect('/login?as=team');
  if (user.role === 'seller') redirect('/home');
  return (
    <>
      <header className="bg-ink px-5 py-3.5 text-white sm:px-8">
        <div className="mx-auto flex max-w-page items-center justify-between">
          <Logo />
          <form action={signOutAction}><button type="submit" className="min-h-11 cursor-pointer text-sm font-medium text-on-dark underline">Sign out</button></form>
        </div>
      </header>
      <PageMain>
        <EmptyCard title={`Signed in as ${user.name}`}>The team screens, with every seller in one view, are the next milestone.</EmptyCard>
      </PageMain>
    </>
  );
}
