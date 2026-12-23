// S4 History (SPEC.md section 7).
import type { Metadata } from 'next';
import { requireSeller } from '../../../auth/current.ts';
import { Accent, EmptyCard, Figure, StatusChip } from '../../../components/parts.tsx';
import { PageMain, SellerShell, TitleBand } from '../../../components/seller-shell.tsx';
import { readPeriods, readSeller, type SavedPeriod } from '../../../data/seller-pages.ts';
import { shareOfSales } from '../../../engine/compute.ts';
import { ratio } from '../../../engine/money.ts';
import { addDays, istDay, weekStart } from '../../../engine/periods.ts';
import { panelNow } from '../../../lib/clock.ts';
import { count, dayRange, longDate, percent, rupees } from '../../../lib/format.ts';
import { ExportForm } from './export-form.tsx';

export const metadata: Metadata = { title: 'History · Scalerbees' };

const HEADS: [string, string][] = [['Week', '13%'], ['Status', '10%'], ['Orders', '6%'], ['AWB', '6%'], ['Delivered', '7%'], ['RTO %', '7%'],
  ['Total Sales', '9%'], ['Shipping', '8%'], ['Marketing*', '9%'], ['Fees', '7%'], ['Product cost', '9%'], ['Net profit', '9%']];

type Sums = Pick<SavedPeriod, 'total_orders' | 'awb_generated_orders' | 'delivered_orders' | 'rto_orders' | 'total_sales'
  | 'shipping_charge' | 'shipping_adjusted' | 'marketing_spend' | 'scalerbees_fees' | 'product_cost_b' | 'net_profit'>;

function cells(row: Sums): { text: string; moves: boolean }[] {
  return [
    { text: count(row.total_orders), moves: false },
    { text: count(row.awb_generated_orders), moves: false },
    { text: count(row.delivered_orders), moves: true },
    { text: percent(ratio(row.rto_orders, row.awb_generated_orders)), moves: true },
    { text: rupees(row.total_sales), moves: true },
    { text: rupees(row.shipping_charge + row.shipping_adjusted), moves: false },
    { text: rupees(row.marketing_spend), moves: false },
    { text: rupees(row.scalerbees_fees), moves: true },
    { text: rupees(row.product_cost_b), moves: true },
  ];
}

function addUp(weeks: SavedPeriod[]): Sums {
  const of = (field: keyof Sums) => weeks.reduce((sum, week) => sum + week[field], 0);
  return {
    total_orders: of('total_orders'), awb_generated_orders: of('awb_generated_orders'), delivered_orders: of('delivered_orders'),
    rto_orders: of('rto_orders'), total_sales: of('total_sales'), shipping_charge: of('shipping_charge'),
    shipping_adjusted: of('shipping_adjusted'), marketing_spend: of('marketing_spend'), scalerbees_fees: of('scalerbees_fees'),
    product_cost_b: of('product_cost_b'), net_profit: of('net_profit'),
  };
}

export default async function HistoryPage() {
  const viewer = await requireSeller();
  const { seller_id } = viewer;
  const now = panelNow();
  const today = istDay(now);
  const [{ seller, updated_at }, weeks] = await Promise.all([readSeller(seller_id, 'other'), readPeriods(seller_id, 'weekly')]);
  const sums = addUp(weeks);
  const predicted = weeks.filter((week) => week.is_predicted).length;
  const running = weekStart(today);
  const lastDay = addDays(running, -1);

  return (
    <SellerShell page="history" viewer={viewer} seller={seller} updated={updated_at} now={now}>
      <TitleBand label={`${seller.display_name} · History`} title={<>Every week, <Accent>on record.</Accent></>}>
        All weeks since your store went live with Scalerbees on {longDate(seller.went_live_on)}, newest first.
      </TitleBand>
      <PageMain>
        {weeks.length === 0 ? (
          <EmptyCard title="Your first week is still running">It joins this list on the Monday after it ends.</EmptyCard>
        ) : (
          <>
            <ExportForm first={weeks.at(-1)!.start} last={lastDay} yearStart={`${today.slice(0, 4)}-01-01`} />
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Every week">
              <div className="min-w-[1080px] overflow-clip rounded-card border border-line bg-white">
                <table className="w-full whitespace-nowrap border-separate border-spacing-0 text-[15px]">
                  <caption className="sr-only">Every completed week, newest first</caption>
                  <thead>
                    <tr className="text-[13px] text-muted">
                      {HEADS.map(([name, width], i) => (
                        <th key={name} scope="col" style={{ width }} className={`border-b border-line-2 px-2.5 pt-4 pb-3.5 align-bottom font-bold whitespace-nowrap ${i < 2 ? 'text-left' : 'text-right'} ${i === 0 ? 'sticky left-0 z-10 bg-white pl-4 sm:pl-6' : ''} ${i === HEADS.length - 1 ? 'pr-6' : ''}`}>{name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {weeks.map((week, i) => {
                      const look = `${i === weeks.length - 1 ? '' : 'border-b border-line'} ${week.is_predicted ? 'bg-gold-soft' : 'bg-white'}`;
                      return (
                        <tr key={week.start}>
                          <th scope="row" className={`sticky left-0 z-10 py-4 pr-2.5 pl-4 text-left font-semibold whitespace-nowrap sm:pl-6 ${look}`}>{dayRange(week.start, addDays(week.start, 6), today)}</th>
                          <td className={`px-2.5 py-4 ${look}`}><StatusChip predicted={week.is_predicted} /></td>
                          {cells(week).map(({ text, moves }, at) => (
                            <td key={at} className={`px-2.5 py-4 text-right ${look}`}><Figure predicted={moves && week.is_predicted}>{text}</Figure></td>
                          ))}
                          <td className={`py-3 pr-6 pl-2.5 text-right ${look} ${week.net_profit < 0 ? 'text-loss' : ''}`}>
                            <div className="font-bold"><Figure predicted={week.is_predicted}>{rupees(week.net_profit)}</Figure></div>
                            <div className={`mt-0.5 text-[13px] ${week.net_profit < 0 ? '' : 'text-muted'}`}>{percent(shareOfSales(week.net_profit, week.total_sales))}</div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-ink font-bold text-white">
                      <th scope="row" className="sticky left-0 z-10 bg-ink py-[18px] pr-2.5 pl-4 text-left whitespace-nowrap sm:pl-6">{weeks.length === 1 ? '1 week' : `All ${count(weeks.length)} weeks`}</th>
                      <td className="px-2.5 text-[13px] font-medium text-muted-on-dark">{predicted > 0 && `${predicted} predicted`}</td>
                      {cells(sums).map(({ text }, at) => <td key={at} className="px-2.5 text-right">{text}</td>)}
                      <td className={`py-3.5 pr-6 pl-2.5 text-right ${sums.net_profit < 0 ? 'text-loss-on-dark' : ''}`}>
                        <div>{rupees(sums.net_profit)}</div>
                        <div className={`mt-0.5 text-[13px] font-medium ${sums.net_profit < 0 ? '' : 'text-muted-on-dark'}`}>{percent(shareOfSales(sums.net_profit, sums.total_sales))}</div>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
            <p className="max-w-[860px] text-sm leading-relaxed text-muted">Shipping is the flat charge on every AWB plus refunds and extra charges. * Marketing includes 18% GST. Dotted figures belong to predicted weeks and will move until they settle. The week of {dayRange(running, addDays(running, 6), today)} is still running and joins this list on Monday.</p>
          </>
        )}
      </PageMain>
    </SellerShell>
  );
}
