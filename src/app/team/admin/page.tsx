// The admin page (B42): team logins, the AiShyp status table and the audit log.
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { requireAdmin } from '../../../auth/current.ts';
import { toLoginName } from '../../../auth/login-name.ts';
import { StateChip } from '../../../components/fields.tsx';
import { Accent } from '../../../components/parts.tsx';
import { PageMain, TitleBand } from '../../../components/seller-shell.tsx';
import { TeamShell } from '../../../components/team-shell.tsx';
import { AUDIT_PAGE, readAudit, readStatusTable, readTeam } from '../../../data/admin.ts';
import { actionWords, detailWords } from '../../../lib/audit-words.ts';
import { panelNow } from '../../../lib/clock.ts';
import { momentWords } from '../../../lib/format.ts';
import { AddTeamForm, StatusForm, TeamButtons } from './forms.tsx';

export const metadata: Metadata = { title: 'Admin · Scalerbees' };

const STATE_NAMES: Record<string, string> = { in_transit: 'In transit', delivered: 'Delivered', rto: 'RTO', lost: 'Lost', awb_cancelled: 'AWB cancelled' };

function Card({ id, title, intro, children }: { id: string; title: string; intro: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-6 rounded-card border border-line bg-white p-5 sm:p-7">
      <h2 id={`${id}-h`} className="text-[22px] font-semibold tracking-[-0.02em]">{title}</h2>
      <p className="mt-1 mb-6 max-w-[720px] text-[15px] leading-normal text-muted">{intro}</p>
      {children}
    </section>
  );
}
function Table({ name, heads, children, wide = 'min-w-[720px]' }: { name: string; heads: string[]; children: ReactNode; wide?: string }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`${name} table`}>
      <table className={`w-full border-separate border-spacing-0 rounded-tile border border-line text-left text-[15px] ${wide}`}>
        <thead><tr>{heads.map((head) => <th key={head} scope="col" className="border-b border-line-2 px-4 py-3 text-[13px] font-bold text-muted">{head}</th>)}</tr></thead>
        <tbody className="[&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_th]:px-4 [&_th]:py-3 [&_th]:align-top [&>tr:not(:last-child)>*]:border-b [&>tr:not(:last-child)>*]:border-line">{children}</tbody>
      </table>
    </div>
  );
}

export default async function AdminPage({ searchParams }: PageProps<'/team/admin'>) {
  const user = await requireAdmin();
  const now = panelNow();
  const asked = await searchParams;
  const before = Number(asked.before) > 0 && Number.isSafeInteger(Number(asked.before)) ? Number(asked.before) : null;
  const seller = typeof asked.seller === 'string' && asked.seller.trim() ? toLoginName(asked.seller) : null;
  const [team, statuses, found] = await Promise.all([readTeam(), readStatusTable(), readAudit(before, seller)]);
  const entries = found.slice(0, AUDIT_PAGE);
  const older = found.length > AUDIT_PAGE ? `/team/admin?${new URLSearchParams({ before: String(entries.at(-1)!.id), ...(seller ? { seller } : {}) })}#log` : null;

  return (
    <TeamShell page="admin" user={user} now={now}>
      <TitleBand label="Scalerbees team · Admin" title={<>Logins, statuses <Accent>and the log.</Accent></>}>
        Who on the team can sign in, what each AiShyp status means, and everything that was changed.
      </TitleBand>
      <PageMain>
        <Card id="team" title="Team logins" intro="Each person has their own login, so the log shows who did what. Sellers get their login in Seller setup.">
          <Table name="Team logins" heads={['Name', 'Can do', 'Status', 'Last signed in', 'Change']} wide="min-w-[960px]">
            {team.map((member) => {
              const locked = Boolean(member.locked_until && member.locked_until > now);
              return (
                <tr key={member.id}>
                  <th scope="row" className="font-semibold">{member.name}{member.id === user.user_id && ' (you)'}<span className="block text-[13px] font-medium text-muted">{member.login_name}</span></th>
                  <td>{member.role === 'admin' ? 'Team admin' : 'Team member'}</td>
                  <td>{member.status !== 'active' ? <StateChip tone="look">Switched off</StateChip> : locked ? <StateChip tone="failed">Locked</StateChip> : <StateChip tone="ok">Active</StateChip>}</td>
                  <td className="text-muted">{member.last_login_at ? momentWords(member.last_login_at, now) : 'Not yet'}</td>
                  <td><TeamButtons id={member.id} name={member.name} role={member.role} status={member.status} locked={locked} self={member.id === user.user_id} /></td>
                </tr>
              );
            })}
          </Table>
          <h3 className="mt-7 mb-4 text-base font-bold">Add a team member</h3>
          <AddTeamForm />
        </Card>

        <Card id="statuses" title="AiShyp statuses" intro="What each status of a parcel counts as in the P&L. A status that is not in this table counts as in transit and is shown on All sellers.">
          {statuses.unknown.length > 0 && <p className="mb-5 rounded-tile bg-gold-soft px-5 py-3.5 text-[15px]"><strong>Not in the table yet:</strong> {statuses.unknown.join(', ')}</p>}
          {statuses.rows.length > 0 ? (
            <Table name="AiShyp statuses" heads={['Status from AiShyp', 'Counts as', 'Final']} wide="min-w-[480px]">
              {statuses.rows.map((row) => <tr key={row.source_status}><th scope="row" className="font-semibold">{row.source_status}</th><td>{STATE_NAMES[row.state]}</td><td>{row.is_final ? 'Yes' : 'No'}</td></tr>)}
            </Table>
          ) : <p className="text-[15px] text-muted">The table is empty. It is filled from AiShyp’s real answers once the API key works.</p>}
          <h3 className="mt-7 mb-4 text-base font-bold">Add or change a status</h3>
          <StatusForm unknown={statuses.unknown} />
        </Card>

        <Card id="log" title="Audit log" intro="Sign-ins, opened panels, downloads and every change, newest first. A key or password is only ever shown as replaced.">
          <form className="mb-5 flex flex-wrap items-center gap-2.5" action="/team/admin#log">
            <input name="seller" aria-label="Seller ID" defaultValue={seller ?? ''} placeholder="Seller ID" className="min-h-11 rounded-field border border-line-2 bg-white px-4 text-[15px] font-medium" />
            <button type="submit" className="min-h-11 cursor-pointer rounded-pill border border-line-2 px-[18px] text-sm font-semibold hover:bg-paper">Show this seller</button>
            {(seller || before) && <Link href="/team/admin#log" className="px-2 py-3 text-sm font-semibold underline">Show everything, newest first</Link>}
          </form>
          {entries.length === 0 ? <p className="text-[15px] text-muted">Nothing here yet.</p> : (
            <Table name="Audit log" heads={['When', 'Who', 'What', 'Seller', 'Details']} wide="min-w-[960px]">
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td className="whitespace-nowrap text-muted">{momentWords(entry.happened_at, now)}</td>
                  <td className="font-semibold">{entry.user_name}</td>
                  <td>{actionWords(entry.action)}</td>
                  <td className="whitespace-nowrap">{entry.seller_code ?? ''}</td>
                  <td className="max-w-[420px] text-sm break-words text-muted">{detailWords(entry.action, entry.detail).map((line, at) => <span key={at} className="block">{line}</span>)}{entry.in_view_as && entry.action !== 'view_as' && <span className="block">in the seller’s panel</span>}</td>
                </tr>
              ))}
            </Table>
          )}
          {older && <p className="mt-5"><Link href={older} className="text-[15px] font-semibold underline">Older entries →</Link></p>}
        </Card>
      </PageMain>
    </TeamShell>
  );
}
