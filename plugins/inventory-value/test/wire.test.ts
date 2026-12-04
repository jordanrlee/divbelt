import { describe, expect, it, vi } from 'vitest';
import type { BuildSnapshot } from '@divbelt/build';
import { createEventBus, type GameEvents, type SettingsValues } from '@divbelt/core';
import type { PriceIndex } from '@divbelt/economy';
import type { GggAccountApi, MainContext } from '@divbelt/plugin-api';
import { exportBackup, importBackup, kvStore, openDb, resetPluginTables, type Db } from '@divbelt/storage';
import { wire } from '../src/main/index';
import { MIGRATIONS, SnapshotStore } from '../src/main/snapshots';
import type {
  BuildGearView,
  LastAdd,
  ScanView,
  Snapshot,
  SnapshotSummary,
  StashView,
} from '../src/shared/types';
import { gearBuild, itemText, prices } from './helpers';

interface Opts {
  db?: Db;
  settings?: SettingsValues;
  prices?: () => Promise<PriceIndex>;
  capture?: () => Promise<string | null>;
  clipboard?: string;
  ggg?: Partial<GggAccountApi>;
  build?: BuildSnapshot | null;
}

const setup = (opts: Opts = {}) => {
  const db = opts.db ?? openDb(':memory:');
  db.migrate(MIGRATIONS);
  const handlers = new Map<string, (...a: unknown[]) => unknown>();
  const hotkeys = new Map<string, () => void>();
  const emit = vi.fn();
  const overlay = { open: vi.fn(), close: vi.fn(), toggle: vi.fn(), isOpen: () => false };
  const settings = { mergeStacks: true, openOnAdd: true, panelItems: 5, ...opts.settings };
  const captureItem = vi.fn(opts.capture ?? (async () => itemText('currency-divine')));
  const pricesFn = vi.fn(opts.prices ?? (async () => prices()));
  const showAppPage = vi.fn();
  let ids = 0;
  let t = 100;
  const bus = createEventBus<GameEvents>();
  const ggg: GggAccountApi = {
    status: () => ({ available: false, signedIn: false, account: null, scopes: [] }),
    signIn: async () => ggg.status(),
    signOut: async () => {},
    get: async () => {
      throw new Error('Sign in first.');
    },
    ...opts.ggg,
  };
  const ctx = {
    db,
    bus,
    store: kvStore(db, 'inventory-value'),
    emit,
    overlay,
    log: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
    settings: { get: () => settings, onChange: () => () => {} },
    services: {
      ggg,
      builds: { active: () => opts.build ?? null, setActive: vi.fn() },
      showAppPage,
      captureItem,
      clipboard: { readText: async () => opts.clipboard ?? '', writeText: async () => {} },
      economy: {
        prices: pricesFn,
        league: () => 'Test League',
        baseCurrency: () => 'auto',
        status: () => ({
          league: null,
          fetchedAt: null,
          stale: false,
          loading: false,
          error: null,
          failed: [],
        }),
      },
    },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => handlers.set(m, fn),
    hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => {}) },
  } as unknown as MainContext;
  wire(
    ctx,
    () => t,
    () => `id-${++ids}`,
  );
  const call = <T>(m: string, ...a: unknown[]) => Promise.resolve(handlers.get(m)!(...a) as T);
  const state = () => call<ScanView>('state');
  return {
    db,
    bus,
    call,
    state,
    hotkeys,
    emit,
    overlay,
    captureItem,
    pricesFn,
    showAppPage,
    setNow: (v: number) => void (t = v),
  };
};

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('adding items', () => {
  it('sends one copy per press, adds the item and opens the panel', async () => {
    const w = setup();
    w.hotkeys.get('add')!();
    await flush();
    expect(w.captureItem).toHaveBeenCalledTimes(1);
    const v = await w.state();
    expect(v.items).toHaveLength(1);
    expect(v).toMatchObject({ total: 1, count: 1, unpriced: 0, league: 'Test League' });
    expect(v.last).toMatchObject({ ok: true, message: 'Added Divine Orb.' });
    expect(w.overlay.open).toHaveBeenCalledWith('panel');
    expect(w.emit).toHaveBeenCalledWith('scan');
  });

  it('ignores a press while a copy runs, so one press never adds twice', async () => {
    let release: (t: string) => void = () => {};
    const w = setup({ capture: () => new Promise<string | null>((r) => (release = r)) });
    w.hotkeys.get('add')!();
    w.hotkeys.get('add')!();
    w.hotkeys.get('add')!();
    expect(w.captureItem).toHaveBeenCalledTimes(1);
    release(itemText('currency-divine'));
    await flush();
    expect((await w.state()).count).toBe(1);
    w.hotkeys.get('add')!();
    expect(w.captureItem).toHaveBeenCalledTimes(2);
  });

  it('takes the next press while the first item still waits for prices', async () => {
    let releasePrices: () => void = () => {};
    const gate = new Promise<void>((r) => (releasePrices = r));
    const texts = [itemText('currency-divine'), itemText('unique-helmet-corrupted')];
    const w = setup({
      capture: async () => texts.shift() ?? null,
      prices: async () => {
        await gate;
        return prices();
      },
    });
    w.hotkeys.get('add')!();
    await flush();
    w.hotkeys.get('add')!();
    await flush();
    expect(w.captureItem).toHaveBeenCalledTimes(2);
    releasePrices();
    await flush();
    expect((await w.state()).count).toBe(2);
  });

  it('says so when nothing is under the cursor and keeps the panel closed when the setting is off', async () => {
    const w = setup({ capture: async () => null, settings: { openOnAdd: false } });
    w.hotkeys.get('add')!();
    await flush();
    const v = await w.state();
    expect(v.items).toEqual([]);
    expect(v.last).toMatchObject({ ok: false, message: expect.stringMatching(/^No item under the cursor/) });
    expect(w.overlay.open).not.toHaveBeenCalled();
  });

  it('reports a failed copy without throwing', async () => {
    const w = setup({ capture: () => Promise.reject(new Error('boom')) });
    w.hotkeys.get('add')!();
    await flush();
    expect((await w.state()).last?.message).toMatch(/could not be copied/);
  });

  it('merges stacks of the same item, or keeps them apart when the setting is off', async () => {
    const on = setup();
    await on.call('add-text', itemText('rune'));
    on.setNow(200);
    await on.call('add-text', itemText('rune'));
    expect((await on.state()).items).toMatchObject([{ count: 6, addedAt: 200 }]);

    const off = setup({ settings: { mergeStacks: false } });
    await off.call('add-text', itemText('rune'));
    await off.call('add-text', itemText('rune'));
    expect((await off.state()).items).toHaveLength(2);
  });

  it('adds every item in pasted text and counts texts it cannot read', async () => {
    const w = setup();
    const text = [itemText('currency-divine'), itemText('rare-body-armour'), 'Item Class: Broken'].join('\n');
    const r = await w.call<LastAdd>('add-text', text);
    expect(r).toMatchObject({ ok: false, message: 'Added 2 items. 1 text could not be read.' });
    const v = await w.state();
    expect(v.items).toHaveLength(2);
    expect(v.unpriced).toBe(1);
    expect(await w.call<LastAdd>('add-text', 'hello')).toMatchObject({
      ok: false,
      message: 'That is not item text.',
    });
    expect(await w.call<LastAdd>('add-text', 'Item Class: Broken')).toMatchObject({
      ok: false,
      message: 'That is not an item.',
    });
  });

  it('marks a single unpriced item in the message', async () => {
    const w = setup();
    expect((await w.call<LastAdd>('add-text', itemText('magic-ring'))).message).toMatch(/, no price\.$/);
  });

  it('adds from the clipboard and says when it holds no item', async () => {
    const empty = setup({ clipboard: 'just words' });
    expect(await empty.call<LastAdd>('add-clipboard')).toMatchObject({ ok: false });
    const w = setup({ clipboard: itemText('omen') });
    expect(await w.call<LastAdd>('add-clipboard')).toMatchObject({ ok: true });
    expect((await w.state()).total).toBe(0.5);
  });
});

