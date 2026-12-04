import type { ItemState } from '@divbelt/crafting';
import { PriceIndex, type EconomySnapshot } from '@divbelt/economy';
import type { MainContext } from '@divbelt/plugin-api';
import { describe, expect, it, vi } from 'vitest';
import { activateCrafting } from '../src/main/index';
import type {
  ApplyView,
  CalcRow,
  Hovered,
  OddsView,
  PlanView,
  PriceInfo,
  Snapshot,
} from '../src/shared/types';
import { EMPTY_SESSION } from '../src/shared/types';
import { craft, game, itemText } from './fixtures';

const entry = (name: string, value: number) => ({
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

const snapshot: EconomySnapshot = {
  league: 'Test',
  fetchedAt: 0,
  rates: { exalted: 400, chaos: 100 },
  entries: [
    entry('Exalted Orb', 1 / 400),
    entry('Orb of Transmutation', 1 / 4000),
    entry('Omen of Sinistral Exaltation', 0.5),
  ],
  failed: [],
};

function fakeCtx(capture: string | null = null, opts: { pricesFail?: boolean } = {}) {
  const hotkeys = new Map<string, () => void>();
  const methods = new Map<string, (...a: unknown[]) => unknown>();
  const emitted: Array<[string, unknown]> = [];
  const store = new Map<string, unknown>();
  const overlay = { open: vi.fn(), close: vi.fn(), toggle: vi.fn(), isOpen: vi.fn(() => false) };
  const services = {
    captureItem: vi.fn(async () => capture),
    data: vi.fn(async () => game),
    clipboard: { readText: vi.fn(async () => itemText('rare-ring-advanced')), writeText: vi.fn() },
    economy: {
      prices: vi.fn(async () => {
        if (opts.pricesFail) throw new Error('offline');
        return new PriceIndex(snapshot);
      }),
      baseCurrency: () => 'auto',
    },
  };
  const ctx = {
    pluginId: 'crafting',
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => undefined) },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => void methods.set(m, fn),
    emit: (n: string, p: unknown) => void emitted.push([n, p]),
    store: {
      get: <T>(k: string, d: T) => (store.has(k) ? (store.get(k) as T) : d),
      set: (k: string, v: unknown) => void store.set(k, v),
    },
    settings: {
      get: () => ({ itemLevel: 1, planRuns: 2000, hideBlocked: false }),
      onChange: () => () => undefined,
    },
    overlay,
    services,
  } as unknown as MainContext;
  activateCrafting(ctx);
  const call = <T>(m: string, ...a: unknown[]) => Promise.resolve(methods.get(m)!(...a) as T);
  const press = async () => {
    hotkeys.get('odds')!();
    await vi.waitFor(async () =>
      expect(['done', 'error']).toContain((await call<Hovered | null>('hovered'))?.status),
    );
  };
  return { call, press, emitted, overlay, services };
}

