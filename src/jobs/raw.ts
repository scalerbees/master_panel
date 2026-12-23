import { createHash } from 'node:crypto';

/** The same content gives the same hash, whatever order its fields came in. */
export function payloadHash(value: unknown): string {
  const sorted = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(sorted);
    if (item === null || typeof item !== 'object') return item;
    return Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, inner]) => [key, sorted(inner)]));
  };
  return createHash('sha256').update(JSON.stringify(sorted(value))).digest('hex');
}
