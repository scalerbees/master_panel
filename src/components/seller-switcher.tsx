'use client';
import { useEffect, useRef, useState } from 'react';
import { DownIcon, SearchIcon } from './icons.tsx';

interface Choice { code: string; display_name: string }

/** Finds sellers by name, or by ID with or without the dashes. */
export function matches(seller: Choice, typed: string): boolean {
  const text = typed.trim().toLowerCase();
  const plain = text.replace(/[^a-z0-9]/g, '');
  return seller.display_name.toLowerCase().includes(text)
    || (plain !== '' && seller.code.toLowerCase().replaceAll('-', '').includes(plain));
}

export function SellerSwitcher({ current, sellers, open }: { current: Choice; sellers: Choice[]; open: (form: FormData) => Promise<void> }) {
  const [shown, setShown] = useState(false);
  const [typed, setTyped] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!shown) return;
    const outside = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setShown(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [shown]);
  const found = sellers.filter((seller) => matches(seller, typed));
  return (
    <div ref={box} onKeyDown={(event) => { if (event.key === 'Escape') { setShown(false); button.current?.focus(); } }}>
      <button ref={button} type="button" aria-expanded={shown} aria-label={`Change seller. Now ${current.display_name}`} onClick={() => setShown(!shown)}
        className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-pill border border-ink/30 bg-white pr-3.5 pl-[18px] text-sm font-semibold">
        {current.display_name}<span className="font-medium text-muted">{current.code}</span><DownIcon />
      </button>
      {shown && (
        <div className="absolute top-[52px] left-0 z-20 flex w-80 max-w-[86vw] flex-col gap-0.5 rounded-tile border border-line bg-white p-2.5 shadow-[0_24px_48px_-16px_rgba(14,42,32,.4)] sm:right-0 sm:left-auto">
          <label className="mb-1.5 flex min-h-11 items-center gap-2.5 rounded-[10px] border border-line-2 px-3 text-muted focus-within:outline-2 focus-within:outline-ink">
            <SearchIcon className="size-[18px]" /><span className="sr-only">Find a seller</span>
            <input autoFocus value={typed} onChange={(event) => setTyped(event.target.value)} placeholder="Seller name or ID" className="min-w-0 flex-1 bg-transparent text-[15px] font-medium text-ink outline-none" />
          </label>
          <form action={open} className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
            {found.map((seller) => (
              <button key={seller.code} name="code" value={seller.code} type="submit" aria-current={seller.code === current.code ? 'true' : undefined}
                className={`flex min-h-11 shrink-0 cursor-pointer items-center justify-between gap-3 rounded-[10px] px-3 text-left text-[15px] hover:bg-paper ${seller.code === current.code ? 'bg-gold-soft font-semibold' : 'font-medium'}`}>
                {seller.display_name}<span className="text-[13px] font-medium whitespace-nowrap text-muted">{seller.code}</span>
              </button>
            ))}
            {found.length === 0 && <p className="px-3 py-2.5 text-sm text-muted">No seller matches.</p>}
          </form>
        </div>
      )}
    </div>
  );
}
