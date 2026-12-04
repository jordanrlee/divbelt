import { EXCHANGE_TYPES, type PriceEntry } from '@divbelt/economy';
import type { GroupInfo, ListQuery, ListResult, PriceRow } from './types';

export const UNIQUES = 'Uniques';

/** Listed uniques carry a base type or a listing count; exchange items carry neither. */
export const isListed = (e: PriceEntry): boolean => e.baseType !== null || e.listings !== null;

/** Stable key for an entry; exchange and listed ids live in separate spaces. */
export const keyOf = (e: PriceEntry): string => `${isListed(e) ? 'u' : 'x'}:${e.id}`;

/** The group an entry shows under: its poe.ninja overview, with every unique overview as one group. */
export const groupOf = (e: PriceEntry): string =>
  e.group.startsWith('Unique') ? UNIQUES : e.group.trim() || e.category.trim() || 'Other';

/** Readable group name: "UncutGems" and "uncut gems" both become "Uncut gems". */
export function groupLabel(key: string): string {
  const words = key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words ? words[0]!.toUpperCase() + words.slice(1) : key;
}

const ORDER: readonly string[] = EXCHANGE_TYPES.map((t) => t.toLowerCase());

const rank = (key: string): number => {
  if (key === UNIQUES) return ORDER.length + 1;
  const i = ORDER.indexOf(key.replace(/\s+/g, '').toLowerCase());
  return i < 0 ? ORDER.length : i;
};

/** Every group with its entry count, in the market's usual order with uniques last. */
export function listGroups(entries: readonly PriceEntry[]): GroupInfo[] {
  const counts = new Map<string, number>();
  for (const e of entries) counts.set(groupOf(e), (counts.get(groupOf(e)) ?? 0) + 1);
  return [...counts.entries()]
    .map(([key, count]) => ({ key, label: groupLabel(key), count }))
    .sort((a, b) => rank(a.key) - rank(b.key) || a.label.localeCompare(b.label));
}

export function toRow(e: PriceEntry): PriceRow {
  return {
    key: keyOf(e),
    name: e.name,
    baseType: e.baseType,
    group: groupOf(e),
    value: e.value,
    change: e.change,
    sparkline: e.sparkline,
    volume: e.volume,
    listings: e.listings,
    icon: e.icon,
  };
}

const norm = (s: string) => s.trim().toLowerCase();

/** True for a listed item with too few listings to trust its price. */
export const thinlyListed = (e: PriceEntry, minListings: number): boolean =>
  isListed(e) && minListings > 0 && e.listings !== null && e.listings < minListings;

/** Filters, sorts and limits entries; a search looks across every group. */
export function queryEntries(
  entries: readonly PriceEntry[],
  q: ListQuery,
  opts: { minListings: number; limit: number },
): ListResult {
  const search = norm(q.search);
  const words = search.split(/\s+/).filter(Boolean);
  const hits = entries.filter((e) => {
    if (thinlyListed(e, opts.minListings)) return false;
    if (!words.length) return groupOf(e) === q.group;
    const text = norm(`${e.name} ${e.baseType ?? ''}`);
    return words.every((w) => text.includes(w));
  });
  const activity = (e: PriceEntry) => e.volume ?? e.listings ?? -1;
  const cmp: Record<ListQuery['sort'], (a: PriceEntry, b: PriceEntry) => number> = {
    value: (a, b) => b.value - a.value,
    change: (a, b) => (b.change ?? -Infinity) - (a.change ?? -Infinity),
    volume: (a, b) => activity(b) - activity(a),
    name: (a, b) => a.name.localeCompare(b.name),
  };
  const sorted = [...hits].sort((a, b) => cmp[q.sort](a, b) || a.name.localeCompare(b.name));
  const limit = Math.max(1, Math.min(q.limit ?? opts.limit, opts.limit));
  return { rows: sorted.slice(0, limit).map(toRow), total: hits.length };
}
