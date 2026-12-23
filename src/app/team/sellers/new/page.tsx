import type { Metadata } from 'next';
import { requireAdmin } from '../../../../auth/current.ts';
import { TeamShell } from '../../../../components/team-shell.tsx';
import { panelNow } from '../../../../lib/clock.ts';
import { SetupScreen } from '../setup-screen.tsx';

export const metadata: Metadata = { title: 'Add seller · Scalerbees' };

export default async function NewSellerPage() {
  return <TeamShell page="setup" user={await requireAdmin()} now={panelNow()}><SetupScreen view={null} health={null} refreshed="" /></TeamShell>;
}
