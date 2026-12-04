import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import type { GameData } from '@divbelt/data';
import { estimateAnchor } from '../shared/anchor';
import { buildCandidate, type Candidate, type CandidateSpec } from '../shared/candidates';
import { catalogueSpecs, type UniqueInfo } from '../shared/catalogue';
import { checkGrid } from '../shared/cells';
import type { Yield } from '../shared/yield';
import { gridRect, toWindowUnits } from '../shared/geometry';
import { crop, type Pixels } from '../shared/image';
import { listed, sortItems, withTiers } from '../shared/pricing';
import { readGrid } from '../shared/scan';
import { manifest } from '../shared/manifest';
import {
  DEFAULT_SETTINGS,
  HIGHLIGHTS,
  RESULTS,
  type CaptureImage,
  type DebugInfo,
  type ResultItem,
  type RitualSettings,
  type ScanView,
} from '../shared/types';

/** Gives the event loop a turn whenever a slice of work has run this long. */
export function timeSlicer(sliceMs = 12): Yield {
  let last = performance.now();
  return async () => {
    if (performance.now() - last < sliceMs) return;
    await new Promise<void>((r) => setImmediate(r));
    last = performance.now();
  };
}

/** A 32-bit top-down BMP of the pixels as a data URL; BMP stores BGRA rows as they are. */
export function bmpDataUrl(img: Pixels): string {
  const head = Buffer.alloc(54);
  head.write('BM', 0, 'ascii');
  head.writeUInt32LE(54 + img.bgra.length, 2);
  head.writeUInt32LE(54, 10);
  head.writeUInt32LE(40, 14);
  head.writeInt32LE(img.width, 18);
  head.writeInt32LE(-img.height, 22);
  head.writeUInt16LE(1, 26);
  head.writeUInt16LE(32, 28);
  head.writeUInt32LE(img.bgra.length, 34);
  return `data:image/bmp;base64,${Buffer.concat([head, Buffer.from(img.bgra)]).toString('base64')}`;
}

const ICON_BATCH = 6;
const RETRY_FAILED_MS = 10 * 60_000;
const EMIT_EVERY_MS = 120;

export function readSettings(ctx: MainContext): RitualSettings {
  const v = ctx.settings.get();
  const num = (k: keyof RitualSettings) =>
    typeof v[k] === 'number' ? (v[k] as number) : DEFAULT_SETTINGS[k];
  const bool = (k: keyof RitualSettings) =>
    typeof v[k] === 'boolean' ? (v[k] as boolean) : DEFAULT_SETTINGS[k];
  return {
    threshold: num('threshold') as number,
    highlights: bool('highlights') as boolean,
    showUncertain: bool('showUncertain') as boolean,
    debugOverlay: bool('debugOverlay') as boolean,
  };
}

export const uniquesOf = (data: GameData): UniqueInfo[] =>
  [...data.uniques.values()].map((u) => ({
    name: u.name,
    itemClass: u.item_class,
    width: u.inventory_width,
    height: u.inventory_height,
    icon: u.visual_identity?.dds_file ?? null,
  }));

