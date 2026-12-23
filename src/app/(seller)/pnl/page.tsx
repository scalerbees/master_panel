// S3 P&L, weekly and monthly.
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { requireSeller } from '../../../auth/current.ts';
import { Accent, DownloadIcon, EmptyCard, ExclamationMark, Figure, goldButton, LinkSwitch, StatusChip } from '../../../components/parts.tsx';
import { PageMain, SellerShell, TitleBand } from '../../../components/seller-shell.tsx';
import { type PeriodKind, readPeriods, readSeller, type SavedPeriod } from '../../../data/seller-pages.ts';
import { shareOfSales } from '../../../engine/compute.ts';
import { addDays, istDay } from '../../../engine/periods.ts';
import { panelNow } from '../../../lib/clock.ts';
import { lastDayOf } from '../../../lib/export-file.ts';
import { count, dayMonth, dayRange, monthName, percent, rupees } from '../../../lib/format.ts';

export const metadata: Metadata = { title: 'P&L · Scalerbees' };

type Row = {
  name: string; note?: string; field: keyof SavedPeriod; as: 'count' | 'percent' | 'rupees';
  strong?: boolean; sub?: boolean; share?: boolean;
  /** The prediction changes this row (P10). */
  moves?: boolean;
};

const ORDERS: Row[] = [
  { name: 'Total Orders', field: 'total_orders', as: 'count', strong: true },
  { name: 'Cancelled Orders', field: 'cancelled_orders', as: 'count' },
  { name: 'of which awaiting AWB', field: 'awaiting_awb', as: 'count', sub: true },
  { name: 'AWB Generated Orders', field: 'awb_generated_orders', as: 'count', strong: true },
  { name: 'In-Transit Orders', field: 'in_transit_orders', as: 'count' },
  { name: 'Delivered Orders', field: 'delivered_orders', as: 'count', moves: true },
  { name: 'RTO Orders', field: 'rto_orders', as: 'count', moves: true },
  { name: 'Lost Orders', field: 'lost_orders', as: 'count' },
  { name: 'RTO %', field: 'rto_pct', as: 'percent', moves: true },
  { name: 'Delivered %', field: 'delivered_pct', as: 'percent', moves: true },
];
const MONEY: Row[] = [
  { name: 'Gross Revenue', note: 'shipped orders', field: 'gross_revenue', as: 'rupees' },
  { name: 'Total Sales', note: 'delivered orders', field: 'total_sales', as: 'rupees', strong: true, moves: true },
  { name: 'Shipping Charge', field: 'shipping_charge', as: 'rupees', share: true },
  { name: 'Shipping Adjusted', field: 'shipping_adjusted', as: 'rupees', share: true },
  { name: 'Marketing Spend*', field: 'marketing_spend', as: 'rupees', share: true },
  { name: 'Meta', field: 'meta_spend', as: 'rupees', sub: true },
  { name: 'Google', field: 'google_spend', as: 'rupees', sub: true },
  { name: 'Scalerbees Fees', field: 'scalerbees_fees', as: 'rupees', share: true, moves: true },
  { name: 'Net Sum', note: '[A]', field: 'net_sum_a', as: 'rupees', strong: true, share: true, moves: true },
  { name: 'Product Cost', note: '[B]', field: 'product_cost_b', as: 'rupees', share: true, moves: true },
];

function shownValue(row: Row, period: SavedPeriod): string {
  const value = period[row.field] as number | string;
  if (row.as === 'percent') return percent(value);
  if (Number(value) === 0) return '–';
  return row.as === 'rupees' ? rupees(Number(value)) : count(Number(value));
}

/** Row names stay in view while the table scrolls sideways on a phone. */
const pinned = 'sticky left-0 z-10 text-left max-sm:w-[150px] max-sm:min-w-[150px] max-sm:pl-4';

