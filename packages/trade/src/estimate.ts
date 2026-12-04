import type { Listing } from './client';

export interface PricedListing extends Listing {
  /** The listing price in divine orbs, or null when its currency has no known rate. */
  divine: number | null;
}

export interface Estimate {
  /** Suggested price in divine orbs. */
  divine: number;
  low: number;
  high: number;
  /** How many listings the estimate rests on. */
  basis: number;
  confidence: 'high' | 'medium' | 'low';
}

/** Converts listing prices to divine orbs with a currency-id to divine-value lookup. */
export function priceListings(
  listings: Listing[],
  divineValueOf: (currencyId: string) => number | null,
): PricedListing[] {
  return listings.map((l) => {
    const rate = l.price ? divineValueOf(l.price.currency) : null;
    return { ...l, divine: l.price && rate !== null ? l.price.amount * rate : null };
  });
}

/** Estimates a fair price from the cheapest listings after dropping outliers outside 1.5 interquartile ranges. */
export function estimate(listings: PricedListing[]): Estimate | null {
  const all = listings
    .map((l) => l.divine)
    .filter((p): p is number => p !== null && p > 0)
    .sort((a, b) => a - b);
  if (all.length === 0) return null;
  let kept = withoutOutliers(all);
  if (kept.length === 0) kept = all;
  const value =
    kept.length <= 2 ? kept[0]! : median(kept.slice(0, Math.max(3, Math.ceil(kept.length * 0.35))));
  const mid = median(all);
  const stable = all.length >= 4 && mid > 0 && all[all.length - 1]! <= mid * 2.5 && all[0]! >= mid * 0.4;
  const confidence = kept.length >= 8 && stable ? 'high' : kept.length >= 4 ? 'medium' : 'low';
  return { divine: value, low: kept[0]!, high: kept[kept.length - 1]!, basis: kept.length, confidence };
}

function withoutOutliers(sorted: number[]): number[] {
  if (sorted.length <= 4) return sorted;
  const q1 = sorted[sorted.length >> 2]!;
  const q3 = sorted[Math.floor((sorted.length * 3) / 4)]!;
  const iqr = q3 - q1;
  if (iqr <= 0) return sorted;
  return sorted.filter((x) => x >= q1 - 1.5 * iqr && x <= q3 + 1.5 * iqr);
}

function median(sorted: number[]): number {
  const m = sorted.length >> 1;
  return sorted.length % 2 ? sorted[m]! : (sorted[m - 1]! + sorted[m]!) / 2;
}
