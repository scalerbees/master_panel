// Form parts shared by Seller setup and the admin page.
import type { InputHTMLAttributes, ReactNode } from 'react';

export const box = 'w-full rounded-field border bg-white px-4 text-base font-medium placeholder:text-muted';
export const edge = (error?: string) => (error ? 'border-loss' : 'border-line-2');
export const smallButton = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-pill border border-line-2 bg-white px-[18px] text-sm font-semibold whitespace-nowrap hover:bg-paper disabled:cursor-default disabled:opacity-55';

const DOTS = { ok: 'bg-health-ok', look: 'bg-health-check', failed: 'bg-health-failed' };
const CHIPS = { ok: 'bg-settled-chip', look: 'bg-gold-chip text-gold-chip-text', failed: 'bg-[#fbe4e1] text-loss' };
export function StateChip({ tone, children }: { tone: 'ok' | 'look' | 'failed'; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-2 rounded-pill py-[5px] pr-3 pl-2.5 text-[13px] font-bold whitespace-nowrap ${CHIPS[tone]}`}>
      <span aria-hidden="true" className={`size-[9px] rounded-pill ${DOTS[tone]}`} />{children}
    </span>
  );
}

export function FieldNote({ id, error, children }: { id?: string; error?: string; children?: ReactNode }) {
  if (error) return <p id={id} className="mt-2 text-[13px] leading-[1.45] font-semibold text-loss">{error}</p>;
  return children ? <p id={id} className="mt-2 text-[13px] leading-[1.45] text-muted">{children}</p> : null;
}

export function Field({ label, name, optional = false, note, error, className = '', ...input }: {
  label: string; name: string; optional?: boolean; note?: ReactNode; error?: string;
} & InputHTMLAttributes<HTMLInputElement>) {
  const described = error || note ? `${name}-note` : undefined;
  return (
    <div className={className}>
      <label htmlFor={name} className="mb-2 flex items-baseline justify-between gap-2 text-sm font-bold">
        {label}{optional && <span className="text-[13px] font-medium text-muted">optional</span>}
      </label>
      <input id={name} name={name} type="text" aria-invalid={error ? true : undefined} aria-describedby={described} className={`${box} ${edge(error)} min-h-[52px]`} {...input} />
      <FieldNote id={described} error={error}>{note}</FieldNote>
    </div>
  );
}
