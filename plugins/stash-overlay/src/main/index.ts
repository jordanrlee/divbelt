import type { Rect } from '@divbelt/core';
import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { clampArea, defaultArea, isRect, MIN_SLOT, sizeKey, sortSlots, toFrac } from '../shared/geometry';
import {
  addHighlight,
  dropExpired,
  MAX_SLOTS,
  parseRequest,
  testPattern,
  toHighlight,
} from '../shared/highlight';
import { manifest } from '../shared/manifest';
import {
  DEFAULT_SETTINGS,
  isSpecialTab,
  isTabType,
  PANEL,
  type FracRect,
  type Highlight,
  type HighlightResult,
  type Mode,
  type OverlayView,
  type Size,
  type StashSettings,
  type TabType,
} from '../shared/types';

const FALLBACK_SIZE: Size = { width: 1920, height: 1080 };
const TEST_SOURCE = 'test';
const TEST_TTL_MS = 10_000;

const readSettings = (ctx: MainContext): StashSettings => {
  const v = ctx.settings.get();
  const pick = <K extends keyof StashSettings>(k: K, type: 'boolean' | 'number'): StashSettings[K] =>
    (typeof v[k] === type ? v[k] : DEFAULT_SETTINGS[k]) as StashSettings[K];
  return {
    showLines: pick('showLines', 'boolean'),
    lineStrength: pick('lineStrength', 'number'),
    highlightSeconds: pick('highlightSeconds', 'number'),
    openOnHighlight: pick('openOnHighlight', 'boolean'),
  };
};

function cleanSlots(input: unknown): FracRect[] {
  if (!Array.isArray(input)) return [];
  const unit = { x: 0, y: 0, width: 1, height: 1 };
  return sortSlots(
    input
      .filter(isRect)
      .map((r) => toFrac(r, unit))
      .filter((r) => r.width > 0 && r.height > 0)
      .slice(0, MAX_SLOTS),
  );
}

