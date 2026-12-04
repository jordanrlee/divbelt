import { describe, expect, it, vi } from 'vitest';
import type { BuildSnapshot } from '@divbelt/build';
import { createEventBus, type GameEvents } from '@divbelt/core';
import type { GameData } from '@divbelt/data';
import { PriceIndex, type PriceEntry } from '@divbelt/economy';
import type { MainContext } from '@divbelt/plugin-api';
import { kvStore, openDb } from '@divbelt/storage';
import { wire } from '../src/main/index';
import type { InstillingSource } from '../src/main/source';
import type { InstillingState, Notable } from '../src/shared/types';
import { parseTree, type PassiveTree } from '@divbelt/tree';
import type { FinderResult, NotablePlace } from '../src/shared/types';
import gggJson from './fixtures/ggg-tree.json';
import { fixtureSnapshot, keysByShort } from './helpers';

const gggTree = parseTree(gggJson);

const snap = fixtureSnapshot('7');
const k = keysByShort(snap);
const paragon = snap.notables.find((n) => n.name === 'Paragon')!;
const chrono = snap.notables.find((n) => n.name === 'Chronomancy')!;

const entry = (name: string, value: number): PriceEntry => ({
  id: name,
  name,
  baseType: null,
  category: 'Delirium',
  group: 'Delirium',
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
    entries: [
      entry('Diluted Liquid Ire', 0.01),
      entry('Liquid Envy', 0.05),
      entry('Potent Liquid Melancholy', 2),
    ],
    failed: [],
  });

