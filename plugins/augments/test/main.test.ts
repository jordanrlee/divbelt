import { describe, expect, it, vi } from 'vitest';
import { createEventBus, type GameEvents } from '@divbelt/core';
import type { GameData } from '@divbelt/data';
import { PriceIndex, type PriceEntry } from '@divbelt/economy';
import type { MainContext } from '@divbelt/plugin-api';
import { kvStore, openDb } from '@divbelt/storage';
import { wire } from '../src/main/index';
import type { AugmentSource } from '../src/main/source';
import { manifest } from '../src/shared/manifest';
import type { AugmentsState } from '../src/shared/types';
import { fixtureCatalog } from './helpers';
import { ARMOUR_TEXT, RUNE_TEXT } from './items';

const cat = fixtureCatalog('7');

const entry = (name: string, value: number): PriceEntry => ({
  id: name,
  name,
  baseType: null,
  category: 'Runes',
  group: 'Runes',
  detailsId: null,
  value,
  volume: null,
  listings: 10,
  change: null,
  sparkline: [],
  icon: null,
  corrupted: false,
});

const priceIndex = () =>
  new PriceIndex({
    league: 'Test league',
    fetchedAt: 5,
    rates: { exalted: 100, chaos: 20 },
    entries: [entry('Desert Rune', 0.02), entry('Greater Desert Rune', 0.1)],
    failed: [],
  });

function setup(
  opts: {
    source?: AugmentSource;
    prices?: () => Promise<PriceIndex>;
    clipboard?: string;
    capture?: string | null;
    settings?: Record<string, unknown>;
    now?: () => number;
  } = {},
) {
  const db = openDb(':memory:');
  const bus = createEventBus<GameEvents>();
  const handlers = new Map<string, (...a: unknown[]) => unknown>();
  const hotkeys = new Map<string, () => void>();
  const emit = vi.fn();
  const overlay = { open: vi.fn(), close: vi.fn(), toggle: vi.fn(), isOpen: () => false };
  const source = opts.source ?? { load: vi.fn(async () => cat) };
  const settings: Record<string, unknown> = {
    showBonded: true,
    sort: 'level',
    maxLevel: 100,
    ...opts.settings,
  };
  const onChange: Array<() => void> = [];
  const ctx = {
    bus,
    store: kvStore(db, 'augments'),
    emit,
    overlay,
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    settings: { get: () => settings, onChange: (fn: () => void) => (onChange.push(fn), () => {}) },
    paths: { userData: '', cache: '' },
    services: {
      data: vi.fn(async () => ({ version: '7' }) as GameData),
      icon: vi.fn(async (art: string) => `data:image/png;base64,${art.length}`),
      captureItem: vi.fn(async () => (opts.capture === undefined ? ARMOUR_TEXT : opts.capture)),
      clipboard: { readText: vi.fn(async () => opts.clipboard ?? ''), writeText: vi.fn() },
      economy: {
        prices: vi.fn(opts.prices ?? (async () => priceIndex())),
        baseCurrency: () => 'auto',
        league: () => 'Test league',
        status: vi.fn(),
      },
    },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => handlers.set(m, fn),
    hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => {}) },
  } as unknown as MainContext;
  const { ready } = wire(ctx, source, opts.now);
  const call = <T>(m: string, ...a: unknown[]) => handlers.get(m)!(...a) as T;
  const flush = async () => {
    await ready();
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  };
  const state = async () => {
    call('state');
    await flush();
    return call<AugmentsState>('state');
  };
  return { call, state, flush, ready, hotkeys, overlay, emit, ctx, source, settings, onChange, bus };
}

