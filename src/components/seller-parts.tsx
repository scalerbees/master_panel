const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join('');

export function Avatar({ name, picture, size = 'size-7 text-[13px]' }: { name: string; picture?: string | null; size?: string }) {
  // The picture is a small one kept in our own database, so there is nothing for next/image to do.
  // eslint-disable-next-line @next/next/no-img-element
  if (picture) return <img src={picture} alt="" className={`shrink-0 rounded-pill object-cover ${size}`} />;
  return <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-pill bg-gold font-bold text-ink ${size}`}>{initials(name)}</span>;
}
