/** What a person typed, in the form it is stored in: an e-mail address, or a seller ID in any case, with or without dashes (B19). */
export function toLoginName(typed: string): string {
  const text = typed.trim();
  if (text.includes('@')) return text.toLowerCase();
  const characters = text.toUpperCase().replace(/[^0-9A-Z]/g, '');
  return /^SB[0-9A-Z]{8}$/.test(characters)
    ? `SB-${characters.slice(2, 6)}-${characters.slice(6)}` : text;
}
