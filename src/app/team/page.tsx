// S6 Master panel (SPEC.md section 8).
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { requireTeam } from '../../auth/current.ts';
import { Accent, DownloadIcon, LinkSwitch, StatusChip } from '../../components/parts.tsx';
import { PageMain, TitleBand } from '../../components/seller-shell.tsx';
import { TeamShell } from '../../components/team-shell.tsx';
import { type MasterRow, readMaster, readSetting } from '../../data/team-pages.ts';
import { shareOfSales } from '../../engine/compute.ts';
import { Decimal } from '../../engine/money.ts';
import { istDay, weekStart } from '../../engine/periods.ts';
import { panelNow } from '../../lib/clock.ts';
import { count, dayMonth, inPercent, percent, rupees } from '../../lib/format.ts';
import { totalsOf } from '../../lib/totals.ts';
import { chosenPeriod } from './period.ts';
import { PeriodSelect } from './period-select.tsx';
import { SellersTable, type ShownRow } from './sellers-table.tsx';

export const metadata: Metadata = { title: 'All sellers · Scalerbees' };

function Tile({ name, value, note, gold = false }: { name: string; value: string; note: string; gold?: boolean }) {
  const quiet = gold ? 'text-[#3d3415]' : 'text-muted-on-dark';
  return (
    <div className={`rounded-card border p-6 ${gold ? 'border-gold bg-gold text-ink' : 'border-white/13 bg-ink-2'}`}>
      <p className={`text-sm font-semibold ${quiet}`}>{name}</p>
      <p className="mt-3 text-[38px] leading-none font-semibold tracking-[-0.03em]">{value}</p>
      <p className={`mt-2.5 text-sm ${quiet}`}>{note}</p>
    </div>
  );
}

const share = (value: number, sales: number) => percent(shareOfSales(value, sales));

function shown(row: MasterRow): ShownRow {
  const { code, display_name, health } = row;
  if (row.total_orders === null) return { code, display_name, health, predicted: false, cells: Array.from({ length: 6 }, () => ({ value: '–' })) };
  const sales = row.total_sales!;
  return {
    code, display_name, health, predicted: row.is_predicted!,
    cells: [
      { value: count(row.total_orders) }, { value: percent(row.rto_pct!), moves: true }, { value: rupees(sales), strong: true, moves: true },
      { value: rupees(row.marketing_spend!), share: share(row.marketing_spend!, sales) },
      // Shown as what Scalerbees earns, so without the minus sign.
      { value: rupees(-row.scalerbees_fees!), moves: true },
      { value: rupees(row.net_profit!), share: share(row.net_profit!, sales), strong: true, loss: row.net_profit! < 0, moves: true },
    ],
  };
}

export default async function TeamPage({ searchParams }: PageProps<'/team'>) {
  const user = await requireTeam();
  const now = panelNow();
  const { kind, start, options, predicted, settles_on } = await chosenPeriod(await searchParams, now);
  const today = istDay(now);
  // With no finished period yet, the sellers are listed with empty numbers.
  const [{ rows, updated_at }, gst] = await Promise.all([readMaster(kind, start ?? weekStart(today), now), readSetting('gst_rate', today)]);
  const total = totalsOf(rows);
  const live = rows.filter((row) => row.status === 'live');
  const look = rows.filter((row) => row.health.level !== 'ok').length;
  const withGst = inPercent(new Decimal('0.03').times(new Decimal(1).plus(gst)));
  const cell = (value: ReactNode, under?: string, extra = '') => (
    <td className={`px-3 py-4 text-right whitespace-nowrap ${extra}`}>{value}{under && <div className="mt-0.5 text-[13px] font-medium text-muted-on-dark">{under}</div>}</td>
  );

  return (
    <TeamShell page="sellers" user={user} updated={updated_at} now={now}>
      <TitleBand label="Scalerbees team · All sellers" title={<>Every seller, <Accent>one view.</Accent></>}
        action={(
          <div className="flex flex-wrap items-center gap-3">
            {predicted && <StatusChip predicted title={`Settles on ${dayMonth(settles_on!)}.`} />}
            {start && <PeriodSelect view={kind} value={start} options={options} />}
            <LinkSwitch onDark label="View" options={[
              { text: 'Weekly', href: '/team', current: kind === 'weekly' }, { text: 'Monthly', href: '/team?view=monthly', current: kind === 'monthly' }]} />
          </div>
        )}
        below={(
          <div className="mx-auto grid max-w-page grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-5 px-5 pb-10 sm:px-8 sm:pb-12">
            <Tile name="Sellers live" value={count(live.length)} note={look === 0 ? 'All up to date' : `${count(rows.length - look)} up to date, ${count(look)} ${look === 1 ? 'needs' : 'need'} a look`} />
            <Tile name="Total sales" value={rupees(total.total_sales)} note={`${count(total.delivered)} delivered of ${count(total.awb)} shipped`} />
            <Tile name="Sellers’ net profit" value={rupees(total.net_profit)} note={`${share(total.net_profit, total.total_sales)} of total sales`} />
            <Tile gold name="Scalerbees fees" value={rupees(-total.scalerbees_fees)} note="Commission plus GST on total sales" />
          </div>
        )}>
        One row per seller for the period you choose, with the fees Scalerbees earns and a note on each data feed.
      </TitleBand>
      <PageMain>
        <SellersTable rows={rows.map(shown)} admin={user.role === 'admin'}
          download={start && <a href={`/team/download?view=${kind}&period=${start}`} className="inline-flex min-h-[52px] items-center gap-2.5 rounded-pill border border-line-2 bg-white px-[22px] text-[15px] font-semibold hover:bg-paper"><DownloadIcon />Download CSV</a>}
          total={rows.length > 0 && (
            <tfoot>
              <tr className="bg-ink font-bold text-white [&>*]:bg-ink [&>*]:shadow-[1px_0_0_var(--color-ink)]">
                <th scope="row" className="py-4 pr-3 pl-6 text-left">All {count(rows.length)} {rows.length === 1 ? 'seller' : 'sellers'}</th>
                {cell(count(total.total_orders))}{cell(percent(total.rto_pct))}{cell(rupees(total.total_sales))}
                {cell(rupees(total.marketing_spend), share(total.marketing_spend, total.total_sales))}
                {cell(rupees(-total.scalerbees_fees), undefined, 'text-gold')}
                {cell(rupees(total.net_profit), share(total.net_profit, total.total_sales), total.net_profit < 0 ? 'text-loss-on-dark' : '')}
                <td className="py-4 pr-3 pl-5 text-sm font-medium text-on-dark">{look === 0 ? 'All up to date' : `${count(look)} ${look === 1 ? 'needs' : 'need'} a look`}</td>
                {user.role === 'admin' && <td />}
              </tr>
            </tfoot>
          )} />
        <p className="max-w-[860px] text-sm leading-relaxed text-muted">
          * Marketing includes {inPercent(gst).toString()}% GST. Scalerbees Fees are each seller’s commission plus GST ({withGst.toString()}% of Total Sales at a 3% commission), shown here as what Scalerbees earns. Data health reads the last refresh of Shopify, AiShyp and the ad accounts for each seller.
        </p>
      </PageMain>
    </TeamShell>
  );
}