function PnlTable({ caption, periods, rows, head, foot }: { caption: string; periods: SavedPeriod[]; rows: Row[]; head: ReactNode; foot?: ReactNode }) {
  return (
    <div className="overflow-clip rounded-card border border-line bg-white">
      <table className="w-full table-fixed border-separate border-spacing-0 text-[15px]">
        <caption className="sr-only">{caption}</caption>
        <colgroup><col className="w-[22%] max-sm:w-[150px]" />{periods.map(({ start }) => <col key={start} />)}</colgroup>
        <thead>{head}</thead>
        <tbody>
          {rows.map((row, at) => {
            const edge = at === rows.length - 1 ? '' : 'border-b border-line';
            const space = row.sub ? 'py-[9px] text-sm' : 'py-[13px]';
            return (
              <tr key={row.field}>
                <th scope="row" className={`${pinned} ${edge} ${space} bg-white pr-4 ${row.sub ? 'pl-11 font-normal text-muted max-sm:pl-7' : `pl-6 ${row.strong ? 'font-semibold' : 'font-medium'}`}`}>
                  {row.name}{row.note && <span className={row.note.startsWith('[') ? 'font-medium text-muted' : 'font-normal text-muted max-sm:block'}> {row.note}</span>}
                  {row.field === 'google_spend' && periods.every((period) => period.google_spend === 0) && <span className="text-[13px]"> · not connected yet</span>}
                </th>
                {periods.map((period) => (
                  <td key={period.start} className={`${edge} ${space} px-4 text-right ${period.is_predicted ? 'bg-gold-soft' : ''} ${row.sub ? 'font-medium text-muted' : row.strong ? 'font-semibold' : 'font-medium'}`}>
                    <Figure predicted={Boolean(row.moves) && period.is_predicted}>{shownValue(row, period)}</Figure>
                    {row.share && <div className="mt-0.5 text-[13px] font-normal text-muted">{percent(shareOfSales(Number(period[row.field]), period.total_sales))}</div>}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        {foot && <tfoot>{foot}</tfoot>}
      </table>
    </div>
  );
}

export default async function PnlPage({ searchParams }: PageProps<'/pnl'>) {
  const viewer = await requireSeller();
  const { seller_id } = viewer;
  const kind: PeriodKind = (await searchParams).view === 'monthly' ? 'monthly' : 'weekly';
  const weekly = kind === 'weekly';
  const now = panelNow();
  const today = istDay(now);
  const [{ seller, updated_at }, periods] = await Promise.all([readSeller(seller_id, 'other'), readPeriods(seller_id, kind, 6)]);

  const nameOf = (period: SavedPeriod) => (weekly ? dayRange(period.start, addDays(period.start, 6), today) : monthName(period.start));
  const predicted = periods.filter((period) => period.is_predicted);
  const settledUsed = Math.min(4, periods.filter((period) => !period.is_predicted && period.awb_generated_orders > 0).length);
  const rate = predicted[0]?.predicted_rto_pct;
  const download = periods.length > 0 && `/history/download?${new URLSearchParams({
    period: 'custom', rows: kind, format: 'csv', from: periods.at(-1)!.start, to: lastDayOf(kind, periods[0].start) })}`;

  const headCell = (period: SavedPeriod) => `border-b border-line-2 px-4 text-right align-bottom ${period.is_predicted ? 'bg-gold-soft' : ''}`;
  const headName = `${pinned} border-b border-line-2 bg-white pr-4 pl-6 align-bottom text-[13px] font-bold tracking-[0.08em] text-muted uppercase`;

  return (
    <SellerShell page="pnl" viewer={viewer} seller={seller} updated={updated_at} now={now}>
      <TitleBand label={`${seller.display_name} · Profit and loss`}
        title={<>Your <Accent>profit,</Accent> {weekly ? 'week by week.' : 'month by month.'}</>}
        action={(
          <div className="flex flex-wrap items-center gap-3">
            <LinkSwitch onDark label="View" options={[
              { text: 'Weekly', href: '/pnl', current: weekly }, { text: 'Monthly', href: '/pnl?view=monthly', current: !weekly }]} />
            {download && <a href={download} className={goldButton}><DownloadIcon />Download CSV</a>}
          </div>
        )}>
        The last six {weekly ? 'weeks' : 'months'}, newest first. The full list sits under <Link href="/history" className="text-gold underline">History</Link>.
      </TitleBand>
      <PageMain>
        {periods.length === 0 ? (
          <EmptyCard title={`Your first ${weekly ? 'week' : 'month'} is still running`}>
            {weekly ? 'It appears here on the Monday after it ends.' : 'It appears here on the 1st of the next month.'}
          </EmptyCard>
        ) : (
          <>
            {/* The scroll area can be focused, so the table also scrolls with the arrow keys. */}
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Profit and loss table">
              <div className="flex flex-col gap-5" style={{ minWidth: periods.length > 3 ? 940 : undefined }}>
                <PnlTable caption="Orders" periods={periods} rows={ORDERS} head={(
                  <tr>
                    <th scope="col" className={`${headName} pt-5 pb-[18px]`}>Orders</th>
                    {periods.map((period) => (
                      <th key={period.start} scope="col" className={`${headCell(period)} pt-5 pb-[18px]`}>
                        <div className="text-base font-semibold tracking-[-0.01em] whitespace-nowrap">{nameOf(period)}</div>
                        <div className="mt-2"><StatusChip predicted={period.is_predicted} title={`Predicted: ${count(period.in_transit_count)} of ${count(period.awb_generated_orders)} shipped orders are still in transit. Settles on ${dayMonth(period.settles_on)}.`} /></div>
                        <div className="mt-1.5 text-[13px] font-medium text-muted">{period.is_predicted ? `settles ${dayMonth(period.settles_on)}` : 'final'}</div>
                      </th>
                    ))}
                  </tr>
                )} />
                <PnlTable caption="Revenue and costs" periods={periods} rows={MONEY} head={(
                  <tr>
                    <th scope="col" className={`${headName} pt-4 pb-3.5`}>Revenue and costs</th>
                    {periods.map((period) => <th key={period.start} scope="col" className={`${headCell(period)} pt-4 pb-3.5 text-[13px] font-semibold whitespace-nowrap text-muted`}>{nameOf(period)}</th>)}
                  </tr>
                )} foot={(
                  <tr className="bg-ink text-white">
                    <th scope="row" className={`${pinned} bg-ink py-5 pr-4 pl-6 text-[17px] font-bold`}>Net Profit <span className="font-medium text-muted-on-dark">[A+B]</span></th>
                    {periods.map((period) => {
                      const loss = period.net_profit < 0;
                      return (
                        <td key={period.start} className={`px-4 py-5 text-right ${loss ? 'text-loss-on-dark' : ''}`}>
                          <div className="text-lg font-bold tracking-[-0.01em]"><Figure onDark predicted={period.is_predicted}>{rupees(period.net_profit)}</Figure></div>
                          <div className={`mt-[3px] text-[13px] font-medium ${loss ? '' : 'text-muted-on-dark'}`}>{percent(shareOfSales(period.net_profit, period.total_sales))}</div>
                        </td>
                      );
                    })}
                  </tr>
                )} />
              </div>
            </div>
            <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-x-10 gap-y-5 text-[15px] leading-relaxed text-muted [&_h2]:mb-1.5 [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-ink">
              <div>
                <h2 className="flex items-center gap-2"><ExclamationMark large />Predicted {weekly ? 'weeks' : 'months'}</h2>
                <p>{weekly ? <>Parcels from the two newest weeks are still on the road. Until they land, delivered and RTO orders are estimated{rate && <> at a {percent(rate)} RTO rate, {settledUsed === 0 ? 'the starting estimate until your first week settles' : settledUsed === 1 ? 'the rate of the last settled week' : `the average of the last ${['two', 'three', 'four'][settledUsed - 2]} settled weeks`}</>}. Figures with a dotted underline will move until the week settles.</>
                  : 'A month is predicted from the 1st to the 9th of the next month and settles on the 10th, even while its last weeks still show as predicted in the weekly view. Figures with a dotted underline will move until then.'}</p>
              </div>
              <div>
                <h2>* Marketing spend</h2>
                <p>What Meta charged plus 18% GST. Google Ads will sit beside it once the account is connected.</p>
              </div>
              <div>
                <h2>Reading the table</h2>
                <p>{weekly ? 'A week runs Monday to Sunday, by the day each order was placed.' : 'A month holds the orders placed in it, so it does not match a sum of weeks.'} Costs are shown as negatives and every % is a share of Total Sales. Once a {weekly ? 'week' : 'month'} settles, anything not delivered counts as RTO.</p>
              </div>
            </div>
          </>
        )}
      </PageMain>
    </SellerShell>
  );
}
