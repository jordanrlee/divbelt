import { bestFlip, flipScore, liquidityOf, liquidityScore } from './flip';
import type { MarketItem } from './ninja';
import type {
  Liquidity,
  ListQuery,
  ListResult,
  MinLiquidity,
  Opportunity,
  Pair,
  Rates,
  SortKey,
} from './types';

/** Every exchange category poe.ninja lists, in the order the app shows them. */
export const CATEGORIES = [
  'Currency',
  'Fragments',
  'Runes',
  'Essences',
  'Omens',
  'UncutGems',
  'Idols',
  'SoulCores',
  'Ritual',
  'Expedition',
  'Delirium',
  'Breach',
  'Abyss',
  'LineageSupportGems',
  'Talismans',
  'Waystones',
] as const;

const LABELS: Record<string, string> = { LineageSupportGems: 'Lineage gems', SoulCores: 'Soul cores' };

/** "UncutGems" reads as "Uncut gems". */
export function categoryLabel(key: string): string {
  if (LABELS[key]) return LABELS[key];
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').split(' ');
  return words.map((w, i) => (i ? w.toLowerCase() : w)).join(' ');
}

export const ALL = 'all';

/** One opportunity row from an overview item and, when known, its markets. */
export function toOpportunity(
  item: MarketItem,
  pairs: readonly Pair[] | undefined,
  rates: Rates,
  costPct: number,
  watched: boolean,
): Opportunity {
  const flip = pairs ? bestFlip(pairs, rates, costPct) : null;
  const liq = liquidityScore(flip ? flip.volume : item.volume);
  return {
    key: item.key,
    category: item.category,
    name: item.name,
    icon: item.icon,
    detailsId: item.detailsId,
    value: item.value,
    volume: item.volume,
    change: item.change,
    sparkline: item.sparkline,
    flip,
    checked: pairs !== undefined,
    liquidity: liquidityOf(liq),
    liquidityScore: liq,
    // unchecked rows may still hide a flip, so they rank above rows known to have none
    score: flip ? flipScore(flip, liq) : pairs ? -2 : -1,
    watched,
  };
}

const desc = (a: number | null | undefined, b: number | null | undefined): number => {
  const x = a ?? Number.NEGATIVE_INFINITY;
  const y = b ?? Number.NEGATIVE_INFINITY;
  return x === y ? 0 : y > x ? 1 : -1;
};

/** Flips that look real first, then unchecked rows, then marked flips, then rows with one market. */
const tier = (r: Opportunity): number => (r.flip ? (r.flip.suspect ? 2 : 0) : r.checked ? 3 : 1);

const LIQUIDITY_RANK: Record<Liquidity, number> = { thin: 0, low: 1, medium: 2, high: 3 };
const MIN_RANK: Record<MinLiquidity, number> = { any: 0, low: 1, medium: 2 };

const COMPARE: Record<SortKey, (a: Opportunity, b: Opportunity) => number> = {
  score: (a, b) => tier(a) - tier(b) || desc(a.score, b.score) || desc(a.volume, b.volume),
  spread: (a, b) => tier(a) - tier(b) || desc(a.flip?.net, b.flip?.net) || desc(a.volume, b.volume),
  volume: (a, b) => desc(a.volume, b.volume),
  trend: (a, b) => desc(a.change, b.change) || desc(a.volume, b.volume),
  name: (a, b) => a.name.localeCompare(b.name),
};

/** Filters and sorts the rows; a minimum spread keeps only checked rows above it. */
export function rankOpportunities(rows: readonly Opportunity[], q: ListQuery, limit: number): ListResult {
  const needle = q.search.trim().toLowerCase();
  const hits = rows.filter(
    (r) =>
      (needle ? r.name.toLowerCase().includes(needle) : q.category === ALL || r.category === q.category) &&
      r.volume >= q.minVolume &&
      LIQUIDITY_RANK[r.liquidity] >= MIN_RANK[q.minLiquidity] &&
      (q.minSpread === null || (r.flip !== null && r.flip.net * 100 > q.minSpread)),
  );
  const sorted = [...hits].sort((a, b) => COMPARE[q.sort](a, b) || a.name.localeCompare(b.name));
  const shown = sorted.slice(0, limit);
  return { rows: shown, total: hits.length, unchecked: shown.filter((r) => !r.checked).length };
}

/** Puts the rows back in a held order; rows not in it follow in their own order. */
export function holdOrder(result: ListResult, order: readonly string[] | null): ListResult {
  if (!order) return result;
  const at = new Map(order.map((k, i) => [k, i]));
  const pos = (k: string, i: number) => at.get(k) ?? order.length + i;
  const rows = result.rows
    .map((r, i) => [r, pos(r.key, i)] as const)
    .sort((a, b) => a[1] - b[1])
    .map(([r]) => r);
  return { ...result, rows };
}
