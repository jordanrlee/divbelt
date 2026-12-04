import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { PriceIndex, type PriceEntry } from '@divbelt/economy';
import type { MainContext } from '@divbelt/plugin-api';
import { openDb } from '@divbelt/storage';
import plugin, { wire } from '../src/main/index';
import { manifest } from '../src/shared/manifest';
import type { Craft, CostView, ImportResult, NameLists, ReplayView } from '../src/shared/types';
import { good } from './fixtures';

const entry = (name: string, value: number): PriceEntry => ({
  id: name,
  name,
  baseType: null,
  category: 'Currency',
  group: 'Currency',
  detailsId: null,
  value,
  volume: null,
  listings: 10,
  change: null,
  sparkline: [],
  icon: null,
  corrupted: false,
});

function activate(
  opts: {
    prices?: PriceIndex | Error | Promise<PriceIndex>;
    priceWaitMs?: number;
    docs?: string;
    db?: ReturnType<typeof openDb>;
    kv?: Map<string, unknown>;
    picked?: string | null;
  } = {},
) {
  const methods = new Map<string, (...a: unknown[]) => unknown>();
  const hotkeys = new Map<string, () => void>();
  const kv = opts.kv ?? new Map<string, unknown>();
  const db = opts.db ?? openDb(':memory:');
  if (!opts.db) db.migrate(plugin.migrations!);
  let open = false;
  const prices =
    opts.prices ??
    new PriceIndex({
      league: 'Std',
      fetchedAt: 0,
      rates: { exalted: 100, chaos: 50 },
      entries: [],
      failed: [],
    });
  const ctx = {
    db,
    log: { error: vi.fn(), warn: vi.fn() },
    emit: vi.fn(),
    store: {
      get: <T>(k: string, d: T) => (kv.has(k) ? (kv.get(k) as T) : d),
      set: (k: string, v: unknown) => void kv.set(k, v),
    },
    settings: { get: () => ({ exportFolder: '' }) },
    hotkeys: { on: (id: string, fn: () => void) => void hotkeys.set(id, fn) },
    overlay: {
      open: vi.fn((_id: string) => (open = true)),
      close: vi.fn((_id: string) => (open = false)),
      isOpen: (_id: string) => open,
    },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => void methods.set(m, fn),
    paths: { userData: '', cache: '', documents: opts.docs ?? '' },
    services: {
      pickFolder: vi.fn(async (_o?: { title?: string; defaultPath?: string }) => opts.picked ?? null),
      data: async () => ({ bases: { all: () => [{ name: 'Sapphire Ring' }, { name: 'Heavy Belt' }] } }),
      economy: {
        prices: async () => {
          if (prices instanceof Error) throw prices;
          return await prices;
        },
        baseCurrency: () => 'auto',
        league: () => 'Std',
      },
      clipboard: { writeText: vi.fn(async () => undefined) },
    },
  };
  wire(ctx as unknown as MainContext, undefined, { priceWaitMs: opts.priceWaitMs });
  const call = <T>(m: string, ...a: unknown[]) => Promise.resolve(methods.get(m)!(...a)) as Promise<T>;
  return { ctx, call, hotkeys, kv, db };
}

