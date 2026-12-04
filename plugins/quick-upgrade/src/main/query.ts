import type { BuildItem, BuildSnapshot, SlotId } from '@divbelt/build';
import { ModIndex, type GameData, type ResolvedItem } from '@divbelt/data';
import { parseModLine, type ItemKind, type ModKind } from '@divbelt/item-parser';
import { categoryGroup, itemCategory, slotAllows } from '../shared/category';
import type { QueryStat, StatWeight } from '../shared/types';

export const TRADE_SITE = 'https://www.pathofexile.com';

/** The trade site page that runs a search body in the browser, where the user is logged in. */
export const tradeUrl = (league: string, body: Record<string, unknown>): string =>
  `${TRADE_SITE}/trade2/search/poe2/${encodeURIComponent(league)}?q=${encodeURIComponent(JSON.stringify(body))}`;

/** The most stat filters one search sends; the trade site refuses searches that are too complex. */
export const MAX_FILTERS = 35;

/** Mod kinds the trade site counts under explicit stat ids. */
const COUNTED = new Set<ModKind>(['explicit', 'fractured', 'desecrated', 'crafted', 'unique']);

const hashOf = (id: string): string => id.slice(id.indexOf('.') + 1);

/** A trade stat text as the game shows it, with the plus of flat additions such as "+# to maximum Life". */
export const statLabel = (tradeText: string): string => tradeText.replace(/^(#%?) to /, '+$1 to ');

/** The value a weighted sum counts: the mean of a range such as "Adds 3 to 5", else the one value. */
export const modValue = (values: readonly number[]): number | null =>
  values.length === 0 ? null : values.length === 2 ? (values[0]! + values[1]!) / 2 : values[0]!;

const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

const rollableCache = new WeakMap<object, Map<string, Set<string> | null>>();

/** Explicit trade ids of every prefix and suffix that can roll on a base; null when that is unknown. */
export function rollableIds(
  data: Pick<GameData, 'mods' | 'stats'>,
  base: { id: string; tags: string[] } | null,
  kind: ItemKind,
): Set<string> | null {
  if (!base) return null;
  let cache = rollableCache.get(data);
  if (!cache) rollableCache.set(data, (cache = new Map()));
  const key = `${base.id}|${kind}`;
  if (cache.has(key)) return cache.get(key)!;
  const out = new Set<string>();
  for (const m of data.mods.all()) {
    if (m.domain !== 'item' || (m.generation !== 'prefix' && m.generation !== 'suffix')) continue;
    if (ModIndex.weightFor(m, base.tags) <= 0) continue;
    for (const line of m.text.split('\n')) {
      const text = line.replace(/\(([+-]?[\d.]+)-([+-]?[\d.]+)\)/g, '$1');
      const match = data.stats.match(parseModLine(text, 'explicit'), kind);
      if (match) out.add(match.tradeId);
    }
  }
  const result = out.size ? out : null;
  cache.set(key, result);
  return result;
}

/** The item's own values per stat hash, summed over every counted mod line. */
export function ownValues(r: ResolvedItem): Map<string, number> {
  const out = new Map<string, number>();
  for (const { mod, match } of r.mods) {
    if (!match || !COUNTED.has(mod.kind)) continue;
    const v = modValue(match.values);
    if (v === null) continue;
    const h = hashOf(match.tradeId);
    out.set(h, (out.get(h) ?? 0) + v);
  }
  return out;
}

export interface PlannedStats {
  stats: QueryStat[];
  dropped: number;
  currentSum: number;
}

/**
 * Picks the weighted stats for one item: those its category allows and its base can roll,
 * the item's own stats first, then by weight, within the filter limit.
 */
export function planStats(
  weights: readonly StatWeight[],
  r: ResolvedItem,
  category: string,
  rollable: Set<string> | null,
): PlannedStats {
  const own = ownValues(r);
  const candidates: QueryStat[] = [];
  for (const s of weights) {
    if (!(s.weight > 0) || !slotAllows(s.slots, category)) continue;
    const ids = rollable ? s.ids.filter((id) => rollable.has(id) || own.has(hashOf(id))) : [...s.ids];
    if (!ids.length) continue;
    const hashes = [...new Set(ids.map(hashOf))].filter((h) => own.has(h));
    const value = hashes.length
      ? round(
          hashes.reduce((a, h) => a + own.get(h)!, 0),
          2,
        )
      : null;
    candidates.push({ ids, label: s.label, weight: s.weight, value });
  }
  const score = (q: QueryStat) => (q.value === null ? -1 : q.weight * q.value);
  candidates.sort((a, b) => score(b) - score(a) || b.weight - a.weight);
  const stats: QueryStat[] = [];
  let used = 0;
  let dropped = 0;
  for (const q of candidates) {
    if (used + q.ids.length > MAX_FILTERS) {
      dropped++;
      continue;
    }
    used += q.ids.length;
    stats.push(q);
  }
  const currentSum = round(
    stats.reduce((a, q) => a + (q.value === null ? 0 : q.weight * q.value), 0),
    2,
  );
  return { stats, dropped, currentSum };
}

/** The search minimum: a share of the item's own sum, rounded up; 1 when the item scores nothing. */
export const minimumFor = (currentSum: number, percent: number): number =>
  currentSum > 0 ? Math.ceil(round((currentSum * percent) / 100, 4) * 10) / 10 : 1;

export interface TradeBodyInput {
  stats: readonly QueryStat[];
  minimum: number;
  category: string;
  maxLevel: number | null;
  status: string;
}

/** The trade2 search body: one weighted sum group, the category, rarity and level requirement. */
export function tradeBody(q: TradeBodyInput): Record<string, unknown> {
  const filters: Record<string, unknown> = {
    type_filters: { filters: { category: { option: q.category }, rarity: { option: 'nonunique' } } },
  };
  if (q.maxLevel !== null) filters.req_filters = { filters: { lvl: { max: q.maxLevel } } };
  return {
    query: {
      status: { option: q.status },
      stats: [
        {
          type: 'weight',
          value: { min: q.minimum },
          filters: q.stats.flatMap((s) =>
            s.ids.map((id) => ({ id, value: { weight: s.weight }, disabled: false })),
          ),
        },
      ],
      filters,
    },
    sort: { price: 'asc' },
  };
}

const SLOTS: Record<string, SlotId[]> = {
  'armour.helmet': ['helmet'],
  'armour.chest': ['bodyArmour'],
  'armour.gloves': ['gloves'],
  'armour.boots': ['boots'],
  'accessory.amulet': ['amulet'],
  'accessory.ring': ['ring1', 'ring2', 'ring3'],
  'accessory.belt': ['belt'],
};

/** Build slots that can hold an item of the category. */
export function slotsFor(category: string): SlotId[] {
  const fixed = SLOTS[category];
  if (fixed) return fixed;
  if (categoryGroup(category) === 'weapon') return ['weapon1', 'weapon2', 'weapon1Swap', 'weapon2Swap'];
  if (categoryGroup(category) === 'armour') return ['weapon2', 'weapon2Swap'];
  return [];
}

/** The item the build wears for this category: same base first, then same category. */
export function equippedFor(
  build: BuildSnapshot,
  category: string,
  baseType: string,
  data: Pick<GameData, 'bases'>,
): { slot: SlotId; item: BuildItem } | null {
  const worn = slotsFor(category)
    .map((slot) => ({ slot, item: build.equipment[slot] }))
    .filter((x): x is { slot: SlotId; item: BuildItem } => Boolean(x.item));
  const sameBase = worn.find((x) => x.item.base === baseType);
  if (sameBase) return sameBase;
  return (
    worn.find((x) => {
      const b = data.bases.get(x.item.base);
      return b ? itemCategory(b.itemClass) === category : false;
    }) ?? null
  );
}

/** Weights from a worn item: each positive explicit stat weighs 100 divided by its value, so each counts 100. */
export function wornWeights(worn: BuildItem, kind: ItemKind, data: Pick<GameData, 'stats'>): StatWeight[] {
  const byId = new Map<string, { label: string; value: number }>();
  for (const line of worn.explicits) {
    const match = data.stats.match(parseModLine(line, 'explicit'), kind);
    const v = match ? modValue(match.values) : null;
    if (!match || v === null || !(v > 0)) continue;
    const prev = byId.get(match.tradeId);
    byId.set(match.tradeId, { label: statLabel(match.candidate.tradeText), value: (prev?.value ?? 0) + v });
  }
  return [...byId].map(([id, s]) => ({ ids: [id], label: s.label, weight: round(100 / s.value, 3) }));
}
