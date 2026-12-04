import type { Emotion, Owned, RecipeStatus } from './types';

/** The reforging bench turns this many of one regular emotion into one of the next. */
export const BENCH_RATIO = 3;

export interface Plan {
  status: RecipeStatus;
  /** Emotions short of the recipe, counted without bench upgrades. */
  missing: Array<{ key: string; count: number }>;
  /** Bench upgrades needed when the status is "upgrade". */
  upgrades: number;
}

/** Counts each emotion key in a list. */
export function tally(keys: readonly string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return m;
}

/** The regular emotions in bench order, lowest first. */
export const benchChain = (emotions: readonly Emotion[]): Emotion[] =>
  emotions.filter((e) => e.family === 'regular').sort((a, b) => a.rank - b.rank);

/**
 * Upgrades needed to cover a shortfall from lower regular emotions, or null when the stock is too small.
 * Works top down: a shortfall at one rank asks the rank below for three times as many.
 */
export function benchUpgrades(
  need: Map<string, number>,
  owned: Owned,
  chain: readonly Emotion[],
): number | null {
  let carry = 0;
  let upgrades = 0;
  for (let i = chain.length - 1; i >= 0; i--) {
    const key = chain[i]!.key;
    const want = (need.get(key) ?? 0) + carry * BENCH_RATIO;
    const short = Math.max(0, want - Math.max(0, owned[key] ?? 0));
    upgrades += short;
    carry = short;
  }
  return carry > 0 ? null : upgrades;
}

/** Whether the owned emotions cover a recipe, directly or with bench upgrades, and what is short. */
export function planRecipe(
  keys: readonly string[],
  owned: Owned,
  emotions: readonly Emotion[],
  useBench: boolean,
): Plan {
  const need = tally(keys);
  const missing = [...need.entries()]
    .map(([key, n]) => ({ key, count: Math.max(0, n - Math.max(0, owned[key] ?? 0)) }))
    .filter((m) => m.count > 0);
  if (!missing.length) return { status: 'ready', missing: [], upgrades: 0 };
  if (useBench) {
    const chain = benchChain(emotions);
    const inChain = new Set(chain.map((e) => e.key));
    if (missing.every((m) => inChain.has(m.key))) {
      // only regular emotions take part in the bench math; others must be owned outright
      const regular = new Map([...need].filter(([k]) => inChain.has(k)));
      const upgrades = benchUpgrades(regular, owned, chain);
      if (upgrades !== null) return { status: 'upgrade', missing: [], upgrades };
    }
  }
  return { status: 'missing', missing, upgrades: 0 };
}

/** Sum of unit prices for a list of emotion keys; null when any price is unknown or the list is empty. */
export function priceOf(
  items: ReadonlyArray<{ key: string; count: number }>,
  unitPrice: (key: string) => number | null,
): number | null {
  if (!items.length) return null;
  let total = 0;
  for (const { key, count } of items) {
    const p = unitPrice(key);
    if (p === null) return null;
    total += p * count;
  }
  return total;
}
