'use client';
import { useState } from 'react';
import { DownloadIcon, goldButton } from '../../../components/parts.tsx';

type Period = 'lifetime' | 'year' | 'custom';

function Choice<Value extends string>({ label, name, value, options, onChange }: {
  label: string; name: string; value: Value; options: [Value, string][]; onChange: (value: Value) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 leading-5 text-[13px] font-bold text-muted">{label}</legend>
      <div className="flex w-fit gap-1 rounded-pill border border-line bg-white p-1">
        {options.map(([option, text]) => (
          <label key={option} className="flex min-h-11 cursor-pointer items-center rounded-pill px-3.5 text-sm font-semibold whitespace-nowrap text-muted has-checked:bg-ink has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 sm:px-[18px]">
            <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} className="sr-only" />{text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const field = 'mt-2 min-h-[54px] w-full rounded-field border border-line-2 bg-white px-3.5 text-base font-medium text-ink';

export function ExportForm({ first, last, yearStart }: { first: string; last: string; yearStart: string }) {
  const [period, setPeriod] = useState<Period>('lifetime');
  const [rows, setRows] = useState<'weekly' | 'monthly'>('weekly');
  const [format, setFormat] = useState<'csv' | 'xlsx'>('csv');
  const [from, setFrom] = useState(first);
  const [to, setTo] = useState(last);
  const choose = (next: Period) => {
    setPeriod(next);
    if (next !== 'custom') { setFrom(next === 'year' && yearStart > first ? yearStart : first); setTo(last); }
  };
  return (
    <form action="/history/download" className="flex flex-col gap-[22px] rounded-card border border-line bg-white p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-x-7 gap-y-4">
        <div className="min-w-0 flex-[1_1_320px] max-sm:basis-full">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em]">Download your numbers</h2>
          <p className="mt-2 text-[15px] leading-normal text-muted">One row per week or month, with a column for every line of the P&amp;L.</p>
        </div>
        <button type="submit" className={goldButton}><DownloadIcon />Download {format === 'csv' ? 'CSV' : 'Excel'}</button>
      </div>
      <div className="flex flex-wrap items-end gap-x-7 gap-y-5 border-t border-line pt-[22px]">
        <Choice label="Period" name="period" value={period} onChange={choose} options={[['lifetime', 'Lifetime'], ['year', 'This year'], ['custom', 'Custom']]} />
        <label className="flex-[0_1_170px] text-[13px] leading-5 font-bold text-muted max-sm:flex-1">From
          <input type="date" name="from" required value={from} min={first} max={to || last} onChange={(event) => { setFrom(event.target.value); setPeriod('custom'); }} className={field} />
        </label>
        <label className="flex-[0_1_170px] text-[13px] leading-5 font-bold text-muted max-sm:flex-1">To
          <input type="date" name="to" required value={to} min={from || first} max={last} onChange={(event) => { setTo(event.target.value); setPeriod('custom'); }} className={field} />
        </label>
        <Choice label="Rows" name="rows" value={rows} onChange={setRows} options={[['weekly', 'Weekly'], ['monthly', 'Monthly']]} />
        <Choice label="File" name="format" value={format} onChange={setFormat} options={[['csv', 'CSV'], ['xlsx', 'Excel']]} />
      </div>
    </form>
  );
}
