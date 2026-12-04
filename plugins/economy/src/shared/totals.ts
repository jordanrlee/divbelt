import { MAX_QTY, MAX_TOTALS, type TotalsLine, type TotalsRow, type TotalsView } from './types';

/** A quantity the totals accept: a whole number from 0 up to the cap. */
export function cleanQty(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(MAX_QTY, Math.floor(n));
}

/** Reads stored lines, dropping anything malformed or repeated. */
export function parseLines(v: unknown): TotalsLine[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: TotalsLine[] = [];
  for (const raw of v) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    if (typeof r.key !== 'string' || typeof r.name !== 'string' || seen.has(r.key)) continue;
    seen.add(r.key);
    out.push({ key: r.key, name: r.name, qty: cleanQty(r.qty) });
    if (out.length >= MAX_TOTALS) break;
  }
  return out;
}

/** Adds to a line's quantity, or appends a new line; the list never grows past the cap. */
export function addLine(lines: readonly TotalsLine[], key: string, name: string, qty: number): TotalsLine[] {
  const q = cleanQty(qty);
  if (lines.some((l) => l.key === key))
    return lines.map((l) => (l.key === key ? { ...l, qty: cleanQty(l.qty + q) } : l));
  if (lines.length >= MAX_TOTALS) return [...lines];
  return [...lines, { key, name, qty: q }];
}

export const setQty = (lines: readonly TotalsLine[], key: string, qty: number): TotalsLine[] =>
  lines.map((l) => (l.key === key ? { ...l, qty: cleanQty(qty) } : l));

export const removeLine = (lines: readonly TotalsLine[], key: string): TotalsLine[] =>
  lines.filter((l) => l.key !== key);

/** Prices every line; a line without a price now counts as unpriced and adds nothing. */
export function priceLines(
  lines: readonly TotalsLine[],
  lookup: (key: string) => { value: number; icon: string | null } | undefined,
): TotalsView {
  let total = 0;
  let unpriced = 0;
  const rows: TotalsRow[] = lines.map((l) => {
    const hit = lookup(l.key);
    if (!hit) {
      unpriced++;
      return { ...l, icon: null, each: null, total: null };
    }
    const t = hit.value * l.qty;
    total += t;
    return { ...l, icon: hit.icon, each: hit.value, total: t };
  });
  return { rows, total, unpriced };
}