/** Wires the scan hotkey, the scan steps and the panel methods to a plugin context. */
export function wire(
  ctx: MainContext,
  opts: { now?: () => number; tick?: () => Yield } = {},
): { dispose(): void } {
  const now = opts.now ?? Date.now;
  const slicer = opts.tick ?? (() => timeSlicer());
  const cache = new Map<string, Candidate>();
  const failed = new Map<string, number>();
  let busy = false;
  let disposed = false;
  let lastEmit = 0;
  let lastGrid: Pixels | null = null;
  let items: ResultItem[] = [];
  let state: Omit<ScanView, 'items' | 'settings' | 'catalogue' | 'unit'> = {
    rev: 0,
    state: 'idle',
    message: null,
    progress: null,
    rates: null,
    scannedAt: null,
    debug: null,
  };

  const view = (): ScanView => {
    const settings = readSettings(ctx);
    const tiered = withTiers(items, state.rates?.exalted ?? 0, settings);
    return {
      ...state,
      items: listed(tiered, settings),
      settings,
      unit: ctx.services.economy.baseCurrency(),
      catalogue: { ready: cache.size, failed: failed.size },
    };
  };

  const changed = (force = true) => {
    const t = now();
    if (!force && t - lastEmit < EMIT_EVERY_MS) return;
    lastEmit = t;
    state = { ...state, rev: state.rev + 1 };
    ctx.emit('changed');
  };

  const step = (message: string, progress: ScanView['progress'] = null, force = true) => {
    state = { ...state, state: 'working', message, progress };
    changed(force);
  };

  /** Loads and prepares the art of every candidate not prepared yet; failures retry after a while. */
  const ensureCandidates = async (specs: CandidateSpec[], tick: Yield): Promise<Candidate[]> => {
    const t = now();
    const todo = specs.filter(
      (s) => !cache.has(s.id) && t - (failed.get(s.id) ?? -Infinity) > RETRY_FAILED_MS,
    );
    let done = 0;
    for (let i = 0; i < todo.length && !disposed; i += ICON_BATCH) {
      const batch = todo.slice(i, i + ICON_BATCH);
      const arts = await Promise.all(batch.map((s) => ctx.services.iconPixels(s.icon).catch(() => null)));
      for (let k = 0; k < batch.length; k++) {
        await tick();
        const spec = batch[k]!;
        const art = arts[k];
        const c = art ? buildCandidate(spec, art) : null;
        if (c) {
          cache.set(spec.id, c);
          failed.delete(spec.id);
        } else failed.set(spec.id, now());
        done++;
      }
      step('Preparing item icons', { done, total: todo.length }, false);
    }
    if (todo.length) ctx.log.info(`prepared ${done} item icons, ${failed.size} unavailable`);
    return specs.flatMap((s) => {
      const c = cache.get(s.id);
      return c ? [{ ...c, name: s.name, category: s.category, value: s.value }] : [];
    });
  };

  const fail = (message: string) => {
    state = { ...state, state: 'error', message, progress: null };
    changed();
  };

  const scan = async (): Promise<void> => {
    if (busy || disposed) return;
    busy = true;
    const tick = slicer();
    const t0 = performance.now();
    try {
      items = [];
      state = { ...state, debug: null };
      ctx.overlay.close(HIGHLIGHTS);
      if (!ctx.overlay.isOpen(RESULTS)) ctx.overlay.open(RESULTS);
      step('Reading the screen');
      const game = await ctx.services.captureGame();
      if (!game) return fail('The game window was not found.');
      const tCapture = performance.now();
      const rect = gridRect(game.width, game.height);
      const grid = crop(game, rect);
      lastGrid = grid;
      step('Loading prices');
      const [prices, data] = await Promise.all([ctx.services.economy.prices(), ctx.services.data()]);
      const specs = catalogueSpecs(prices.snapshot.entries, uniquesOf(data));
      const candidates = await ensureCandidates(specs, tick);
      const tCatalogue = performance.now();
      if (candidates.length === 0)
        return fail('No item icons are available. Check the league in Settings and the connection.');
      step('Finding items');
      const read = await readGrid(grid, candidates, tick);
      const scale = game.scale > 0 ? game.scale : 1;
      items = sortItems(
        read.found.map((f) => ({
          key: `${f.col},${f.row}`,
          name: f.verdict.best.name,
          category: f.verdict.best.category,
          icon: f.verdict.best.icon,
          value: f.verdict.best.value,
          confidence: f.verdict.confidence,
          confident: f.verdict.confident,
          alternatives: f.verdict.alternatives,
          cells: { col: f.col, row: f.row, w: f.w, h: f.h },
          box: toWindowUnits({ ...f.box, x: rect.x + f.box.x, y: rect.y + f.box.y }, scale),
          tier: null,
        })),
      );
      const total = performance.now() - t0;
      const debug: DebugInfo = {
        game: { width: game.width, height: game.height, scale },
        grid: toWindowUnits(rect, scale),
        gridPx: rect,
        check: checkGrid(grid),
        anchor: estimateAnchor(game, rect),
        regions: read.regions,
        timings: {
          capture: tCapture - t0,
          catalogue: tCatalogue - tCapture,
          detect: read.detectMs,
          identify: read.identifyMs,
          total,
        },
      };
      ctx.log.info(
        `scan: ${items.length} items in ${Math.round(total)} ms (detect ${Math.round(read.detectMs)}, identify ${Math.round(read.identifyMs)}, ${candidates.length} candidates)`,
      );
      state = {
        ...state,
        state: 'done',
        message: items.length ? null : 'No rewards found. Open the ritual reward window and scan again.',
        progress: null,
        rates: prices.snapshot.rates,
        scannedAt: now(),
        debug,
      };
      changed();
      const v = view();
      if (v.settings.debugOverlay || (v.settings.highlights && v.items.some((i) => i.tier)))
        ctx.overlay.open(HIGHLIGHTS);
    } catch (e) {
      ctx.log.error('scan failed', e);
      fail(`The scan failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      busy = false;
    }
  };

  ctx.handle('view', view);
  ctx.handle('scan', () => void scan());
  ctx.handle('dismiss', () => {
    if (!busy) ctx.overlay.close(HIGHLIGHTS);
  });
  ctx.handle('icon', (path: string) => (typeof path === 'string' ? ctx.services.icon(path) : null));
  ctx.handle('capture', (): CaptureImage | null =>
    lastGrid ? { width: lastGrid.width, height: lastGrid.height, url: bmpDataUrl(lastGrid) } : null,
  );
  ctx.hotkeys.on('scan', () => void scan());
  ctx.settings.onChange(() => changed());

  return {
    dispose: () => {
      disposed = true;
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
