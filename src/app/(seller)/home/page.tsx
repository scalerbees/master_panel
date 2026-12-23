// S2 Home (SPEC.md section 6).
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { requireSeller } from '../../../auth/current.ts';
import { Accent, EmptyCard, LinkSwitch, StatusChip } from '../../../components/parts.tsx';
import { SellerShell } from '../../../components/seller-shell.tsx';
import { readDays, readGstRate, readPeriods, readSeller, type SavedPeriod } from '../../../data/seller-pages.ts';
import { shareOfSales } from '../../../engine/compute.ts';
import { homeCard } from '../../../engine/home.ts';
import { addDays, istDay } from '../../../engine/periods.ts';
import { panelNow } from '../../../lib/clock.ts';
import { count, dayMonth, dayName, dayRange, fullDate, longDayRange, percent, rupees } from '../../../lib/format.ts';
import { OrdersChart, RevenueChart } from './trend-charts.tsx';

export const metadata: Metadata = { title: 'Home · Scalerbees' };

const RANGES = [{ days: 7, words: 'seven days.' }, { days: 14, words: 'fourteen days.' }, { days: 30, words: 'thirty days.' }];

function DayCard({ title, note, dates, card, gold = false }: {
  title: string; note?: string; dates: string; card: ReturnType<typeof homeCard>; gold?: boolean;
}) {
  const quiet = gold ? 'text-[#3d3415]' : 'text-muted-on-dark';
  const line = gold ? 'border-ink/22' : 'border-white/13';
  const pair = (value: string, name: string) => (
    <div><dd className="text-[28px] leading-[1.1] font-semibold tracking-[-0.02em]">{value}</dd><dt className={`mt-1.5 text-sm ${quiet}`}>{name}</dt></div>
  );
  const small = (value: string, name: string) => (
    <div><dd className="text-[17px] font-semibold">{value}</dd><dt className={`mt-1 text-[13px] ${quiet}`}>{name}</dt></div>
  );
  return (
    <article className={`flex flex-col gap-[22px] rounded-card border p-6 sm:p-7 ${gold ? 'border-gold bg-gold text-ink' : 'border-white/13 bg-ink-2'}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-[-0.01em]">{title} {note && <span className={`text-sm font-medium ${quiet}`}>{note}</span>}</h2>
        <span className={`text-sm ${quiet}`}>{dates}</span>
      </div>
      <div>
        <p className="text-[clamp(40px,12vw,52px)] leading-none font-semibold tracking-[-0.035em]">{rupees(card.gross_revenue)}</p>
        <p className={`mt-2.5 text-sm ${quiet}`}>Gross revenue</p>
      </div>
      <dl className={`grid grid-cols-2 gap-4 border-t pt-[22px] [&>div]:flex [&>div]:flex-col ${line}`}>
        {pair(count(card.orders), 'Orders')}{pair(rupees(card.ad_spend_incl_gst), 'Ad spend*')}
      </dl>
      <dl className={`grid grid-cols-3 gap-3 border-t pt-[18px] [&>div]:flex [&>div]:flex-col ${line}`}>
        {small(card.roas.toFixed(2), 'ROAS')}{small(rupees(card.cost_per_order), 'Cost per order')}{small(rupees(card.avg_order_value), 'Avg. order')}
      </dl>
    </article>
  );
}

function WeekCard({ title, week, today, facts, link }: {
  title: string; week: SavedPeriod; today: string; facts: [string, string][]; link: string;
}) {
  return (
    <section className="flex flex-col gap-[18px] rounded-card border border-line bg-white p-6 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h3 className="text-lg font-semibold tracking-[-0.01em]">{title} <span className="font-normal text-muted">{dayRange(week.start, addDays(week.start, 6), today)}</span></h3>
        <StatusChip predicted={week.is_predicted} />
      </div>
      <p className="flex flex-wrap items-baseline gap-x-3.5 gap-y-2">
        <span className={`text-[40px] leading-none font-semibold tracking-[-0.03em] ${week.net_profit < 0 ? 'text-loss' : ''} ${week.is_predicted ? 'underline decoration-chart-spend decoration-dotted decoration-2 underline-offset-8' : ''}`}>{rupees(week.net_profit)}</span>
        <span className="text-base text-muted">net profit, {percent(shareOfSales(week.net_profit, week.total_sales))} of total sales</span>
      </p>
      <div className="flex flex-wrap gap-x-7 gap-y-2 border-t border-line pt-[18px] text-[15px] text-muted">
        {facts.map(([name, value]) => <span key={name}>{name} <strong className="font-semibold text-ink">{value}</strong></span>)}
      </div>
      <Link href="/pnl" className="self-start py-3 text-[15px] leading-5 font-semibold underline hover:text-gold-text">{link}</Link>
    </section>
  );
}

export default async function HomePage({ searchParams }: PageProps<'/home'>) {
  const viewer = await requireSeller();
  const { seller_id } = viewer;
  const now = panelNow();
  const today = istDay(now);
  const asked = Number((await searchParams).days);
  const range = RANGES.find(({ days }) => days === asked) ?? RANGES[1];

  const [{ seller, updated_at }, saved, weeks, gst] = await Promise.all([
    readSeller(seller_id, 'home'), readDays(seller_id, addDays(today, -29), today), readPeriods(seller_id, 'weekly', 6), readGstRate(today),
  ]);
  const byDate = new Map(saved.map((day) => [day.date, day]));
  const dayOf = (date: string) => byDate.get(date) ?? { date, orders: 0, gross_revenue: '0', ad_spend_ex_gst: '0', ad_spend_incl_gst: 0 };
  /** The days up to today, oldest first, starting no earlier than the first day with numbers. */
  const lastDays = (length: number) => Array.from({ length }, (_, i) => addDays(today, i - length + 1));
  const first = saved[0]?.date ?? today;
  const shown = lastDays(range.days).filter((date) => date >= first).map(dayOf);
  const cardOf = (dates: string[]) => homeCard(dates.map(dayOf), gst);
  const settled = weeks.find((week) => !week.is_predicted);
  const predicted = weeks.find((week) => week.is_predicted);
  const cards: ReactNode[] = [];
  if (settled) {
    cards.push(<WeekCard key="settled" title="Latest settled week" week={settled} today={today} link="Open the P&L →"
      facts={[['Total sales', rupees(settled.total_sales)], ['Delivered', percent(settled.delivered_pct)], ['RTO', percent(settled.rto_pct)]]} />);
  }
  if (predicted) {
    cards.push(<WeekCard key="predicted" title="Last week" week={predicted} today={today} link="See how it is predicted →"
      facts={[['Total sales', rupees(predicted.total_sales)], ['In transit', `${count(predicted.in_transit_count)} of ${count(predicted.awb_generated_orders)}`], ['Settles', dayMonth(predicted.settles_on)]]} />);
  }

  return (
    <SellerShell page="home" viewer={viewer} seller={seller} updated={updated_at} now={now}>
      <section className="bg-ink bg-[radial-gradient(70%_90%_at_85%_0%,rgba(233,188,85,.16),transparent_60%)] text-white">
        <div className="mx-auto max-w-page px-5 pt-9 pb-12 sm:px-8 sm:pt-14 sm:pb-[72px]">
          <p className="text-sm font-bold tracking-[0.08em] text-gold uppercase">{fullDate(today)}</p>
          <h1 className="mt-3.5 text-[clamp(40px,5vw,60px)] leading-[1.05] font-semibold tracking-[-0.035em]">Your store, <Accent>today.</Accent></h1>
          <p className="mt-4 max-w-[600px] text-lg leading-normal text-on-dark">Ad spend, orders and gross revenue for {seller.display_name}, by the day each order was placed.</p>
          <div className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] gap-5 sm:mt-10">
            <DayCard title="Today" note="so far" dates={dayName(today)} card={cardOf([today])} />
            <DayCard title="Yesterday" dates={dayName(addDays(today, -1))} card={cardOf([addDays(today, -1)])} />
            <DayCard title="Last 7 days" dates={dayRange(addDays(today, -6), today, today)} card={cardOf(lastDays(7))} gold />
          </div>
        </div>
      </section>
      <main className="mx-auto flex max-w-page flex-col gap-6 px-5 pt-10 pb-16 sm:px-8 sm:pt-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-[32px] leading-[1.1] font-semibold tracking-[-0.03em]">The last <Accent onLight>{range.words}</Accent></h2>
            <p className="mt-2 text-base text-muted">{longDayRange(shown[0].date, today)}, day by day.</p>
          </div>
          <LinkSwitch label="Range" options={RANGES.map(({ days }) => ({ text: `${days} days`, href: `/home?days=${days}`, current: days === range.days }))} />
        </div>
        <div className="flex flex-wrap gap-5">
          <RevenueChart key={range.days} days={shown.map((day) => ({ date: day.date, orders: day.orders, gross_revenue: Number(day.gross_revenue), ad_spend: day.ad_spend_incl_gst }))} />
          <OrdersChart days={shown.map((day) => ({ date: day.date, orders: day.orders, gross_revenue: 0, ad_spend: 0 }))} />
        </div>
        {cards.length > 0
          ? <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(420px,100%),1fr))] gap-5">{cards}</div>
          : <EmptyCard title="Your first week is still running">Your profit and loss appears here on the Monday after your first full week.</EmptyCard>}
        <p className="mt-2 max-w-[820px] text-sm leading-relaxed text-muted">* Ad spend is what Meta charged plus 18% GST. Gross revenue is the order value of every order placed that day and not cancelled. Today’s figures are still filling in, and the dashed marks show them.</p>
      </main>
    </SellerShell>
  );
}