describe('editing the scan', () => {
  it('changes counts, removes rows and clears', async () => {
    const w = setup();
    await w.call('add-text', itemText('omen'));
    await w.call('add-text', itemText('currency-divine'));
    const [divine, omen] = (await w.state()).items;
    expect(await w.call('set-count', omen!.id, 4)).toBe(true);
    expect(await w.call('set-count', 'gone', 4)).toBe(false);
    expect((await w.state()).total).toBe(3);
    expect(await w.call('set-count', omen!.id, -2)).toBe(true);
    expect((await w.state()).total).toBe(1.5);
    expect(await w.call('remove', divine!.id)).toBe(true);
    expect(await w.call('remove', divine!.id)).toBe(false);
    expect((await w.state()).items.map((x) => x.baseType)).toEqual(['Omen of Whittling']);
    await w.call('clear');
    expect(await w.state()).toMatchObject({ items: [], total: 0, last: null });
  });

  it('keeps the scan across a restart', async () => {
    const db = openDb(':memory:');
    const first = setup({ db });
    await first.call('add-text', itemText('pinnacle-key'));
    const second = setup({ db });
    expect((await second.state()).items).toMatchObject([{ baseType: 'Ancient Crisis Fragment', count: 2 }]);
  });

  it('toggles the panel from the hotkey and the page', async () => {
    const w = setup();
    w.hotkeys.get('toggle')!();
    await w.call('toggle-panel');
    expect(w.overlay.toggle).toHaveBeenCalledTimes(2);
  });
});