describe('augments main', () => {
  it('declares hotkeys, the panel and the page', () => {
    expect(manifest.hotkeys!.map((h) => h.default)).toEqual(['Alt+A', 'Ctrl+Shift+A']);
    expect(manifest.panels!.map((p) => p.id)).toEqual(['panel']);
    expect(manifest.pages!.map((p) => p.id)).toEqual(['augments']);
  });

  it('loads lazily and serves the augments of the slot with icons and prices', async () => {
    const { call, state, source, ctx } = setup();
    expect(source.load).not.toHaveBeenCalled();
    expect(call<AugmentsState>('state').problem).toBe('Game data is loading.');
    const s = await state();
    expect(source.load).toHaveBeenCalledWith({ version: '7' });
    expect(s.problem).toBeNull();
    expect(s.plan).toEqual({ slot: 'Body Armour', sockets: [null, null], item: null, compare: [] });
    expect(s.augments.map((a) => a.name)).toContain('Soul Core of Jiquani');
    expect(s.augments.map((a) => a.name)).not.toContain('Hawk Idol');
    const desert = s.augments.find((a) => a.name === 'Desert Rune')!;
    expect(desert.price).toEqual({ amount: '2', unit: 'exalted', value: 2 });
    expect(desert.icon).toMatch(/^data:image/);
    expect(s.augments.find((a) => a.name === 'Storm Rune')!.price).toBeNull();
    expect(s.prices).toEqual({ league: 'Test league', fetchedAt: 5, problem: null });
    expect(vi.mocked(ctx.services.icon).mock.calls.length).toBe(s.augments.length);
  });

  it('places augments, refuses broken limits and adds up the plan', async () => {
    const { call, state } = setup();
    await state();
    call('place', 0, 'RuneFire');
    call('place', 1, 'RuneFire');
    let s = call<AugmentsState>('state');
    expect(s.sockets.map((v) => v?.name ?? null)).toEqual(['Desert Rune', 'Desert Rune']);
    expect(s.totals.lines).toEqual(['+28% to Fire Resistance']);
    expect(s.totals.bonded).toEqual(['+40 to maximum Life', '+40 to maximum Mana']);
    expect(s.totals.cost).toEqual({ amount: '4', unit: 'exalted', value: 4 });
    expect(s.totals).toMatchObject({ unpriced: 0, filled: 2 });

    call('place', 0, 'SoulCoreMaxLife');
    call('place', 1, 'SoulCoreMaxLife');
    s = call<AugmentsState>('state');
    expect(s.notice).toBe('An item can hold only 1 Soul Core of Jiquani.');
    expect(s.sockets.map((v) => v?.key ?? null)).toEqual(['SoulCoreMaxLife', 'RuneFire']);
    expect(s.totals).toMatchObject({ unpriced: 1, filled: 2 });
    expect(s.totals.cost).toEqual({ amount: '2', unit: 'exalted', value: 2 });

    call('place', 1, 'TalismanBear');
    expect(call<AugmentsState>('state').notice).toBe('That augment does not fit this item.');
    call('place', 9, 'RuneFire');
    call('place', 1, null);
    s = call<AugmentsState>('state');
    expect(s.notice).toBeNull();
    expect(s.sockets.map((v) => v?.key ?? null)).toEqual(['SoulCoreMaxLife', null]);
    call('clear-sockets');
    expect(call<AugmentsState>('state').totals.filled).toBe(0);
  });

  it('changes slot and socket count and keeps the plan between sessions', async () => {
    const { call, state, ctx } = setup();
    await state();
    call('place', 0, 'RuneFire');
    call('set-socket-count', 3);
    expect(call<AugmentsState>('state').plan.sockets).toEqual(['RuneFire', null, null]);
    call('set-socket-count', 'x');
    call('set-slot', 'Ring');
    expect(call<AugmentsState>('state').plan.slot).toBe('Body Armour');
    call('set-slot', 'Wand');
    const s = call<AugmentsState>('state');
    expect(s.plan).toEqual({ slot: 'Wand', sockets: [null], item: null, compare: [] });
    expect(s.augments.find((a) => a.name === 'Desert Rune')!.lines[0]!.text).toBe(
      'Gain 8% of Damage as Extra Fire Damage',
    );
    expect(ctx.store.get('plan', null)).toMatchObject({ slot: 'Wand' });
  });

  it('keeps up to four augments to compare', async () => {
    const { call, state } = setup();
    await state();
    for (const k of ['RuneFire', 'RuneFireGreater', 'RuneLightning', 'SoulCoreChaos', 'SoulCoreMaxLife'])
      call('toggle-compare', k);
    let s = call<AugmentsState>('state');
    expect(s.compare.map((a) => a.key)).toEqual([
      'RuneFire',
      'RuneFireGreater',
      'RuneLightning',
      'SoulCoreChaos',
    ]);
    expect(s.notice).toBe('Compare holds 4 augments. Remove one first.');
    call('toggle-compare', 'RuneFire');
    call('toggle-compare', 'Nope');
    s = call<AugmentsState>('state');
    expect(s.compare.map((a) => a.key)).toEqual(['RuneFireGreater', 'RuneLightning', 'SoulCoreChaos']);
    call('dismiss');
    expect(call<AugmentsState>('state').notice).toBeNull();
  });

  it('plans a pasted item and looks up a pasted augment', async () => {
    const { call, state, ctx } = setup({ clipboard: ARMOUR_TEXT });
    await state();
    await call('paste-item');
    let s = call<AugmentsState>('state');
    expect(s.plan.item).toMatchObject({ name: 'Grim Shell', baseType: 'Full Plate' });
    expect(s.sockets.map((v) => v?.key ?? null)).toEqual(['RuneFire', 'RuneFire', 'RuneLightningLesser']);
    vi.mocked(ctx.services.clipboard.readText).mockResolvedValue(RUNE_TEXT);
    await call('paste-item');
    s = call<AugmentsState>('state');
    expect(s.lookup).toEqual({ name: 'Greater Desert Rune', seq: 1 });
    expect(s.plan.item?.name).toBe('Grim Shell');
    call('dismiss');
    call('set-socket-count', 3);
    expect(call<AugmentsState>('state').lookup).toBeNull();
    await call('paste-item');
    expect(call<AugmentsState>('state').lookup).toEqual({ name: 'Greater Desert Rune', seq: 2 });
    vi.mocked(ctx.services.clipboard.readText).mockResolvedValue('');
    await call('paste-item');
    expect(call<AugmentsState>('state').notice).toMatch(/^The clipboard is empty/);
    call('clear-item');
    expect(call<AugmentsState>('state').plan.item).toBeNull();
  });

  it('captures the hovered item on the hotkey and opens the panel', async () => {
    const { hotkeys, overlay, flush, call, ctx } = setup();
    hotkeys.get('capture')!();
    await flush();
    expect(ctx.services.captureItem).toHaveBeenCalledOnce();
    expect(overlay.open).toHaveBeenCalledWith('panel');
    expect(call<AugmentsState>('state').plan.slot).toBe('Body Armour');
    expect(call<AugmentsState>('state').plan.item?.name).toBe('Grim Shell');
    hotkeys.get('toggle')!();
    expect(overlay.toggle).toHaveBeenCalledWith('panel');
  });

  it('says so when no item is under the cursor', async () => {
    const { hotkeys, flush, call } = setup({ capture: null });
    hotkeys.get('capture')!();
    await flush();
    expect(call<AugmentsState>('state').notice).toBe(
      'No item under the cursor. Hover an item, then press the hotkey.',
    );
  });

  it('applies the settings', async () => {
    const { state, settings, call } = setup({ settings: { showBonded: false, maxLevel: 20, sort: 'bad' } });
    let s = await state();
    expect(s.settings).toEqual({ showBonded: false, sort: 'level', maxLevel: 20 });
    expect(s.augments.every((a) => !a.level || a.level <= 20)).toBe(true);
    call('place', 0, 'RuneFire');
    expect(call<AugmentsState>('state').totals.bonded).toEqual([]);
    settings.maxLevel = 500;
    s = call<AugmentsState>('state');
    expect(s.settings.maxLevel).toBe(100);
  });

  it('reports missing data and prices, and retries after a minute', async () => {
    let now = 0;
    const load = vi.fn(async () => {
      throw new Error('offline');
    });
    const { call, state } = setup({
      source: { load },
      prices: async () => {
        throw new Error('no league');
      },
      now: () => now,
    });
    const s = await state();
    expect(s.problem).toBe('Game data could not be loaded. Check the connection, then open the tool again.');
    expect(s.prices.problem).toBe('Prices are not available. Pick a league in the app settings.');
    call('state');
    expect(load).toHaveBeenCalledTimes(1);
    now = 61_000;
    await state();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('reloads prices on an economy update', async () => {
    const { state, bus, ctx, flush } = setup();
    await state();
    bus.emit('economy:updated', undefined as never);
    await flush();
    expect(ctx.services.economy.prices).toHaveBeenCalledTimes(2);
  });
});
