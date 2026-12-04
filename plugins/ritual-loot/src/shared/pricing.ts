import type { ResultItem, RitualSettings, Tier } from './types';

/** The highlight tier of a price in divine orbs, given exalted orbs per divine and the exalted threshold. */
export function tierOf(value: number | null, exaltedPerDivine: number, threshold: number): Tier | null {
  if (value === null || !(value > 0)) return null;
  const rate = exaltedPerDivine > 0 ? exaltedPerDivine : FALLBACK_RATE;
  if (value * rate < threshold) return null;
  return value >= 1 ? 'divine' : 'valuable';
}

/** Exalted orbs per divine orb when the league rate is missing. */
const FALLBACK_RATE = 50;

/** Puts tiers on items under the current settings; only sure matches light up. */
export function withTiers(
  items: readonly ResultItem[],
  exaltedPerDivine: number,
  s: RitualSettings,
): ResultItem[] {
  return items.map((it) => ({
    ...it,
    tier: it.confident ? tierOf(it.value, exaltedPerDivine, s.threshold) : null,
  }));
}

/** Highest price first, unpriced last, then the surest match. */
export function sortItems(items: readonly ResultItem[]): ResultItem[] {
  return [...items].sort(
    (a, b) =>
      (b.value ?? -1) - (a.value ?? -1) || b.confidence - a.confidence || a.name.localeCompare(b.name),
  );
}

/** The items to list: uncertain matches only when the user wants them. */
export const listed = (items: readonly ResultItem[], s: RitualSettings): ResultItem[] =>
  s.showUncertain ? [...items] : items.filter((i) => i.confident);

/** The items to light up over the game. */
export const lit = (items: readonly ResultItem[], s: RitualSettings): ResultItem[] =>
  s.highlights ? items.filter((i) => i.tier !== null) : [];

/** Sum of the sure, priced items in divine orbs. */
export const totalValue = (items: readonly ResultItem[]): number =>
  items.reduce((s, i) => s + (i.confident && i.value ? i.value : 0), 0);
