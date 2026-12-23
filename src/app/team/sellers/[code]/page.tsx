import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireAdmin } from '../../../../auth/current.ts';
import { TeamShell } from '../../../../components/team-shell.tsx';
import { readSeller } from '../../../../data/seller-pages.ts';
import { readSetup } from '../../../../data/seller-setup.ts';
import { readHealth, readSetting } from '../../../../data/team-pages.ts';
import { addDays, istDay, weekStart } from '../../../../engine/periods.ts';
import { panelNow } from '../../../../lib/clock.ts';
import { momentWords } from '../../../../lib/format.ts';
import { SetupScreen } from '../setup-screen.tsx';
import { viewOf } from '../view.ts';

export const metadata: Metadata = { title: 'Seller setup · Scalerbees' };

export default async function SellerSetupPage({ params }: PageProps<'/team/sellers/[code]'>) {
  const user = await requireAdmin();
  const now = panelNow();
  const setup = await readSetup((await params).code);
  if (!setup) notFound();
  const today = istDay(now);
  const lastWeek = addDays(weekStart(today), -7);
  const [gst, health, { updated_at }] = await Promise.all([
    readSetting('gst_rate', today), readHealth(now, lastWeek, addDays(lastWeek, 6)), readSeller(setup.seller.id, 'other')]);
  return (
    <TeamShell page="setup" user={user} updated={updated_at} now={now}>
      <SetupScreen view={viewOf(setup, gst, now)} health={health.get(setup.seller.id) ?? null}
        refreshed={updated_at ? `Data last refreshed ${momentWords(updated_at, now)}.` : 'No data has been pulled yet.'} />
    </TeamShell>
  );
}