describe('prices', () => {
  it('reprices every row when new prices arrive', async () => {
    let p = prices();
    const w = setup({ prices: async () => p });
    await w.call('add-text', itemText('currency-divine'));
    expect((await w.state()).total).toBe(1);
    p = prices({
      fetchedAt: 2_000,
      entries: prices().snapshot.entries.map((e) => (e.name === 'Divine Orb' ? { ...e, value: 2 } : e)),
    });
    expect((await w.state()).total).toBe(2);
  });

  it('keeps items unpriced and says why when prices cannot load', async () => {
    const w = setup({ prices: () => Promise.reject(new Error('offline')) });
    const r = await w.call<LastAdd>('add-text', itemText('currency-divine'));
    expect(r.ok).toBe(true);
    const v = await w.state();
    expect(v).toMatchObject({ total: 0, unpriced: 1, prices: { fetchedAt: null, error: 'offline' } });
  });

  it('refreshes on request and survives a failed refresh', async () => {
    const w = setup();
    await w.call('refresh-prices');
    expect(w.pricesFn).toHaveBeenCalledWith({ refresh: true });
    w.pricesFn.mockRejectedValueOnce(new Error('down'));
    await w.call('refresh-prices');
    expect(w.emit).toHaveBeenCalledWith('scan');
  });
});

describe('snapshots', () => {
  it('saves the scan with its total and lists snapshots newest first', async () => {
    const w = setup();
    expect(await w.call('save-snapshot')).toBeNull();
    await w.call('add-text', itemText('currency-divine'));
    await w.call('add-text', itemText('magic-ring'));
    w.setNow(500);
    const first = await w.call<SnapshotSummary>('save-snapshot');
    expect(first).toMatchObject({
      takenAt: 500,
      league: 'Test League',
      total: 1,
      rows: 2,
      count: 2,
      unpriced: 1,
    });
    expect(first.rates).toEqual({ exalted: 400, chaos: 20 });
    w.setNow(900);
    await w.call('add-text', itemText('currency-divine'));
    await w.call('save-snapshot');
    const list = await w.call<SnapshotSummary[]>('snapshots', 'Test League');
    expect(list.map((s) => s.total)).toEqual([2, 1]);
    expect(await w.call<SnapshotSummary[]>('snapshots', 'Other')).toEqual([]);
    expect(await w.call<SnapshotSummary[]>('snapshots')).toHaveLength(2);
    const detail = await w.call<Snapshot>('snapshot', first.id);
    expect(detail.items.map((x) => x.rarity)).toEqual(['magic', 'currency']);
    expect(w.emit).toHaveBeenCalledWith('snapshots');
  });

  it('lists leagues with the current one first when it has no snapshots', async () => {
    const db = openDb(':memory:');
    db.migrate(MIGRATIONS);
    new SnapshotStore(db).add({
      id: 'old',
      takenAt: 1,
      league: 'Old League',
      rates: { exalted: 1, chaos: 1 },
      items: [],
    });
    const w = setup({ db });
    expect(await w.call('leagues')).toEqual(['Test League', 'Old League']);
  });

  it('deletes snapshots', async () => {
    const w = setup();
    await w.call('add-text', itemText('currency-divine'));
    const s = await w.call<SnapshotSummary>('save-snapshot');
    expect(await w.call('delete-snapshot', s.id)).toBe(true);
    expect(await w.call('delete-snapshot', s.id)).toBe(false);
    expect(await w.call('snapshot', s.id)).toBeNull();
  });
});

