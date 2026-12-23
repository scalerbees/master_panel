'use client';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { DownIcon } from '../../components/icons.tsx';

export function PeriodSelect({ view, value, options }: { view: string; value: string; options: { value: string; text: string }[] }) {
  const router = useRouter();
  const [waiting, start] = useTransition();
  return (
    <label className={`relative flex min-h-[52px] items-center rounded-pill border border-white/13 bg-ink-2 text-sm font-semibold text-white focus-within:outline-2 focus-within:outline-gold ${waiting ? 'opacity-60' : ''}`}>
      <span className="sr-only">Period</span>
      <select value={value} onChange={(event) => { const period = event.target.value; start(() => router.push(`/team?view=${view}&period=${period}`, { scroll: false })); }}
        className="min-h-[52px] cursor-pointer appearance-none rounded-pill bg-transparent pr-11 pl-5 outline-none">
        {options.map((option) => <option key={option.value} value={option.value} className="bg-white text-ink">{option.text}</option>)}
      </select>
      <DownIcon className="pointer-events-none absolute right-4 size-4" />
    </label>
  );
}
