// The small parts every screen shares (SPEC.md section 4.2).
import Link from 'next/link';
import type { ReactNode } from 'react';

/** The one word of a title in Instrument Serif italics. */
export function Accent({ children, onLight = false }: { children: ReactNode; onLight?: boolean }) {
  return <em className={`font-accent font-normal tracking-[-0.01em] ${onLight ? 'text-gold-text' : 'text-gold'}`}>{children}</em>;
}

export function ExclamationMark({ large = false }: { large?: boolean }) {
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-pill bg-ink font-bold text-gold ${large ? 'size-5 text-[13px]' : 'size-[18px] text-xs'}`}>!</span>
  );
}

export function StatusChip({ predicted, title }: { predicted: boolean; title?: string }) {
  return predicted ? (
    <span title={title} className="inline-flex items-center gap-1.5 rounded-pill bg-gold-chip py-1 pr-[11px] pl-[5px] text-[13px] font-bold whitespace-nowrap text-gold-chip-text">
      <ExclamationMark />Predicted
    </span>
  ) : (
    <span className="inline-flex rounded-pill bg-settled-chip px-[11px] py-1 text-[13px] font-bold whitespace-nowrap">Settled</span>
  );
}

/** A figure that will move until its period settles. */
export function Figure({ predicted, onDark = false, children }: { predicted: boolean; onDark?: boolean; children: ReactNode }) {
  if (!predicted) return children;
  return <span className={`underline decoration-dotted decoration-2 underline-offset-[5px] ${onDark ? 'decoration-gold' : 'decoration-chart-spend'}`}>{children}</span>;
}

export function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4v11" /><path d="M7 11l5 5 5-5" /><path d="M5 20h14" />
    </svg>
  );
}

export const goldButton = 'inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2.5 rounded-pill bg-gold px-6 text-[15px] font-[650] text-ink hover:brightness-105';

/** A switch made of links, so each view has its own address and works without scripts. */
export function LinkSwitch({ label, options, onDark = false }: {
  label: string; onDark?: boolean; options: { text: string; href: string; current: boolean }[];
}) {
  const chosen = onDark ? 'bg-white text-ink' : 'bg-ink text-white';
  const other = onDark ? 'text-on-dark hover:text-white' : 'text-muted hover:text-ink';
  return (
    <nav aria-label={label} className={`flex gap-1 rounded-pill border p-1 ${onDark ? 'border-white/13 bg-ink-2' : 'border-line bg-white'}`}>
      {options.map(({ text, href, current }) => (
        <Link key={href} href={href} scroll={false} aria-current={current ? 'true' : undefined}
          className={`flex min-h-11 items-center rounded-pill px-[18px] text-sm font-semibold whitespace-nowrap ${current ? chosen : other}`}>
          {text}
        </Link>
      ))}
    </nav>
  );
}

export function EmptyCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-card border border-line bg-white p-7">
      <h2 className="text-lg font-semibold tracking-[-0.01em]">{title}</h2>
      <p className="mt-2 max-w-[620px] text-[15px] leading-normal text-muted">{children}</p>
    </section>
  );
}
