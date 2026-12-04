import {
  GRID_CELLS,
  isGridTab,
  isTabType,
  TONES,
  type CellTarget,
  type FracRect,
  type Highlight,
  type HighlightRequest,
  type SlotTarget,
  type TabType,
  type Target,
  type Tone,
} from './types';

/** Most targets one request may carry: every cell of a quad tab. */
export const MAX_TARGETS = 576;
/** Longest a highlight may stay before it must be cleared by hand. */
export const MAX_TTL_MS = 10 * 60_000;
export const MAX_SLOTS = 200;

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

export const isSlotTarget = (t: Target): t is SlotTarget => 'slot' in t;

function cellTarget(o: Record<string, unknown>, n: number): CellTarget | null {
  const { x, y } = o;
  const w = o.w ?? 1;
  const h = o.h ?? 1;
  if (!isInt(x) || !isInt(y) || !isInt(w) || !isInt(h)) return null;
  if (x < 0 || y < 0 || w < 1 || h < 1 || x + w > n || y + h > n) return null;
  return w === 1 && h === 1 ? { x, y } : { x, y, w, h };
}

/** Checks a request from any caller; drops targets that do not fit the tab, and fails when none are left. */
export function parseRequest(
  input: unknown,
): { ok: true; request: HighlightRequest } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') return { ok: false, error: 'not an object' };
  const o = input as Record<string, unknown>;
  if (!isTabType(o.tab)) return { ok: false, error: 'unknown tab type' };
  const tab: TabType = o.tab;
  if (!Array.isArray(o.targets)) return { ok: false, error: 'targets must be a list' };
  const targets: Target[] = [];
  for (const raw of o.targets.slice(0, MAX_TARGETS)) {
    if (!raw || typeof raw !== 'object') continue;
    const t = raw as Record<string, unknown>;
    if (isGridTab(tab)) {
      const c = cellTarget(t, GRID_CELLS[tab]);
      if (c) targets.push(c);
    } else if (isInt(t.slot) && t.slot >= 0 && t.slot < MAX_SLOTS) targets.push({ slot: t.slot });
  }
  if (targets.length === 0) return { ok: false, error: 'no target fits the tab' };
  const request: HighlightRequest = { tab, targets };
  if (typeof o.tone === 'string' && (TONES as readonly string[]).includes(o.tone))
    request.tone = o.tone as Tone;
  if (typeof o.source === 'string' && o.source.trim()) request.source = o.source.trim().slice(0, 64);
  if (typeof o.ttlMs === 'number' && Number.isFinite(o.ttlMs) && o.ttlMs >= 0)
    request.ttlMs = Math.min(MAX_TTL_MS, Math.round(o.ttlMs));
  return { ok: true, request };
}

/** Turns a checked request into a stored highlight; ttl 0 never expires. */
export function toHighlight(r: HighlightRequest, now: number, defaultTtlMs: number): Highlight {
  const ttl = r.ttlMs ?? defaultTtlMs;
  return {
    source: r.source ?? 'default',
    tab: r.tab,
    targets: r.targets,
    tone: r.tone ?? 'accent',
    expiresAt: ttl > 0 ? now + ttl : null,
  };
}

/** Adds a highlight in place of any older one from the same source. */
export const addHighlight = (list: Highlight[], h: Highlight): Highlight[] => [
  ...list.filter((x) => x.source !== h.source),
  h,
];

export const dropExpired = (list: Highlight[], now: number): Highlight[] =>
  list.filter((h) => h.expiresAt === null || h.expiresAt > now);

/** The four corners and a block in the middle, or the first and last slot of a special tab. */
export function testPattern(tab: TabType, slots: FracRect[]): Target[] {
  if (isGridTab(tab)) {
    const n = GRID_CELLS[tab];
    const mid = n / 2 - 1;
    return [
      { x: 0, y: 0 },
      { x: n - 1, y: 0 },
      { x: 0, y: n - 1 },
      { x: n - 1, y: n - 1 },
      { x: mid, y: mid, w: 2, h: 2 },
    ];
  }
  if (slots.length === 0) return [];
  return slots.length === 1 ? [{ slot: 0 }] : [{ slot: 0 }, { slot: slots.length - 1 }];
}
