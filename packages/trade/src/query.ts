import type { ResolvedItem } from '@divbelt/data';
import type { Item } from '@divbelt/item-parser';
import { isValuableMod } from './valuable';

export interface StatFilter {
  /** Trade stat id, such as "explicit.stat_3299347043". */
  id: string;
  text: string;
  enabled: boolean;
  min: number | null;
  max: number | null;
  /** The rolled value on the item, for showing next to the min. */
  value: number | null;
}

export interface SearchOptions {
  /** Share of each rolled value the minimum starts at, 0..1. */
  minRatio: number;
  includeImplicits: boolean;
  onlineOnly: boolean;
  /** Matches item level within this many levels; null leaves item level open. */
  itemLevelSlack: number | null;
}

export const DEFAULT_SEARCH: SearchOptions = {
  minRatio: 0.9,
  includeImplicits: true,
  onlineOnly: true,
  itemLevelSlack: null,
};

export interface SearchSpec {
  name: string | null;
  type: string | null;
  rarity: 'unique' | 'nonunique' | null;
  corrupted: boolean | null;
  itemLevelMin: number | null;
  stats: StatFilter[];
  onlineOnly: boolean;
}

/** The value a filter searches on: the mean of a range line such as "Adds 3 to 5". */
const filterValue = (values: number[]): number | null =>
  values.length === 0 ? null : values.length === 2 ? (values[0]! + values[1]!) / 2 : values[0]!;

/** Builds editable search filters from a parsed and resolved item. */
export function buildSearchSpec(r: ResolvedItem, opts: SearchOptions = DEFAULT_SEARCH): SearchSpec {
  const item = r.item;
  const unique = item.rarity === 'unique';
  const stats: StatFilter[] = [];
  const seen = new Set<string>();
  for (const { mod, match } of r.mods) {
    if (!match || seen.has(match.tradeId)) continue;
    seen.add(match.tradeId);
    const isImplicit = mod.kind === 'implicit';
    const v = filterValue(match.values);
    const enabled =
      !unique && (isImplicit ? opts.includeImplicits : isValuableMod(item.kind, mod.kind, mod.text));
    stats.push({
      id: match.tradeId,
      text: mod.text,
      enabled,
      min: v === null ? null : roundMin(v * (v < 0 ? 1 / opts.minRatio : opts.minRatio)),
      max: null,
      value: v,
    });
  }
  return {
    name: unique ? item.name : null,
    type: r.base?.name ?? (item.rarity === 'magic' ? null : item.baseType),
    rarity: unique ? 'unique' : item.rarity === 'rare' || item.rarity === 'magic' ? 'nonunique' : null,
    corrupted: item.corrupted ? true : unique ? false : null,
    itemLevelMin:
      opts.itemLevelSlack !== null && item.itemLevel
        ? Math.max(1, item.itemLevel - opts.itemLevelSlack)
        : null,
    stats,
    onlineOnly: opts.onlineOnly,
  };
}

const roundMin = (n: number): number => (Math.abs(n) >= 10 ? Math.floor(n) : Math.floor(n * 10) / 10);

/** The JSON body for the trade2 search endpoint. */
export function toTradeQuery(s: SearchSpec): Record<string, unknown> {
  const query: Record<string, unknown> = { status: { option: s.onlineOnly ? 'online' : 'any' } };
  if (s.name) query.name = s.name;
  if (s.type) query.type = s.type;
  const filters = s.stats
    .filter((f) => f.enabled)
    .map((f) => {
      const value: Record<string, number> = {};
      if (f.min !== null) value.min = f.min;
      if (f.max !== null) value.max = f.max;
      return { id: f.id, value, disabled: false };
    });
  query.stats = [{ type: 'and', filters }];
  const typeFilters: Record<string, unknown> = {};
  if (s.rarity) typeFilters.rarity = { option: s.rarity };
  if (s.itemLevelMin !== null) typeFilters.ilvl = { min: s.itemLevelMin };
  const qf: Record<string, unknown> = {};
  if (Object.keys(typeFilters).length) qf.type_filters = { filters: typeFilters };
  if (s.corrupted !== null) qf.misc_filters = { filters: { corrupted: { option: String(s.corrupted) } } };
  if (Object.keys(qf).length) query.filters = qf;
  return { query, sort: { price: 'asc' } };
}

/** Exchange-priced items: stackables and currency-like kinds, priced by poe.ninja, not listings. */
export function isExchangeItem(item: Pick<Item, 'rarity' | 'kind'>): boolean {
  return item.rarity === 'currency' || ['currency', 'socketable', 'fragment'].includes(item.kind);
}
