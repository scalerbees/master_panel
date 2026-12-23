'use client';
// Two graphs drawn by hand: rupees on one, orders on the other, so neither is squeezed onto the other's scale.
import { type KeyboardEvent, type PointerEvent, useState } from 'react';
import { count, dayMonth, dayName, rupees } from '../../../lib/format.ts';

export interface TrendDay { date: string; gross_revenue: number; ad_spend: number; orders: number }

const TOP = 20;
const BOTTOM = 200;

/** Four even steps to a round number at or above the largest value. */
function scaleFor(largest: number, smallestStep: number) {
  const raw = Math.max(largest / 4, smallestStep);
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= raw && Number.isInteger(n / smallestStep))!;
  return { ticks: [4, 3, 2, 1, 0].map((n) => n * step), y: (value: number) => BOTTOM - (value / (4 * step)) * (BOTTOM - TOP) };
}
const shortRupees = (value: number) => (value >= 100_000 ? `₹${value / 100_000}L` : value >= 1000 ? `₹${value / 1000}k` : `₹${value}`);

const card = 'min-w-0 rounded-card border border-line bg-white p-5 shadow-[0_1px_2px_rgba(14,42,32,.04),0_12px_32px_-18px_rgba(14,42,32,.18)] sm:p-7';

export function RevenueChart({ days }: { days: TrendDay[] }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [left, right] = [52, 700];
  const last = days.length - 1;
  const x = (i: number) => (last === 0 ? right : left + (i * (right - left)) / last);
  const { ticks, y } = scaleFor(Math.max(...days.map((day) => Math.max(day.gross_revenue, day.ad_spend))), 1);
  const every = days.length > 20 ? 5 : days.length > 8 ? 2 : 1;
  const lines = [
    { key: 'gross_revenue', name: 'Gross revenue', line: 'var(--color-chart-revenue)', dot: '#3FBF8F' },
    { key: 'ad_spend', name: 'Ad spend*', line: 'var(--color-chart-spend)', dot: 'var(--color-gold)' },
  ] as const;

  const point = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * 720;
    setChosen(Math.min(last, Math.max(0, Math.round(((at - left) / (right - left)) * last))));
  };
  const step = (event: KeyboardEvent) => {
    const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (!by) return;
    event.preventDefault();
    setChosen((now) => Math.min(last, Math.max(0, (now ?? last) + by)));
  };
  const day = chosen === null ? null : days[chosen];
  const boxX = chosen === null ? 0 : x(chosen) + 190 > right ? x(chosen) - 190 : x(chosen) + 14;

  return (
    <section className={`${card} flex-[2_1_560px] max-sm:basis-full`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-2">
        <h3 className="text-lg font-semibold tracking-[-0.01em]">Gross revenue and ad spend</h3>
        <div className="flex flex-wrap gap-x-[18px] gap-y-1.5 text-sm text-muted">
          {lines.map(({ key, name, line }) => (
            <span key={key} className="flex items-center gap-2"><span className="h-[3px] w-3.5 rounded-xs" style={{ background: line }} />{name}</span>
          ))}
        </div>
      </div>
      <p className="mt-1.5 mb-4 text-sm text-muted">Rupees per day</p>
      <div className="overflow-x-auto">
        <svg viewBox="0 0 720 236" role="img" tabIndex={0} onPointerMove={point} onPointerDown={point} onPointerLeave={() => setChosen(null)}
          onKeyDown={step} onBlur={() => setChosen(null)} className="block h-auto w-full min-w-[540px]"
          aria-label={`Line graph of gross revenue and ad spend per day. ${days.map((d) => `${dayMonth(d.date)}: ${rupees(d.gross_revenue)} and ${rupees(d.ad_spend)}`).join('. ')}.`}>
          {ticks.map((tick, i) => (
            <g key={i}>
              <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? 'var(--color-line-2)' : 'var(--color-line)'} />
              <text x="42" y={y(tick) + 4} fontSize="12" textAnchor="end" fill="var(--color-muted)">{shortRupees(tick)}</text>
            </g>
          ))}
          {days.map((d, i) => ((last - i) % every === 0 && (i === last || i > 0 || every === 1)) && (
            <text key={d.date} x={i === last ? 694 : x(i)} y="222" fontSize="12" textAnchor="middle"
              fontWeight={i === last ? 600 : 400} fill={i === last ? 'var(--color-ink)' : 'var(--color-muted)'}>{i === last ? 'Today' : dayMonth(d.date)}</text>
          ))}
          {lines.map(({ key, line }) => (
            <g key={key} stroke={line} strokeWidth="2" fill="none" strokeLinejoin="round" strokeLinecap="round">
              <polyline points={days.slice(0, -1).map((d, i) => `${x(i)},${y(d[key])}`).join(' ')} />
              {last > 0 && <line x1={x(last - 1)} y1={y(days[last - 1][key])} x2={x(last)} y2={y(days[last][key])} strokeDasharray="4 4" />}
              <circle cx={x(last)} cy={y(days[last][key])} r="4" fill="#fff" />
            </g>
          ))}
          {day && chosen !== null && (
            <g>
              <line x1={x(chosen)} x2={x(chosen)} y1={TOP} y2={BOTTOM} stroke="var(--color-ink)" strokeOpacity=".35" />
              {lines.map(({ key, line }) => <circle key={key} cx={x(chosen)} cy={y(day[key])} r="5" fill={line} stroke="#fff" strokeWidth="2" />)}
              <rect x={boxX} y="76" width="176" height="76" rx="10" fill="var(--color-ink)" />
              <text x={boxX + 14} y="98" fontSize="12" fontWeight="700" fill="#fff">{dayName(day.date)}{chosen === last ? ', so far' : ''}</text>
              {lines.map(({ key, name, dot }, i) => (
                <g key={key} fontSize="12">
                  <circle cx={boxX + 18} cy={115 + i * 20} r="4" fill={dot} />
                  <text x={boxX + 28} y={119 + i * 20} fill="var(--color-on-dark)">{name}</text>
                  <text x={boxX + 164} y={119 + i * 20} fontWeight="600" fill="#fff" textAnchor="end">{rupees(day[key])}</text>
                </g>
              ))}
            </g>
          )}
        </svg>
      </div>
    </section>
  );
}

