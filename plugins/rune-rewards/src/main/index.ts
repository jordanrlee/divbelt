import type { Rect } from '@divbelt/core';
import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { manifest } from '../shared/manifest';
import type { PriceSource } from '../shared/pricing';
import { clampRegion, defaultRegion, isRect, sizeKey } from '../shared/region';
import {
  DEFAULT_SETTINGS,
  REGION_PANEL,
  REWARDS_PANEL,
  type DebugData,
  type LayoutSetting,
  type Mode,
  type OcrFixture,
  type RuneSettings,
  type RuneView,
  type ScanResult,
  type Size,
} from '../shared/types';
import { pngDataUrl } from './png';
import { scan, type ScanDeps } from './scan';

const FALLBACK_SIZE: Size = { width: 1920, height: 1080 };
const HOTKEY_ID = 'rune-rewards/scan';

/** Item classes whose names can appear as rune rewards. */
const REWARD_CLASSES = /currency|soulcore|socketable|omen|uncut|rune|essence|catalyst|fragment|splinter/i;

const LAYOUTS: readonly LayoutSetting[] = ['auto', 'keyboard', 'controller'];

export function readSettings(ctx: MainContext): RuneSettings {
  const v = ctx.settings.get();
  const num = (k: 'ocrScale' | 'hideAfter') => (typeof v[k] === 'number' ? v[k] : DEFAULT_SETTINGS[k]);
  const bool = (k: 'contrast' | 'showList') => (typeof v[k] === 'boolean' ? v[k] : DEFAULT_SETTINGS[k]);
  const layout = LAYOUTS.find((l) => l === v.layout) ?? DEFAULT_SETTINGS.layout;
  return {
    layout,
    contrast: bool('contrast'),
    ocrScale: Math.min(4, Math.max(1, Math.round(num('ocrScale')))),
    hideAfter: Math.max(0, num('hideAfter')),
    showList: bool('showList'),
  };
}

/** Host services as scan dependencies. */
export function hostDeps(ctx: MainContext): ScanDeps {
  return {
    capture: () => ctx.services.captureGame(),
    ocr: (img, opts) => ctx.services.ocr(img, opts),
    prices: async (): Promise<PriceSource> => {
      const index = await ctx.services.economy.prices();
      return { items: index.snapshot.entries, rates: index.snapshot.rates };
    },
    names: async () => {
      const data = await ctx.services.data();
      return data.bases
        .all()
        .filter((b) => REWARD_CLASSES.test(b.itemClass))
        .map((b) => b.name);
    },
    icon: (path) => ctx.services.icon(path),
  };
}

