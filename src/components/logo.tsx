/** The logo mark of SPEC.md section 4.2. */
export function LogoMark({ className, plain = false }: { className?: string; plain?: boolean }) {
  const faint = plain ? 1 : 0.6;
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <rect x="4" y="34" width="11" height="11" rx="2" fill="#fff" fillOpacity={faint} />
      <rect x="18.5" y="34" width="11" height="6" rx="2" fill="#fff" fillOpacity={faint} />
      <rect x="33" y="3" width="11" height="25" rx="2" fill="#E9BC55" />
      <rect x="1" y="26" width="46" height="5" rx="2" fill="#fff" />
    </svg>
  );
}

/** The mark followed by the name. For dark backgrounds. */
export function Logo({ large = false }: { large?: boolean }) {
  return (
    <span className={`inline-flex items-center font-bold text-white ${large ? 'gap-3 text-2xl tracking-[-0.6px]' : 'gap-2.5 text-[21px] tracking-[-0.5px]'}`}>
      <LogoMark className={large ? 'size-[34px]' : 'size-7'} />
      Scalerbees
    </span>
  );
}
