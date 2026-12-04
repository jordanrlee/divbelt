import type { UpgradeQuery } from './types';

/** A number with at most `places` decimals and no trailing zeros, such as 0.25 or 12. */
export const num = (n: number, places = 3): string => String(Number(n.toFixed(places)));

/** The filters line of a search summary, such as "Boots, not unique, level requirement up to 87". */
export function filtersLine(q: UpgradeQuery, categoryLabel: string): string {
  return [
    categoryLabel,
    'not unique',
    q.maxLevel !== null ? `level requirement up to ${q.maxLevel}` : 'any level requirement',
  ].join(', ');
}

/** The minimum line, such as "Your item scores 40.5. Results need at least 42.6 (105%)." */
export function minimumLine(q: UpgradeQuery): string {
  return q.currentSum > 0
    ? `Your item scores ${num(q.currentSum, 1)}. Results need at least ${num(q.minimum, 1)} (${q.minPercent}%).`
    : `Your item scores 0 with these weights. Results need at least ${num(q.minimum, 1)}.`;
}