export function OrdersChart({ days }: { days: TrendDay[] }) {
  const [left, right] = [36, 392];
  const last = days.length - 1;
  const slot = (right - left) / days.length;
  const width = Math.min(slot * 0.55, 28);
  const x = (i: number) => left + slot * i + (slot - width) / 2;
  const { ticks, y } = scaleFor(Math.max(...days.map((day) => day.orders)), 1);
  const best = days.slice(0, -1).reduce((top, day, i) => (day.orders > (days[top]?.orders ?? -1) ? i : top), 0);
  const labels = new Set([0, Math.floor(last / 2)].filter((i) => i < last));
  return (
    <section className={`${card} flex-[1_1_320px] max-sm:basis-full`}>
      <h3 className="text-lg font-semibold tracking-[-0.01em]">Orders</h3>
      <p className="mt-1.5 mb-4 text-sm text-muted">Orders per day, cancelled ones left out</p>
      <svg viewBox="0 0 400 236" role="img" className="block h-auto w-full"
        aria-label={`Bar graph of orders per day. ${days.map((d) => `${dayMonth(d.date)}: ${d.orders}`).join('. ')}.`}>
        {ticks.map((tick, i) => (
          <g key={i}>
            {tick > 0 && <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke="var(--color-line)" />}
            <text x="28" y={y(tick) + 4} fontSize="13" textAnchor="end" fill="var(--color-muted)">{tick}</text>
          </g>
        ))}
        {days.map((d, i) => (
          <g key={d.date}>
            <title>{`${dayName(d.date)}: ${count(d.orders)} orders${i === last ? ' so far' : ''}`}</title>
            <rect x={x(i)} width={width} y={y(d.orders)} height={BOTTOM - y(d.orders)} rx="3"
              {...(i === last ? { fill: '#fff', stroke: 'var(--color-chart-revenue)', strokeWidth: 2, strokeDasharray: '4 3' } : { fill: 'var(--color-chart-revenue)' })} />
            {(i === last || i === best) && <text x={x(i) + width / 2} y={y(d.orders) - 8} fontSize="13" fontWeight="600" textAnchor="middle" fill="var(--color-ink)">{d.orders}</text>}
            {(i === last || labels.has(i)) && (
              <text x={i === last ? 374 : Math.max(x(i) + width / 2, left + 12)} y="222" fontSize="13" textAnchor="middle" fontWeight={i === last ? 600 : 400}
                fill={i === last ? 'var(--color-ink)' : 'var(--color-muted)'}>{i === last ? 'Today' : dayMonth(d.date)}</text>
            )}
          </g>
        ))}
        <rect x={left} y={BOTTOM} width={right - left} height="6" fill="#fff" />
        <line x1={left} x2={right} y1={BOTTOM} y2={BOTTOM} stroke="var(--color-line-2)" />
      </svg>
    </section>
  );
}