describe('community crafts main', () => {
  it('loads the three examples once and lets the user remove them', async () => {
    const { call, kv, db } = activate();
    const list = await call<Craft[]>('list');
    expect(list.map((c) => c.title)).toEqual([
      'Starter ring with life and resistances',
      'Life belt from an essence',
      'Amulet with a fractured mod and a chosen prefix',
    ]);
    expect(list.every((c) => c.example)).toBe(true);
    expect(await call('delete', list[0]!.id)).toBe(true);
    expect(kv.get('examples-loaded')).toBe(true);

    const again = activate({ db, kv });
    expect(await again.call<Craft[]>('list')).toHaveLength(2);
  });

  it('declares free hotkeys and a click-through panel', () => {
    expect(manifest.hotkeys!.map((h) => h.default)).toEqual(['Alt+PageDown', 'Alt+PageUp']);
    expect(manifest.panels![0]).toMatchObject({ id: 'replay', interactive: false });
  });

  it('saves, rates, duplicates and refuses bad input', async () => {
    const { call, ctx } = activate();
    const r = await call<{ craft: Craft }>('save', null, good());
    expect(r.craft.title).toBe('Ring');
    expect(ctx.emit).toHaveBeenCalledWith('changed');
    expect(await call('save', null, { ...good(), steps: [] })).toEqual({
      errors: ['The craft needs at least one step.'],
    });
    expect((await call<Craft>('rate', r.craft.id, 5)).rating).toBe(5);
    expect(await call('rate', r.craft.id, 9)).toBeNull();
    expect((await call<Craft>('duplicate', r.craft.id)).title).toBe('Ring (copy)');
    expect(await call('delete', 'x')).toBe(false);
  });

  it('prices materials from the price index and names the missing ones', async () => {
    const prices = new PriceIndex({
      league: 'Std',
      fetchedAt: 0,
      rates: { exalted: 100, chaos: 50 },
      entries: [entry('Exalted Orb', 0.01), entry('Regal Orb', 0.02)],
      failed: [],
    });
    const { call } = activate({ prices });
    const { craft } = await call<{ craft: Craft }>('save', null, {
      ...good(),
      materials: [
        { name: 'Exalted Orb', count: 3 },
        { name: 'Regal Orb', count: 1 },
        { name: 'Unknown Shard', count: 2 },
      ],
    });
    const cost = await call<CostView>('cost', craft.id);
    expect(cost.total).toBeCloseTo(0.05);
    expect(cost.missing).toEqual(['Unknown Shard']);
    expect(cost).toMatchObject({
      rates: { exalted: 100, chaos: 50 },
      unit: 'auto',
      league: 'Std',
      error: null,
    });
  });

  it('reports a price failure and still lists the materials', async () => {
    const { call } = activate({ prices: new Error('offline') });
    const cost = await call<CostView>('cost', 1);
    expect(cost.error).toBe('offline');
    expect(cost.missing).toEqual(['Orb of Transmutation', 'Orb of Augmentation', 'Regal Orb', 'Exalted Orb']);
  });

  it('answers with a plain message when prices are slow, then tells the page when they arrive', async () => {
    let arrive!: (i: PriceIndex) => void;
    const slow = new Promise<PriceIndex>((r) => (arrive = r));
    const { call, ctx } = activate({ prices: slow, priceWaitMs: 20 });
    const cost = await call<CostView>('cost', 1);
    expect(cost).toMatchObject({ pending: true, error: null, rates: null });
    expect(cost.missing).toHaveLength(4);
    expect(ctx.emit).not.toHaveBeenCalledWith('prices');
    arrive(
      new PriceIndex({
        league: 'Std',
        fetchedAt: 0,
        rates: { exalted: 100, chaos: 50 },
        entries: [entry('Exalted Orb', 0.01)],
        failed: [],
      }),
    );
    await vi.waitFor(() => expect(ctx.emit).toHaveBeenCalledWith('prices'));
    const later = await call<CostView>('cost', 1);
    expect(later).toMatchObject({ pending: false, error: null });
    expect(later.missing).toEqual(['Orb of Transmutation', 'Orb of Augmentation', 'Regal Orb']);
  });

  it('imports several files and exports to Documents/DivBelt/crafts', async () => {
    const docs = mkdtempSync(join(tmpdir(), 'ek-docs-'));
    const { call, ctx } = activate({ docs });
    const results = await call<ImportResult[]>('import', [
      { name: 'a.json', text: JSON.stringify(good()) },
      { name: 'b.json', text: '[]' },
    ]);
    expect(results.map((r) => r.ok)).toEqual([true, false]);
    expect(await call('export-folder')).toBe(join(docs, 'DivBelt', 'crafts'));
    const out = await call<{ ok: boolean; path: string }>('export', results[0]!.id, '');
    expect(out.ok).toBe(true);
    expect(readdirSync(join(docs, 'DivBelt', 'crafts'))).toEqual(['ring.json']);
    expect(await call('copy', results[0]!.id)).toBe(true);
    expect(ctx.services.clipboard.writeText).toHaveBeenCalledWith(
      expect.stringContaining('"schemaVersion": 1'),
    );
  });

  it('asks for a folder starting at the typed or the default folder', async () => {
    const docs = join('C:', 'Docs');
    const picked = activate({ docs, picked: 'D:/Crafts' });
    expect(await picked.call('pick-folder', ' E:/Old ')).toBe('D:/Crafts');
    expect(picked.ctx.services.pickFolder).toHaveBeenCalledWith({
      title: 'Choose the export folder',
      defaultPath: 'E:/Old',
    });
    const cancelled = activate({ docs });
    expect(await cancelled.call('pick-folder', '')).toBeNull();
    expect(cancelled.ctx.services.pickFolder).toHaveBeenCalledWith({
      title: 'Choose the export folder',
      defaultPath: join(docs, 'DivBelt', 'crafts'),
    });
  });

  it('offers base names from game data and currency names from the crafting catalog', async () => {
    const { call } = activate();
    const names = await call<NameLists>('names');
    expect(names.bases).toEqual(['Heavy Belt', 'Sapphire Ring']);
    expect(names.currencies).toEqual(
      expect.arrayContaining(['Exalted Orb', 'Omen of Light', 'Essence of the Body']),
    );
    expect(names.currencies).not.toContain('Well of Souls');
  });

  it('replays a craft one step per hotkey press', async () => {
    const { call, hotkeys, ctx } = activate();
    hotkeys.get('next')!();
    expect(await call('replay')).toBeNull();
    expect(ctx.overlay.open).not.toHaveBeenCalled();

    expect(await call('start-replay', 1)).toBe(true);
    expect(ctx.overlay.open).toHaveBeenCalledWith('replay');
    const at = async () => (await call<ReplayView>('replay')).step;
    expect(await at()).toBe(0);
    hotkeys.get('back')!();
    expect(await at()).toBe(0);
    hotkeys.get('next')!();
    expect(await at()).toBe(1);
    hotkeys.get('next')!();
    hotkeys.get('next')!();
    hotkeys.get('next')!();
    expect(await at()).toBe(4);
    hotkeys.get('next')!();
    expect(await at()).toBe(4);
    hotkeys.get('back')!();
    expect(await at()).toBe(3);
    expect(ctx.emit).toHaveBeenCalledWith('replay', expect.objectContaining({ id: 1, step: 3 }));

    ctx.overlay.close('replay');
    hotkeys.get('next')!();
    expect(ctx.overlay.isOpen('replay')).toBe(true);

    await call('step', -1);
    expect(await at()).toBe(3);
    await call('done');
    expect(await call('replay')).toBeNull();
    expect(ctx.overlay.isOpen('replay')).toBe(false);
  });

  it('stops the replay when its craft is deleted', async () => {
    const { call, ctx } = activate();
    await call('start-replay', 2);
    await call('delete', 2);
    expect(await call('replay')).toBeNull();
    expect(ctx.overlay.close).toHaveBeenCalledWith('replay');
  });
});
