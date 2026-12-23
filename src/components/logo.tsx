/** The logo mark of SPEC.md section 4.2, followed by the name. For dark backgrounds. */
export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5 text-lg font-bold text-white">
      <svg viewBox="0 0 48 48" aria-hidden="true" className="size-7">
        <rect x="4" y="34" width="11" height="11" rx="2" fill="#fff" fillOpacity=".6" />
        <rect x="18.5" y="34" width="11" height="6" rx="2" fill="#fff" fillOpacity=".6" />
        <rect x="33" y="3" width="11" height="25" rx="2" fill="#E9BC55" />
        <rect x="1" y="26" width="46" height="5" rx="2" fill="#fff" />
      </svg>
      Scalerbees
    </span>
  );
}
