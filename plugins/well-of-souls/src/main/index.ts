import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import type { BaseName } from '../shared/item';
import { manifest, PANEL } from '../shared/manifest';
import { WosIndex, type RawData } from '../shared/pool';
import { buildPoolView, buildView, emptyView, readItem } from '../shared/scan';
import {
  BONES,
  DEFAULT_SETTINGS,
  OMENS,
  type Bone,
  type Omen,
  type PoolView,
  type ScanRead,
  type ScanStatus,
  type ScanView,
  type WosSettings,
} from '../shared/types';
import { scanScreen, type ScanServices } from './scanner';

const LAST_KEY = 'last';

export function readSettings(ctx: MainContext): WosSettings {
  const v = ctx.settings.get();
  return {
    bone: BONES.includes(v.bone as Bone) ? (v.bone as Bone) : DEFAULT_SETTINGS.bone,
    omen: OMENS.includes(v.omen as Omen) ? (v.omen as Omen) : DEFAULT_SETTINGS.omen,
    itemClass: typeof v.itemClass === 'string' && v.itemClass ? v.itemClass : DEFAULT_SETTINGS.itemClass,
    showTags: typeof v.showTags === 'boolean' ? v.showTags : DEFAULT_SETTINGS.showTags,
  };
}

/** A saved read, or null when it is missing or malformed. */
export function readLast(v: unknown): ScanRead | null {
  const r = v && typeof v === 'object' ? (v as Partial<ScanRead>) : null;
  if (
    !r ||
    typeof r.at !== 'number' ||
    !Array.isArray(r.choices) ||
    !r.item ||
    typeof r.itemText !== 'string'
  )
    return null;
  if (!r.choices.every((c) => typeof c === 'string') || !Array.isArray(r.item.classes)) return null;
  return r as ScanRead;
}

/** Loads the trimmed desecration data on first use. */
export const loadIndex = async (): Promise<WosIndex> =>
  new WosIndex((await import('../../data/well-of-souls.json')).default as unknown as RawData);

export interface WireOptions {
  load?: () => Promise<WosIndex>;
  services?: ScanServices;
  now?: () => number;
}

/** Wires the scan hotkey, the result panel and the page to a plugin context. */
export function wire(ctx: MainContext, opts: WireOptions = {}) {
  const now = opts.now ?? Date.now;
  const services = opts.services ?? ctx.services;
  let index: Promise<WosIndex> | null = null;
  let bases: Promise<BaseName[]> | null = null;
  let last = readLast(ctx.store.get<unknown>(LAST_KEY, null));
  let failure: { status: Exclude<ScanStatus, 'ok'>; message?: string } | null = null;
  let busy = false;

  const getIndex = () => {
    index ??= (opts.load ?? loadIndex)().catch((err: unknown) => {
      index = null;
      throw err;
    });
    return index;
  };

  // base names from the game data let the header read name the exact base
  const getBases = (ix: WosIndex) => {
    bases ??= ctx.services
      .data()
      .then((d) => d.bases.all().filter((b) => ix.poolsOfBase(b.id).length > 0))
      .then((list) => list.map((b) => ({ id: b.id, name: b.name })))
      .catch((err: unknown) => {
        ctx.log.warn('base names could not be loaded', err);
        bases = null;
        return [];
      });
    return bases;
  };

  const view = async (): Promise<ScanView> => {
    const s = readSettings(ctx);
    if (failure) return emptyView(failure.status, s, failure.message);
    if (!last) return emptyView('idle', s);
    return buildView(await getIndex(), last, s);
  };

  const scan = async () => {
    if (busy) return;
    busy = true;
    failure = { status: 'scanning' };
    ctx.overlay.open(PANEL);
    ctx.emit('scan');
    try {
      const out = await scanScreen(services);
      if (out.status === 'ok') {
        const ix = await getIndex();
        const item = readItem(ix, out.itemText, await getBases(ix));
        last = { at: now(), choices: out.choices, item, itemText: out.itemText };
        ctx.store.set(LAST_KEY, last);
        failure = null;
      } else failure = { status: out.status };
    } catch (err) {
      ctx.log.warn('the scan failed', err);
      failure = { status: 'error', message: `The screen could not be read: ${(err as Error).message}` };
    } finally {
      busy = false;
      ctx.emit('scan');
    }
  };

  ctx.handle('view', () => view());
  ctx.handle('pool', async (): Promise<PoolView> => buildPoolView(await getIndex(), last, readSettings(ctx)));
  ctx.handle('meta', () => {
    const own = ctx.services
      .hotkeyBindings?.()
      .find((b) => b.pluginId === ctx.pluginId && b.id.endsWith('scan'));
    return { hotkey: own?.hotkey ?? null };
  });
  ctx.hotkeys.on('scan', () => void scan());
  const off = ctx.settings.onChange(() => ctx.emit('scan'));
  return { scan, dispose: off };
}

let wired: ReturnType<typeof wire> | null = null;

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
