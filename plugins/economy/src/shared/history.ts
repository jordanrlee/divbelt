import type { HistoryPoint, RangeKey } from './types';

export const DAY_MS = 86_400_000;

export const dayOf = (t: number): number => Math.floor(t / DAY_MS);

/** Daily prices from a cumulative percent-change series that ends at `value` on the fetch day; the start day is 0%. */
export function seriesFromSparkline(
  value: number,
  sparkline: ReadonlyArray<number | null>,
  fetchedAt: number,
): HistoryPoint[] {
  const last = [...sparkline].reverse().find((v): v is number => v !== null && Number.isFinite(v));
  if (last === undefined || !(value > 0)) return [];
  const base = value / (1 + last / 100);
  if (!Number.isFinite(base) || base <= 0) return [];
  const today = dayOf(fetchedAt);
  const n = sparkline.length;
  const points: HistoryPoint[] = [{ day: today - n, value: base }];
  sparkline.forEach((c, i) => {
    if (c === null || !Number.isFinite(c) || c <= -100) return;
    points.push({ day: today - (n - 1 - i), value: base * (1 + c / 100) });
  });
  return points;
}

/** Joins series by day; later series win on the same day. */
export function mergeHistory(...series: ReadonlyArray<readonly HistoryPoint[]>): HistoryPoint[] {
  const byDay = new Map<number, number>();
  for (const s of series)
    for (const p of s) if (Number.isFinite(p.value) && p.value > 0) byDay.set(p.day, p.value);
  return [...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([day, value]) => ({ day, value }));
}

/** Points within the range, counted back from the newest day. */
export function clipRange(points: readonly HistoryPoint[], range: RangeKey, today: number): HistoryPoint[] {
  if (range === 'all') return [...points];
  const from = today - Number(range);
  return points.filter((p) => p.day >= from);
}

export const RANGES: ReadonlyArray<{ value: RangeKey; label: string }> = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: 'all', label: 'All history' },
];

/** Change in percent from the first to the last point, or null with fewer than two. */
export function rangeChange(points: readonly HistoryPoint[]): number | null {
  if (points.length < 2) return null;
  const a = points[0]!.value;
  const b = points[points.length - 1]!.value;
  return a > 0 ? ((b - a) / a) * 100 : null;
}
