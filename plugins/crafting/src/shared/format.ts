/** A chance as a percent with three significant digits, such as "5.56%" or "33.3%". */
export function pct(p: number): string {
  if (!Number.isFinite(p) || p <= 0) return '0%';
  if (p >= 1 - 1e-12) return '100%';
  const v = p * 100;
  if (v < 0.01) return '<0.01%';
  return `${Number(v.toPrecision(3))}%`;
}

/** Expected uses until a chance hits, such as "18"; empty when it never hits. */
export function tries(p: number): string {
  if (!(p > 0)) return '';
  const n = 1 / p;
  return n >= 100 ? String(Math.round(n)) : String(Number(n.toPrecision(2)));
}

/** A tier tag such as "P1" or "S3"; the side alone when the tier is unknown. */
export const tierTag = (affix: 'prefix' | 'suffix', tier: number | null): string =>
  `${affix === 'prefix' ? 'P' : 'S'}${tier ?? ''}`;
