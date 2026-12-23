// A placeholder that shows the app opens and reaches its database. Login replaces it in M4.
import { connection } from 'next/server';
import { Logo } from '../components/logo.tsx';
import { databaseVersion } from '../db/pool.ts';

async function databaseStatus() {
  try {
    return { ok: true, text: `Connected, PostgreSQL ${await databaseVersion()}` };
  } catch (error) {
    console.error('Setup page could not reach the database:', error instanceof Error ? error.message : error);
    return { ok: false, text: 'Not connected. Run "npm run setup" and "npm run db:up", then reload.' };
  }
}

export default async function SetupPage() {
  await connection();
  const database = await databaseStatus();
  return (
    <>
      <header className="bg-ink px-5 pt-6 pb-24 sm:px-8">
        <div className="mx-auto max-w-page">
          <Logo />
          <h1 className="mt-14 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
            The panel is <em className="font-accent font-normal text-gold">set up.</em>
          </h1>
          <p className="mt-4 text-on-dark">Milestone M0. The seller and team screens come next.</p>
        </div>
      </header>
      <main className="mx-auto -mt-12 max-w-page px-5 sm:px-8">
        <section className="rounded-card border border-line bg-white p-6 sm:p-8">
          <h2 className="font-semibold">Database</h2>
          <p className="mt-2 flex items-baseline gap-2.5" role="status">
            <span
              aria-hidden="true"
              className={`size-[9px] shrink-0 rounded-pill ${database.ok ? 'bg-health-ok' : 'bg-health-failed'}`}
            />
            {database.text}
          </p>
        </section>
      </main>
    </>
  );
}
