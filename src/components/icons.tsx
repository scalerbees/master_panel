import type { ReactNode } from 'react';

const icon = (path: ReactNode, width = 2) => function Icon({ className = 'size-4' }: { className?: string }) {
  return <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{path}</svg>;
};
export const PencilIcon = icon(<><path d="M4 20h4L19 9l-4-4L4 16v4z" /><path d="M13.5 6.5l4 4" /></>);
export const SearchIcon = icon(<><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>);
export const PlusIcon = icon(<><path d="M12 5v14" /><path d="M5 12h14" /></>);
export const DownIcon = icon(<path d="M6 9l6 6 6-6" />, 2.2);
export const TickIcon = icon(<path d="M5 12.5l4.5 4.5L19 7.5" />, 2.4);
export const CrossIcon = icon(<><path d="M6 6l12 12" /><path d="M18 6L6 18" /></>);
export const ArrowIcon = icon(<><path d="M5 12h14" /><path d="M13 6l6 6-6 6" /></>);
export const LockIcon = icon(<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>);
export const RefreshIcon = icon(<><path d="M20 11a8 8 0 1 0-2.3 6.3" /><path d="M20 5v6h-6" /></>);
export const CopyIcon = icon(<><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></>);