/** Wires the hotkey, the scan, the region per window size and the panels to a plugin context. */
export function wire(
  ctx: MainContext,
  deps: ScanDeps = hostDeps(ctx),
  now: () => number = Date.now,
): { dispose(): void } {
  let size: Size = ctx.store.get<Size>('size', FALLBACK_SIZE);
  let mode: Mode = 'view';
  let rev = 0;
  let scanning = false;
  let last: ScanResult | null = null;
  let debug: DebugData | null = null;
  let hide: ReturnType<typeof setTimeout> | null = null;
  const icons = new Map<string, Promise<string | null>>();

  const cachedDeps: ScanDeps = {
    ...deps,
    icon: (path) => {
      let p = icons.get(path);
      if (!p) {
        p = deps.icon(path).catch(() => null);
        icons.set(path, p);
      }
      return p;
    },
  };

  const savedFor = (s: Size): Rect | null => {
    const r = ctx.store.get<unknown>(`region:${sizeKey(s)}`, null);
    return isRect(r) ? clampRegion(r, s) : null;
  };
  const saved = () => savedFor(size);
  const shownRegion = (): Rect => {
    const layout = readSettings(ctx).layout;
    return saved() ?? defaultRegion(size, layout === 'controller' ? 'controller' : 'keyboard');
  };
  const hotkey = () =>
    ctx.services
      .hotkeyBindings()
      .find((h) => h.pluginId === manifest.id && (h.id === HOTKEY_ID || h.id === 'scan'))?.hotkey ?? null;

  const view = (): RuneView => ({
    rev,
    size,
    region: shownRegion(),
    calibrated: saved() !== null,
    mode,
    hotkey: hotkey(),
    scanning,
    scan: last,
  });
  const changed = () => {
    rev++;
    ctx.emit('changed');
  };

  const clearHide = () => {
    if (hide) clearTimeout(hide);
    hide = null;
  };

  const setSize = (s: Size) => {
    if (s.width <= 0 || s.height <= 0) return;
    if (s.width === size.width && s.height === size.height) return;
    size = { width: s.width, height: s.height };
    ctx.store.set('size', size);
  };

  /** Reads the reward panel once; a press while a scan runs is ignored. */
  const runScan = async (show: boolean): Promise<ScanResult | null> => {
    if (scanning) return null;
    scanning = true;
    clearHide();
    if (show && mode === 'view') ctx.overlay.open(REWARDS_PANEL);
    changed();
    const s = readSettings(ctx);
    try {
      const out = await scan(cachedDeps, size, { saved: savedFor, ...s }, now());
      if (out.result.status !== 'no-game') setSize(out.result.size);
      last = out.result;
      const r = out.reading;
      debug = r
        ? {
            at: out.result.at,
            image: r.image.width && r.image.height ? pngDataUrl(r.image) : null,
            width: r.image.width,
            height: r.image.height,
            scale: out.scale,
            gameHeight: out.gameHeight,
            lines: r.lines,
            rows: r.rows,
          }
        : null;
    } catch (e) {
      ctx.log.warn(`rune reward scan failed: ${e instanceof Error ? e.message : String(e)}`);
      last = {
        at: now(),
        status: 'error',
        message: userMessage(e),
        size,
        region: shownRegion(),
        source: 'custom',
        rows: [],
        rewards: [],
        totalDivine: 0,
        highValue: false,
        units: [],
        priceNote: '',
      };
      debug = null;
    } finally {
      scanning = false;
    }
    if (show && mode === 'view' && s.hideAfter > 0 && ctx.overlay.isOpen(REWARDS_PANEL))
      hide = setTimeout(() => {
        hide = null;
        ctx.overlay.close(REWARDS_PANEL);
      }, s.hideAfter * 1000);
    ctx.emit('scanned');
    changed();
    return last;
  };

  const setMode = (m: unknown) => {
    const next: Mode = m === 'calibrate' ? 'calibrate' : 'view';
    if (next === mode) return;
    mode = next;
    if (mode === 'calibrate') {
      clearHide();
      ctx.overlay.close(REWARDS_PANEL);
      ctx.overlay.open(REGION_PANEL);
    } else ctx.overlay.close(REGION_PANEL);
    changed();
  };

  ctx.handle('view', view);
  ctx.handle('debug', () => debug);
  ctx.handle('scan', (show?: boolean) => runScan(show !== false));
  ctx.handle('set-region', (r: Rect): RuneView => {
    if (isRect(r)) {
      ctx.store.set(`region:${sizeKey(size)}`, clampRegion(r, size));
      changed();
    }
    return view();
  });
  ctx.handle('reset-region', () => {
    ctx.store.delete(`region:${sizeKey(size)}`);
    changed();
  });
  ctx.handle('set-mode', (m: Mode) => setMode(m));
  ctx.handle('close', () => {
    clearHide();
    ctx.overlay.close(REWARDS_PANEL);
  });
  ctx.handle('copy-fixture', async (): Promise<boolean> => {
    if (!debug || !last) return false;
    const fixture: OcrFixture = {
      name: `panel ${sizeKey(last.size)}`,
      gameHeight: debug.gameHeight,
      lines: debug.lines,
      expected: last.rewards.map((r) => ({ name: r.name, count: r.count })),
    };
    await ctx.services.clipboard.writeText(JSON.stringify(fixture, null, 2));
    return true;
  });

  ctx.hotkeys.on('scan', () => {
    void runScan(true);
  });

  ctx.bus.on('game:window', (g) => {
    const b = g.bounds;
    if (!g.found || !b) return;
    const before = sizeKey(size);
    setSize({ width: b.width, height: b.height });
    if (sizeKey(size) !== before) changed();
  });

  ctx.settings.onChange(() => changed());

  return { dispose: clearHide };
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

/** A plain-sentence error such as "Windows OCR is not available." as it is; codes and paths go to Logs only. */
export function userMessage(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  return /^[A-Z][^:\\/]*[.!]$/.test(m) ? m : 'The scan failed. See Logs for details.';
}