/** Wires calibration, slot maps, highlights, game window size and the hotkey to a plugin context. */
export function wire(ctx: MainContext, now: () => number = Date.now): { dispose(): void } {
  let size: Size = ctx.store.get<Size>('size', FALLBACK_SIZE);
  let mode: Mode = 'view';
  let rev = 0;
  let highlights: Highlight[] = [];
  let expiry: ReturnType<typeof setTimeout> | null = null;

  const tab = (): TabType => {
    const t = ctx.store.get<unknown>('tab', 'normal');
    return isTabType(t) ? t : 'normal';
  };
  const savedArea = (): Rect | null => {
    const r = ctx.store.get<unknown>(`area:${sizeKey(size)}`, null);
    return isRect(r) ? clampArea(r, size) : null;
  };
  const slots = (t: TabType): FracRect[] =>
    isSpecialTab(t) ? cleanSlots(ctx.store.get(`slots:${t}`, [])) : [];

  const view = (): OverlayView => {
    const t = tab();
    const saved = savedArea();
    highlights = dropExpired(highlights, now());
    return {
      rev,
      size,
      area: saved ?? defaultArea(size),
      calibrated: saved !== null,
      tab: t,
      slots: slots(t),
      mode,
      highlights: highlights.filter((h) => h.tab === t),
    };
  };
  const changed = () => {
    rev++;
    ctx.emit('changed');
  };

  const schedule = () => {
    if (expiry) clearTimeout(expiry);
    expiry = null;
    const t = now();
    highlights = dropExpired(highlights, t);
    const next = Math.min(...highlights.map((h) => h.expiresAt ?? Infinity));
    if (Number.isFinite(next))
      expiry = setTimeout(() => {
        schedule();
        changed();
      }, next - t);
  };

  const setTab = (t: unknown) => {
    if (!isTabType(t) || t === tab()) return;
    ctx.store.set('tab', t);
    if (mode === 'slots' && !isSpecialTab(t)) mode = 'view';
    changed();
  };

  const highlight = (input: unknown, open: boolean): HighlightResult => {
    const parsed = parseRequest(input);
    if (!parsed.ok) {
      ctx.log.warn(`highlight refused: ${parsed.error}`);
      return parsed;
    }
    const r = parsed.request;
    highlights = addHighlight(highlights, toHighlight(r, now(), readSettings(ctx).highlightSeconds * 1000));
    setTab(r.tab);
    schedule();
    if (open && !ctx.overlay.isOpen(PANEL)) ctx.overlay.open(PANEL);
    changed();
    return { ok: true };
  };

  const clear = (source?: unknown) => {
    const before = highlights.length;
    highlights = typeof source === 'string' ? highlights.filter((h) => h.source !== source) : [];
    if (highlights.length === before) return;
    schedule();
    changed();
  };

  const setMode = (m: unknown) => {
    const next: Mode = m === 'calibrate' || (m === 'slots' && isSpecialTab(tab())) ? m : 'view';
    if (next === mode) return;
    mode = next;
    if (mode !== 'view' && !ctx.overlay.isOpen(PANEL)) ctx.overlay.open(PANEL);
    changed();
  };

  ctx.handle('view', view);
  ctx.handle('set-tab', (t: string) => setTab(t));
  ctx.handle('set-area', (r: Rect): OverlayView => {
    if (isRect(r)) {
      ctx.store.set(`area:${sizeKey(size)}`, clampArea(r, size));
      changed();
    }
    return view();
  });
  ctx.handle('reset-area', () => {
    ctx.store.delete(`area:${sizeKey(size)}`);
    changed();
  });
  ctx.handle('set-slots', (list: FracRect[]): OverlayView => {
    const t = tab();
    if (isSpecialTab(t)) {
      const { area } = view();
      const big = (s: FracRect) => s.width * area.width >= MIN_SLOT && s.height * area.height >= MIN_SLOT;
      ctx.store.set(`slots:${t}`, cleanSlots(list).filter(big));
      changed();
    }
    return view();
  });
  ctx.handle('clear-slots', () => {
    const t = tab();
    if (!isSpecialTab(t)) return;
    ctx.store.delete(`slots:${t}`);
    changed();
  });
  ctx.handle('set-mode', (m: Mode) => setMode(m));
  ctx.handle('highlight', (req: unknown) => highlight(req, readSettings(ctx).openOnHighlight));
  ctx.handle('clear-highlights', (source?: string) => clear(source));
  ctx.handle('test-highlight', (): HighlightResult => {
    const t = tab();
    const targets = testPattern(t, slots(t));
    if (targets.length === 0) return { ok: false, error: 'This tab has no slots yet.' };
    return highlight({ tab: t, targets, source: TEST_SOURCE, ttlMs: TEST_TTL_MS }, true);
  });
  ctx.handle('toggle-panel', () => ctx.overlay.toggle(PANEL));

  ctx.hotkeys.on('toggle', () => {
    if (ctx.overlay.isOpen(PANEL)) {
      ctx.overlay.close(PANEL);
      setMode('view');
    } else ctx.overlay.open(PANEL);
  });

  ctx.bus.on('game:window', (g) => {
    const b = g.bounds;
    if (!g.found || !b || b.width <= 0 || b.height <= 0) return;
    if (b.width === size.width && b.height === size.height) return;
    size = { width: b.width, height: b.height };
    ctx.store.set('size', size);
    changed();
  });

  ctx.bus.on('stash:highlight', (req) => void highlight(req, readSettings(ctx).openOnHighlight));
  ctx.bus.on('stash:clear-highlight', (p) => clear(p?.source));

  return {
    dispose: () => {
      if (expiry) clearTimeout(expiry);
      expiry = null;
    },
  };
}

let wired: { dispose(): void } | null = null;

export default definePlugin({
  manifest,
  activate: (ctx) => {
    wired = wire(ctx);
  },
  deactivate: () => {
    wired?.dispose();
    wired = null;
  },
});
