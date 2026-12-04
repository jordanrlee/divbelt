import { WATCH_LIMIT, type Opportunity, type WatchEntry, type WatchRow } from './types';

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Reads the stored watchlist, dropping anything malformed or repeated. */
export function parseWatch(v: unknown): WatchEntry[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: WatchEntry[] = [];
  for (const raw of v) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    if (typeof r.key !== 'string' || !r.key || seen.has(r.key) || typeof r.name !== 'string') continue;
    if (!isNum(r.addedAt) || !isNum(r.addedValue)) continue;
    seen.add(r.key);
    out.push({
      key: r.key,
      name: r.name,
      icon: typeof r.icon === 'string' ? r.icon : null,
      addedAt: r.addedAt,
      addedNet: isNum(r.addedNet) ? r.addedNet : null,
      addedValue: r.addedValue,
    });
  }
  return out.slice(0, WATCH_LIMIT);
}

/** Adds a row at the top with its numbers of now; a row already watched stays as it is. */
export function addWatch(list: readonly WatchEntry[], row: Opportunity, now: number): WatchEntry[] {
  if (list.some((w) => w.key === row.key)) return [...list];
  const entry: WatchEntry = {
    key: row.key,
    name: row.name,
    icon: row.icon,
    addedAt: now,
    addedNet: row.flip ? row.flip.net : null,
    addedValue: row.value,
  };
  return [entry, ...list].slice(0, WATCH_LIMIT);
}

export const removeWatch = (list: readonly WatchEntry[], key: string): WatchEntry[] =>
  list.filter((w) => w.key !== key);

/** Fills in the spread of a watched row that was added before its markets were known. */
export function settleWatch(list: readonly WatchEntry[], row: Opportunity): WatchEntry[] {
  return list.map((w) =>
    w.key === row.key && w.addedNet === null && row.flip ? { ...w, addedNet: row.flip.net } : w,
  );
}

/** A watched entry beside its current row. */
export function watchRow(entry: WatchEntry, row: Opportunity | undefined): WatchRow {
  const net = row?.flip ? row.flip.net : null;
  return {
    ...entry,
    value: row ? row.value : null,
    net,
    flip: row?.flip ?? null,
    liquidity: row ? row.liquidity : null,
    netChange: net !== null && entry.addedNet !== null ? (net - entry.addedNet) * 100 : null,
    valueChange:
      row && entry.addedValue > 0 ? ((row.value - entry.addedValue) / entry.addedValue) * 100 : null,
  };
}
