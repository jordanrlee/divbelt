import { MAX_COUNT, type ScanItem } from './types';

/** Splits pasted text into one text per item; each item starts at an "Item Class:" line. */
export function splitItemTexts(text: string): string[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let cur: string[] | null = null;
  for (const line of lines) {
    if (/^Item Class:/.test(line)) {
      if (cur) out.push(cur.join('\n').trim());
      cur = [line];
    } else cur?.push(line);
  }
  if (cur) out.push(cur.join('\n').trim());
  return out.filter(Boolean);
}

/** The merge key of a stackable item: same name, base, rarity and corruption. */
export const stackKey = (it: Pick<ScanItem, 'name' | 'baseType' | 'rarity' | 'corrupted'>): string =>
  [it.rarity, it.name ?? '', it.baseType, it.corrupted ? 'c' : ''].join('|');

/** A whole stack count in range. */
export const clampCount = (n: number): number =>
  Number.isFinite(n) ? Math.min(MAX_COUNT, Math.max(1, Math.round(n))) : 1;

/** Adds a row to the scan, merging into a row with the same key; returns the new list and the row. */
export function addRow(items: readonly ScanItem[], row: ScanItem): { items: ScanItem[]; row: ScanItem } {
  const i = items.findIndex((x) => x.key === row.key);
  if (i < 0) return { items: [...items, row], row };
  const old = items[i]!;
  const merged: ScanItem = {
    ...old,
    count: clampCount(old.count + row.count),
    unit: row.unit ?? old.unit,
    addedAt: row.addedAt,
  };
  return { items: items.map((x, j) => (j === i ? merged : x)), row: merged };
}

/** Value of a row in divine orbs; zero when unpriced. */
export const rowValue = (it: Pick<ScanItem, 'unit' | 'count'>): number => (it.unit ?? 0) * it.count;

export function totals(items: readonly ScanItem[]): { total: number; count: number; unpriced: number } {
  let total = 0;
  let count = 0;
  let unpriced = 0;
  for (const it of items) {
    total += rowValue(it);
    count += it.count;
    if (it.unit === null) unpriced++;
  }
  return { total, count, unpriced };
}

/** Rows newest first; ties keep the later row first. */
export const newestFirst = (items: readonly ScanItem[]): ScanItem[] =>
  items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => b.it.addedAt - a.it.addedAt || b.i - a.i)
    .map((x) => x.it);

/** The name a row shows: the unique or rare name when there is one, else the base. */
export const displayName = (it: Pick<ScanItem, 'name' | 'baseType'>): string => it.name ?? it.baseType;

/** Reads stored rows back, dropping anything malformed. */
export function parseItems(value: unknown): ScanItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v): ScanItem[] => {
    if (!v || typeof v !== 'object') return [];
    const o = v as Record<string, unknown>;
    if (typeof o.id !== 'string' || typeof o.key !== 'string' || typeof o.baseType !== 'string') return [];
    return [
      {
        id: o.id,
        key: o.key,
        name: typeof o.name === 'string' ? o.name : null,
        baseType: o.baseType,
        rarity: typeof o.rarity === 'string' ? (o.rarity as ScanItem['rarity']) : 'other',
        kind: typeof o.kind === 'string' ? (o.kind as ScanItem['kind']) : 'other',
        corrupted: o.corrupted === true,
        count: clampCount(typeof o.count === 'number' ? o.count : 1),
        unit: typeof o.unit === 'number' && Number.isFinite(o.unit) && o.unit > 0 ? o.unit : null,
        addedAt: typeof o.addedAt === 'number' ? o.addedAt : 0,
      },
    ];
  });
}