describe('SnapshotStore', () => {
  it('reads broken item text as no items and goes through backup and restore', () => {
    const db = openDb(':memory:');
    db.migrate(MIGRATIONS);
    const store = new SnapshotStore(db);
    store.add({ id: 'a', takenAt: 1, league: 'L', rates: { exalted: 400, chaos: 20 }, items: [] });
    db.run("UPDATE inventory_value_snapshots SET items = 'nope', rates = 'nope'");
    expect(store.get('a')).toMatchObject({ items: [], rates: { exalted: 0, chaos: 0 } });
    const backup = exportBackup(db);
    resetPluginTables(db);
    expect(store.list()).toEqual([]);
    importBackup(db, backup);
    expect(store.list().map((s) => s.id)).toEqual(['a']);
    expect(store.leagues()).toEqual(['L']);
  });
});

describe('stash tabs', () => {
  const signedIn = { available: true, signedIn: true, account: 'Tester#1234', scopes: ['account:stashes'] };
  const list = {
    stashes: [
      { id: 'a1', name: 'Currency', type: 'CurrencyStash' },
      { id: 'f1', name: 'Maps', type: 'Folder', children: [{ id: 'c1', name: 'Tier 15', type: 'MapStash' }] },
    ],
  };
  const tab = (items: unknown[]) => ({ stash: { id: 'x', items } });
  const paths: string[] = [];
  const get = async (path: string): Promise<unknown> => {
    paths.push(path);
    if (path === '/stash/poe2/Test%20League') return list;
    if (path === '/stash/poe2/Test%20League/a1')
      return tab([
        { typeLine: 'Divine Orb', baseType: 'Divine Orb', frameType: 5, stackSize: 7 },
        { typeLine: 'Divine Orb', baseType: 'Divine Orb', frameType: 5, stackSize: 3 },
        { name: 'Crown of Thorns', typeLine: 'Crude Helm', baseType: 'Crude Helm', frameType: 3 },
      ]);
    if (path === '/stash/poe2/Test%20League/f1/c1')
      return tab([{ typeLine: 'Waystone (Tier 15)', baseType: 'Waystone (Tier 15)', frameType: 0 }]);
    throw new Error('Not found');
  };

  it('says sign-in is off when the app has no client id', async () => {
    const w = setup();
    expect(await w.call<StashView>('stash')).toMatchObject({ available: false, signedIn: false, tabs: [] });
  });

  it('lists tabs, folders included, and adds the picked tabs priced and merged', async () => {
    paths.length = 0;
    const w = setup({ ggg: { status: () => signedIn, get: get as GggAccountApi['get'] } });
    const v = await w.call<StashView>('stash-tabs');
    expect(v.tabs.map((t) => t.name)).toEqual(['Currency', 'Maps / Tier 15']);
    const r = await w.call<LastAdd>('add-stash-tabs', ['a1', 'c1']);
    expect(r).toMatchObject({ ok: true, message: 'Added 4 items from 2 tabs.' });
    expect(paths).toContain('/stash/poe2/Test%20League/f1/c1');
    const s = await w.state();
    const divine = s.items.find((i) => i.baseType === 'Divine Orb')!;
    expect([divine.count, divine.unit]).toEqual([10, 1]);
    expect(s.items.find((i) => i.name === 'Crown of Thorns')?.unit).toBe(0.1);
    expect(s.items.find((i) => i.baseType === 'Waystone (Tier 15)')?.unit).toBe(0.01);
  });

  it('reports tabs that fail and refuses an empty pick', async () => {
    const w = setup({ ggg: { status: () => signedIn, get: get as GggAccountApi['get'] } });
    await w.call('stash-tabs');
    expect(await w.call<LastAdd>('add-stash-tabs', [])).toMatchObject({
      ok: false,
      message: 'Pick at least one tab.',
    });
    const failing = setup({
      ggg: {
        status: () => signedIn,
        get: (async (p: string) =>
          p.endsWith('League') ? list : Promise.reject(new Error('boom'))) as GggAccountApi['get'],
      },
    });
    await failing.call('stash-tabs');
    expect(await failing.call<LastAdd>('add-stash-tabs', ['a1'])).toMatchObject({
      ok: false,
      message: 'Added 0 items from 0 tabs. 1 tab could not be read.',
    });
  });

  it('shows the sign-in error and forgets tabs on sign-out', async () => {
    let on = true;
    const w = setup({
      ggg: {
        status: () => (on ? signedIn : { ...signedIn, signedIn: false, account: null }),
        get: get as GggAccountApi['get'],
        signIn: async () => {
          throw new Error('The sign-in was cancelled.');
        },
      },
    });
    await w.call('stash-tabs');
    expect((await w.call<StashView>('stash-sign-in')).error).toBe('The sign-in was cancelled.');
    on = false;
    w.bus.emit('account:changed', { at: 1, signedIn: false });
    on = true;
    expect((await w.call<StashView>('stash')).tabs).toEqual([]);
  });
});