describe('crafting plugin', () => {
  it('starts a base at the item level of the settings and lists bases by name', async () => {
    const t = fakeCtx();
    expect(await t.call('bases', 'ring')).toEqual([
      { name: 'Gold Ring', itemClass: 'Ring', dropLevel: 40 },
      { name: 'Iron Ring', itemClass: 'Ring', dropLevel: 1 },
      { name: 'Ruby Ring', itemClass: 'Ring', dropLevel: 8 },
    ]);
    const s = await t.call<Snapshot>('start', 'Iron Ring');
    expect(s.state).toMatchObject({ base: 'Iron Ring', itemLevel: 1, rarity: 'normal', mods: [] });
    expect(s.view.prefixes).toEqual({ used: 0, max: 0 });
    expect(await t.call('start', 'Moon Ring')).toBeNull();
  });

  it('shows odds and applies an action with a seed, the same seed giving the same item', async () => {
    const t = fakeCtx();
    const { state } = await t.call<Snapshot>('start', 'Iron Ring', 1);
    const odds = await t.call<OddsView>('odds', state, { action: 'transmute' });
    expect(odds.allowed).toBe(true);
    expect(odds.addCount).toBe(1);
    const life = odds.adds.find((r) => r.label === '+# to maximum Life')!;
    // bundled ring weights: life 1000 of 17200 at item level 1
    expect(life.p).toBeCloseTo(1000 / 17200, 10);
    const a = await t.call<ApplyView>('apply', state, { action: 'transmute' }, 4);
    const b = await t.call<ApplyView>('apply', state, { action: 'transmute' }, 4);
    expect(a).toEqual(b);
    expect(a.state!.rarity).toBe('magic');
    expect(a.message).toMatch(/^Orb of Transmutation: added /);
    const no = await t.call<ApplyView>('apply', state, { action: 'exalt' }, 4);
    expect(no).toMatchObject({ ok: false, reasons: ['Exalted Orb needs a rare item.'] });
  });

  it('pastes the clipboard item and stores the session', async () => {
    const t = fakeCtx();
    const r = await t.call<{ snapshot: Snapshot; name: string; unmatched: string[] }>('paste');
    expect(r.name).toBe('Grim Coil');
    expect(r.snapshot.view.mods).toHaveLength(4);
    expect(await t.call('session')).toEqual(EMPTY_SESSION);
    const session = { ...EMPTY_SESSION, history: [r.snapshot.state] };
    await t.call('saveSession', session);
    expect(await t.call('session')).toEqual(session);
    expect(t.emitted.at(-1)).toEqual(['session', session]);
  });

  it('reveals a desecrated mod from three offered options', async () => {
    const t = fakeCtx();
    const start: ItemState = {
      base: 'Iron Ring',
      itemLevel: 1,
      rarity: 'rare',
      mods: [{ modId: 'IncreasedLife1', affix: 'prefix', values: [10] }],
      corrupted: false,
      quality: 0,
    };
    const used = await t.call<ApplyView>('apply', start, { action: 'bone-preserved-collarbone' }, 2);
    expect(used.message).toContain('unrevealed desecrated');
    const r = await t.call<{ options: Array<{ modId: string }> }>('revealOptions', used.state, [], 3);
    expect(r.options).toHaveLength(3);
    const done = await t.call<ApplyView>('reveal', used.state, r.options[0]!.modId, 4);
    expect(done.message).toMatch(/^Well of Souls: revealed /);
    expect(done.state!.mods.some((m) => m.hidden)).toBe(false);
  });

  it('prices currency and omens from the economy and ranks next steps by expected cost', async () => {
    const t = fakeCtx();
    const p = await t.call<PriceInfo>('prices');
    expect(p.byId.exalt).toBeCloseTo(1 / 400, 12);
    expect(p.byId['sinistral-exaltation']).toBe(0.5);
    expect(p.byId.reveal).toBe(0);
    expect(p.byId.chaos).toBeNull();
    expect(p.rates).toEqual({ exalted: 400, chaos: 100 });

    const rare: ItemState = {
      base: 'Iron Ring',
      itemLevel: 1,
      rarity: 'rare',
      mods: [
        { modId: 'IncreasedLife1', affix: 'prefix', values: [10] },
        { modId: 'FireResist1', affix: 'suffix', values: [6] },
      ],
      corrupted: false,
      quality: 0,
    };
    const target = { family: craft.mod('Strength1')!.family, minLevel: 1 };
    const rows = await t.call<CalcRow[]>('calc', rare, [target]);
    const exalt = rows.find((r) => r.action === 'exalt' && r.omen === null)!;
    // 1000 of 17200 - 2000 open weight per exalt at 1/400 divine each: expected 15.2/400 divine
    expect(exalt.progress).toBeCloseTo(1000 / 15200, 10);
    expect(exalt.expected).toBeCloseTo(15.2 / 400, 10);
    expect(rows[0]).toBe(exalt);
    const sinistral = rows.find((r) => r.omen === 'sinistral-exaltation')!;
    expect(sinistral.progress).toBe(0);
  });

  it('simulates a plan with the settings run count and prices each used step', async () => {
    const t = fakeCtx();
    const normal: ItemState = {
      base: 'Iron Ring',
      itemLevel: 1,
      rarity: 'normal',
      mods: [],
      corrupted: false,
      quality: 0,
    };
    const target = { family: craft.mod('Strength1')!.family, minLevel: 1 };
    const v = await t.call<PlanView>('plan', normal, [{ action: 'transmute' }], [target], 9);
    expect(v.runs).toBe(2000);
    expect(Math.abs(v.success - 1000 / 17200)).toBeLessThan(0.02);
    expect(v.costPerRun).toBeCloseTo(1 / 4000, 12);
    expect(v.costPerSuccess).toBeCloseTo(1 / 4000 / v.success, 12);
  });

  it('still answers when prices cannot load', async () => {
    const t = fakeCtx(null, { pricesFail: true });
    const p = await t.call<PriceInfo>('prices');
    expect(p.error).toBe('offline');
    expect(p.rates).toBeNull();
  });
});

describe('hover hotkey', () => {
  it('copies once with the advanced copy and opens the odds panel with the item', async () => {
    const t = fakeCtx(itemText('rare-ring-advanced'));
    await t.press();
    expect(t.services.captureItem).toHaveBeenCalledTimes(1);
    expect(t.services.captureItem).toHaveBeenCalledWith({ advanced: true });
    const h = await t.call<Hovered>('hovered');
    expect(h).toMatchObject({ status: 'done', name: 'Grim Coil', unmatched: [] });
    expect(t.overlay.open).toHaveBeenCalledWith('odds', { id: h.id });
  });

  it('explains when nothing is under the cursor or the item cannot be crafted', async () => {
    const t = fakeCtx(null);
    await t.press();
    expect((await t.call<Hovered>('hovered')).error).toContain('No item under the cursor');
    const u = fakeCtx(
      'Item Class: Stackable Currency\nRarity: Currency\nExalted Orb\n--------\nStack Size: 1/20',
    );
    await u.press();
    expect((await u.call<Hovered>('hovered')).status).toBe('error');
  });
});
