'use client';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { PencilIcon, PlusIcon, SearchIcon } from '../../components/icons.tsx';
import { matches } from '../../components/seller-switcher.tsx';
import type { Health } from '../../lib/health.ts';
import { openSellerAction } from './actions.ts';

export interface ShownRow {
  code: string; display_name: string; cells: { value: string; share?: string; loss?: boolean; strong?: boolean; moves?: boolean }[]; health: Health; predicted: boolean;
}

const DOT = { ok: 'bg-health-ok', look: 'bg-health-check', failed: 'bg-health-failed' };
const HEADS = ['Orders', 'RTO %', 'Total Sales', 'Marketing*', 'Scalerbees Fees', 'Net profit'];

/** The search box and the table. Every row is already here, so searching asks the server for nothing. */
export function SellersTable({ rows, admin, download, total }: { rows: ShownRow[]; admin: boolean; download: ReactNode; total: ReactNode }) {
  const [typed, setTyped] = useState('');
  const found = rows.filter((row) => matches(row, typed));
  const head = 'border-b border-line-2 px-3 pt-4 pb-3.5 align-bottom text-[13px] font-bold text-muted';
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 flex-[1_1_320px]">
          <h2 className="text-[26px] font-semibold tracking-[-0.025em]">Open a seller’s panel</h2>
          <p className="mt-1.5 text-[15px] text-muted">Pick a seller and their Home and P&L load exactly as they see them.{admin && ' The pencil opens their setup.'}</p>
        </div>
        <label className="flex min-h-[52px] max-w-[420px] min-w-0 flex-[1_1_260px] items-center gap-3 rounded-pill border border-line-2 bg-white px-[18px] text-muted focus-within:outline-2 focus-within:outline-ink">
          <SearchIcon className="size-[18px]" /><span className="sr-only">Find a seller</span>
          <input type="search" value={typed} onChange={(event) => setTyped(event.target.value)} placeholder="Seller name or ID" className="min-w-0 flex-1 bg-transparent text-base font-medium text-ink outline-none placeholder:text-muted" />
        </label>
        {download}
        {admin && <Link href="/team/sellers/new" className="inline-flex min-h-[52px] items-center gap-2.5 rounded-pill bg-gold px-6 text-[15px] font-[650] hover:brightness-105"><PlusIcon className="size-[18px]" />Add seller</Link>}
      </div>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Sellers table">
        <div className="min-w-[980px] overflow-hidden rounded-card border border-line bg-white">
          <table className="w-full border-separate border-spacing-0 text-[15px]">
            <caption className="sr-only">Every seller in the chosen period</caption>
            <thead>
              <tr>
                <th scope="col" className={`${head} w-[21%] !pl-6 text-left`}>Seller</th>
                {HEADS.map((name) => <th key={name} scope="col" className={`${head} text-right`}>{name}</th>)}
                <th scope="col" className={`${head} w-[15%] !pl-5 text-left`}>Data health</th>
                {admin && <th scope="col" className={`${head} w-[6%] !pr-6 !pl-1 text-right`}>Setup</th>}
              </tr>
            </thead>
            <tbody>
              {found.map((row) => (
                <tr key={row.code} className="[&>*]:border-b [&>*]:border-line">
                  <th scope="row" className="py-3 pr-3 pl-6 text-left">
                    <form action={openSellerAction}>
                      <button name="code" value={row.code} type="submit" className="group block w-full cursor-pointer py-1 text-left">
                        <span className="block text-base font-semibold group-hover:underline">{row.display_name}</span>
                        <span className="mt-0.5 block text-[13px] font-medium whitespace-nowrap text-muted">{row.code} · open panel →</span>
                      </button>
                    </form>
                  </th>
                  {row.cells.map((cell, at) => (
                    <td key={HEADS[at]} className={`p-3 text-right whitespace-nowrap ${cell.strong ? 'font-semibold' : ''} ${cell.loss ? 'text-loss' : ''}`}>
                      <div className={cell.moves && row.predicted ? 'underline decoration-chart-spend decoration-dotted decoration-2 underline-offset-[5px]' : ''}>{cell.value}</div>
                      {cell.share && <div className={`mt-0.5 text-[13px] font-normal ${cell.loss ? '' : 'text-muted'}`}>{cell.share}</div>}
                    </td>
                  ))}
                  <td className="py-3 pr-3 pl-5">
                    <div className={`flex items-start gap-[9px] text-sm leading-[1.4] ${row.health.level === 'ok' ? 'text-muted' : 'font-semibold'}`}>
                      <span aria-hidden="true" className={`mt-[5px] size-[9px] shrink-0 rounded-pill ${DOT[row.health.level]}`} />
                      <span>{row.health.note}{row.health.quiet.map((note) => <span key={note} className="block text-[13px] font-normal text-muted">{note}</span>)}</span>
                    </div>
                  </td>
                  {admin && (
                    <td className="py-1.5 pr-3 pl-1 text-right">
                      <Link href={`/team/sellers/${row.code}`} aria-label={`Edit setup for ${row.display_name}`} className="inline-flex size-11 items-center justify-center rounded-pill text-muted hover:bg-paper hover:text-ink"><PencilIcon /></Link>
                    </td>
                  )}
                </tr>
              ))}
              {found.length === 0 && <tr><td colSpan={admin ? 9 : 8} className="p-6 text-muted">{rows.length === 0 ? 'No sellers yet. Add the first one with the Add seller button.' : 'No seller matches.'}</td></tr>}
            </tbody>
            {total}
          </table>
        </div>
      </div>
    </>
  );
}