describe('build gear', () => {
  it('says there is no build and opens the import page', async () => {
    const s = setup();
    expect(await s.call<BuildGearView>('build-gear')).toEqual({
      build: null,
      rows: [],
      total: 0,
      priced: 0,
      inScan: false,
    });
    expect(await s.call<LastAdd>('add-build-gear')).toMatchObject({
      ok: false,
      message: 'Import a build first.',
    });
    await s.call('open-build-import');
    expect(s.showAppPage).toHaveBeenCalledWith('tool:build-import/import');
  });

  it('values the active build and adds its gear to the scan once', async () => {
    const s = setup({ build: gearBuild() });
    const v = await s.call<BuildGearView>('build-gear');
    expect(v.build).toEqual({
      title: 'Gearchar, Titan (Warrior), level 90',
      source: 'Path of Building',
      league: 'Test League',
    });
    expect(v.total).toBeCloseTo(0.4 + 0.02 * 2, 6);
    expect(v.priced).toBe(2);
    expect(v.inScan).toBe(false);

    expect(await s.call<LastAdd>('add-build-gear')).toMatchObject({
      ok: true,
      message: 'Added 5 rows of build gear.',
    });
    const st = await s.state();
    expect(st.items).toHaveLength(5);
    expect(st.total).toBeCloseTo(0.44, 6);
    expect((await s.call<BuildGearView>('build-gear')).inScan).toBe(true);
    expect(await s.call<LastAdd>('add-build-gear')).toMatchObject({
      ok: false,
      message: 'The gear of this build is in the scan already.',
    });
    expect(s.emit).toHaveBeenCalledWith('gear');
  });

  it('tells the page when the build or the prices change', () => {
    const s = setup();
    s.emit.mockClear();
    s.bus.emit('build:changed', { at: 1, label: null });
    s.bus.emit('economy:updated', { league: 'x', at: 1 });
    expect(s.emit.mock.calls.filter((c) => c[0] === 'gear')).toHaveLength(2);
  });
});