function setup(
  opts: {
    source?: InstillingSource;
    prices?: () => Promise<PriceIndex>;
    db?: ReturnType<typeof openDb>;
    useBench?: boolean;
    now?: () => number;
    build?: () => BuildSnapshot | null;
    tree?: () => Promise<{ tree: PassiveTree }>;
  } = {},
) {
  const db = opts.db ?? openDb(':memory:');
  const bus = createEventBus<GameEvents>();
  const handlers = new Map<string, (...a: unknown[]) => unknown>();
  const hotkeys = new Map<string, () => void>();
  const emit = vi.fn();
  const overlay = { open: vi.fn(), close: vi.fn(), toggle: vi.fn(), isOpen: () => false };
  const source = opts.source ?? { load: vi.fn(async () => snap) };
  const settings = { useBench: opts.useBench ?? true };
  const onChange: Array<() => void> = [];
  const ctx = {
    bus,
    store: kvStore(db, 'instilling'),
    emit,
    overlay,
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    settings: { get: () => settings, onChange: (fn: () => void) => (onChange.push(fn), () => {}) },
    paths: { userData: '', cache: '' },
    services: {
      builds: { active: () => opts.build?.() ?? null, setActive: vi.fn() },
      passiveTree: { load: vi.fn(opts.tree ?? (async () => ({ tree: gggTree }))) },
      data: vi.fn(async () => ({ version: '7' }) as GameData),
      icon: vi.fn(async (art: string) => `data:image/png;base64,${art.length}`),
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
  const state = async () => {
    call('state');
    await ready();
    await new Promise((r) => setTimeout(r, 0));
    return call<InstillingState>('state');
  };
  return { db, bus, call, state, ready, hotkeys, overlay, emit, ctx, source, settings, onChange };
}

describe('instilling main', () => {
  it('loads lazily and serves emotions with icons and prices', async () => {
    const { call, state, source, ctx } = setup();
    expect(source.load).not.toHaveBeenCalled();
    expect(call<InstillingState>('state').problem).toBe('Game data is loading.');
    const s = await state();
    expect(source.load).toHaveBeenCalledWith({ version: '7' });
    expect(s.problem).toBeNull();
    expect(s.version).toBe('7');
    expect(s.emotions).toHaveLength(13);
    const ire = s.emotions[0]!;
    expect(ire.icon).toMatch(/^data:image/);
    expect(ire.price).toEqual({ amount: '1', unit: 'exalted', value: 1 });
    expect(s.emotions.find((e) => e.short === 'Guilt')!.price).toBeNull();
    expect(s.prices).toEqual({ league: 'Test league', fetchedAt: 5, problem: null });
    expect(ctx.services.icon).toHaveBeenCalledTimes(13);
  });

  it('stores owned counts and values them', async () => {
    const { call, state } = setup();
    await state();
    call('set-owned', k.Ire, 12.9);
    call('set-owned', k.Envy, 2);
    call('set-owned', k.Guilt, 4);
    call('set-owned', 'NotAnEmotion', 4);
    let s = call<InstillingState>('state');
    expect(s.emotions.find((e) => e.key === k.Ire)!.owned).toBe(12);
    // Guilt has no price, so the value covers Ire and Envy only
    expect(s.ownedValue).toMatchObject({ amount: '22', unit: 'exalted' });
    call('set-owned', k.Ire, 0);
    call('clear-owned');
    s = call<InstillingState>('state');
    expect(s.emotions.every((e) => e.owned === 0)).toBe(true);
    expect(s.ownedValue).toMatchObject({ amount: '0' });
  });

  it('saves, checks, edits and removes recipes and reports what each needs', async () => {
    const { call, state } = setup();
    await state();
    expect(call('save-recipe', { notable: paragon.hash, emotions: [k.Ire, k.Ire, k.Envy] })).toEqual({
      problem: null,
    });
    expect(call('save-recipe', { notable: chrono.hash, emotions: [k.Envy, k.Ire, k.Ire] })).toEqual({
      problem: 'These emotions already give Paragon.',
    });
    expect(call('save-recipe', { notable: chrono.hash, emotions: [k.Melancholy, k.Fear, k.Fear] })).toEqual({
      problem: null,
    });
    call('set-owned', k.Ire, 2);
    call('set-owned', k.Envy, 1);
    let s = call<InstillingState>('state');
    expect(s.recipes.map((r) => [r.name, r.status])).toEqual([
      ['Paragon', 'ready'],
      ['Chronomancy', 'missing'],
    ]);
    const para = s.recipes[0]!;
    expect(para.lines).toEqual(paragon.lines);
    expect(para.cost).toMatchObject({ amount: '7', unit: 'exalted' });
    const ch = s.recipes[1]!;
    expect(ch.missing).toEqual([
      { key: k.Fear, count: 2 },
      { key: k.Melancholy, count: 1 },
    ]);
    expect(ch.cost).toBeNull();

    call('save-recipe', { id: para.id, notable: paragon.hash, emotions: [k.Ire, k.Ire, k.Melancholy] });
    s = call<InstillingState>('state');
    const edited = s.recipes.find((r) => r.id === para.id)!;
    expect(edited.missing).toEqual([{ key: k.Melancholy, count: 1 }]);
    expect(edited.missingCost).toEqual({ amount: '2', unit: 'divine', value: 2 });
    call('remove-recipe', para.id);
    expect(call<InstillingState>('state').recipes.map((r) => r.name)).toEqual(['Chronomancy']);
  });

  it('counts bench upgrades only when the setting is on', async () => {
    const { call, state, settings, onChange, emit } = setup();
    await state();
    call('save-recipe', { notable: paragon.hash, emotions: [k.Guilt, k.Ire, k.Ire] });
    call('set-owned', k.Ire, 5);
    expect(call<InstillingState>('state').recipes[0]).toMatchObject({ status: 'upgrade', upgrades: 1 });
    settings.useBench = false;
    onChange.forEach((fn) => fn());
    expect(emit).toHaveBeenCalledWith('changed');
    expect(call<InstillingState>('state').recipes[0]).toMatchObject({ status: 'missing' });
    expect(call<InstillingState>('state').useBench).toBe(false);
  });

  it('marks the recipe of the active build anointment and follows build changes', async () => {
    let build: BuildSnapshot | null = null;
    const { call, state, bus, emit } = setup({ build: () => build });
    await state();
    call('save-recipe', { notable: paragon.hash, emotions: [k.Ire, k.Ire, k.Envy] });
    call('save-recipe', { notable: chrono.hash, emotions: [k.Fear, k.Fear, k.Melancholy] });
    let s = call<InstillingState>('state');
    expect(s.buildAnointments).toEqual([]);
    expect(s.recipes.every((r) => !r.onBuild)).toBe(true);
    build = {
      source: 'pob',
      origin: 'Pasted code',
      character: '',
      className: 'Witch',
      ascendancy: '',
      level: 1,
      stats: {},
      equipment: {
        amulet: {
          rarity: 'Rare',
          name: 'A',
          base: 'Jade Amulet',
          itemLevel: null,
          quality: null,
          levelReq: null,
          properties: [],
          implicits: [],
          explicits: [],
          enchants: ['Allocates Paragon'],
          runes: [],
          socketed: [],
          corrupted: false,
          raw: '',
        },
      },
      tree: null,
      skills: [],
      notes: '',
      importedAt: 1,
    };
    emit.mockClear();
    bus.emit('build:changed', { at: 1, label: 'x' });
    expect(emit).toHaveBeenCalledWith('changed');
    s = call<InstillingState>('state');
    expect(s.buildAnointments).toEqual(['Paragon']);
    expect(s.recipes.map((r) => [r.name, r.onBuild])).toEqual(
      expect.arrayContaining([
        ['Paragon', true],
        ['Chronomancy', false],
      ]),
    );
  });

  it('keeps recipes across a restart and marks notables that left the game data', async () => {
    const first = setup();
    await first.state();
    first.call('save-recipe', { notable: paragon.hash, emotions: [k.Ire, k.Ire, k.Ire] });
    const smaller = { ...snap, notables: snap.notables.filter((n) => n.hash !== paragon.hash) };
    const again = setup({ db: first.db, source: { load: vi.fn(async () => smaller) } });
    const s = await again.state();
    expect(s.recipes[0]).toMatchObject({ name: 'Paragon', stale: true, lines: [] });
  });

  it('reports missing game data and tries again on the next request', async () => {
    let fail = true;
    const load = vi.fn(async () => {
      if (fail) throw new Error('offline');
      return snap;
    });
    let clock = 0;
    const { call, state } = setup({ source: { load }, now: () => clock });
    const s = await state();
    expect(s.problem).toMatch(/Game data could not be loaded/);
    expect(call('save-recipe', { notable: paragon.hash, emotions: [k.Ire, k.Ire, k.Ire] })).toEqual({
      problem: s.problem,
    });
    fail = false;
    // requests within a minute of the failure do not load again
    expect((await state()).problem).toMatch(/Game data could not be loaded/);
    expect(load).toHaveBeenCalledTimes(1);
    clock += 60_000;
    expect((await state()).problem).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('says when prices are not available and reloads them on economy updates', async () => {
    let fail = true;
    const prices = vi.fn(async () => {
      if (fail) throw new Error('no league');
      return priceIndex();
    });
    const { bus, state, ready, call } = setup({ prices });
    let s = await state();
    expect(s.prices.problem).toMatch(/Prices are not available/);
    expect(s.emotions[0]!.price).toBeNull();
    fail = false;
    bus.emit('economy:updated', { league: 'Test league', at: 1 });
    await ready();
    s = call<InstillingState>('state');
    expect(s.prices.problem).toBeNull();
    expect(s.emotions[0]!.price).not.toBeNull();
    await call('refresh-prices');
    expect(prices).toHaveBeenLastCalledWith({ refresh: true });
  });

  it('reloads game data when the host data changes', async () => {
    const { bus, state, ready, source } = setup();
    await state();
    bus.emit('data:updated', { version: '8', at: 1 });
    await ready();
    expect(source.load).toHaveBeenCalledTimes(2);
  });

  it('serves the notables for the recipe picker', async () => {
    const { call, state } = setup();
    await state();
    expect(call<Notable[]>('notables').map((n) => n.name)).toContain('Paragon');
  });

  it('toggles the panel from the hotkey and the page', () => {
    const { call, hotkeys, overlay } = setup();
    hotkeys.get('toggle')!();
    call('toggle-panel');
    expect(overlay.toggle).toHaveBeenCalledTimes(2);
    expect(overlay.toggle).toHaveBeenCalledWith('panel');
  });
});

describe('instilling notable finder', () => {
  const pricedIsolation = async () =>
    new PriceIndex({
      league: 'Test league',
      fetchedAt: 5,
      rates: { exalted: 100, chaos: 20 },
      entries: [entry('Diluted Liquid Ire', 0.01), entry('Concentrated Liquid Isolation', 1.5)],
      failed: [],
    });
  const witch = (nodes: number[]): BuildSnapshot => ({
    source: 'pob',
    origin: 'Pasted code',
    character: 'Hexa',
    className: 'Witch',
    ascendancy: 'Blood Mage',
    level: 90,
    stats: {},
    equipment: {},
    tree: { version: '0_4', classId: 1, ascendancyId: 1, nodes },
    skills: [],
    notes: '',
    importedAt: 1,
  });

  it('finds Tribal Fury by name and by stat text with its recipe and total cost', async () => {
    const { call, state, ready, ctx } = setup({ prices: pricedIsolation });
    expect(call<FinderResult>('find', 'Tribal Fury')).toMatchObject({ loading: true, hits: [] });
    await state();
    await ready();
    for (const q of ['Tribal Fury', 'strikes deal SPLASH damage']) {
      const r = call<FinderResult>('find', q);
      expect(r.problem).toBeNull();
      const fury = r.hits[0]!;
      expect(fury).toMatchObject({ hash: 750, name: 'Tribal Fury', lines: ['Strikes deal Splash Damage'] });
      expect(fury.recipe!.map((p) => [p.key, p.name])).toEqual([
        [k.Isolation, 'Concentrated Liquid Isolation'],
        [k.Ire, 'Diluted Liquid Ire'],
        [k.Isolation, 'Concentrated Liquid Isolation'],
      ]);
      expect(fury.recipe!.map((p) => p.price?.unit)).toEqual(['divine', 'exalted', 'divine']);
      expect(fury.recipe![0]!.icon).toMatch(/^data:image/);
      expect(fury.total!.unit).toBe('divine');
      expect(fury.total!.value).toBeCloseTo(3.01);
    }
    expect(call<FinderResult>('find', '').hits).toEqual([]);
    expect(call<FinderResult>('find', 42).hits).toEqual([]);
    expect(ctx.services.passiveTree.load).toHaveBeenCalledTimes(1);
  });

  it('has no total when a recipe emotion has no price', async () => {
    const { call, state, ready } = setup();
    await state();
    call('find', 'fury');
    await ready();
    const fury = call<FinderResult>('find', 'Tribal Fury').hits[0]!;
    expect(fury.recipe![1]!.price).not.toBeNull();
    expect(fury.total).toBeNull();
  });

  it('shows where a notable sits and how far the active build is', async () => {
    let build: BuildSnapshot | null = null;
    const { call, state, ready } = setup({ build: () => build });
    await state();
    call('find', 'fury');
    await ready();
    let place = call<NotablePlace>('place', 750);
    expect(place.reach).toEqual({ kind: 'none' });
    expect(place.view.nodes.find((n) => n.id === 750)!.state).toBe('target');
    const near = gggTree.nodes.get(750)!.links[0]!;
    const start = gggTree.nodes.get(near)!.links.find((id) => id !== 750)!;
    build = witch([start]);
    place = call<NotablePlace>('place', 750);
    expect(place.reach).toEqual({ kind: 'path', build: 'Hexa', points: 2 });
    expect(place.view.nodes.find((n) => n.id === near)!.state).toBe('path');
    expect(place.view.nodes.find((n) => n.id === start)!.state).toBe('allocated');
    build = witch([start, near, 750]);
    expect(call<NotablePlace>('place', 750).reach).toEqual({ kind: 'allocated', build: 'Hexa' });
    build = witch([999_999]);
    expect(call<NotablePlace>('place', 750).reach).toEqual({ kind: 'unreachable', build: 'Hexa' });
    expect(call('place', 1)).toBeNull();
    expect(call('place', 'x')).toBeNull();
  });

  it('marks the notable the active build anoints', async () => {
    const build = { ...witch([]), equipment: { amulet: { enchants: ['Allocates Tribal Fury'] } } };
    const { call, state, ready } = setup({ build: () => build as unknown as BuildSnapshot });
    await state();
    call('find', 'fury');
    await ready();
    expect(call<FinderResult>('find', 'Tribal Fury').hits[0]!.onBuild).toBe(true);
  });

  it('says when the passive tree cannot load and tries again a minute later', async () => {
    let t = 0;
    let fail = true;
    const tree = vi.fn(async () => {
      if (fail) throw new Error('offline');
      return { tree: gggTree };
    });
    const { call, state, ready } = setup({ tree, now: () => t });
    await state();
    call('find', 'fury');
    await ready();
    expect(call<FinderResult>('find', 'fury').problem).toMatch(/passive tree could not be loaded/);
    expect(tree).toHaveBeenCalledTimes(1);
    fail = false;
    t = 61_000;
    call('find', 'fury');
    await ready();
    expect(call<FinderResult>('find', 'fury')).toMatchObject({ problem: null, loading: false });
    expect(tree).toHaveBeenCalledTimes(2);
  });
});
