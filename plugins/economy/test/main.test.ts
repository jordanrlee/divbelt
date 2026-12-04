import { toolSink } from '@divbelt/plugin-api/testing';
import { describe, expect, it, vi } from 'vitest';
import { createEventBus, defaultsOf, type GameEvents, type SettingsValues } from '@divbelt/core';
import type { EconomySnapshot, EconomyStatus } from '@divbelt/economy';
import type { MainContext } from '@divbelt/plugin-api';
import { kvStore, openDb } from '@divbelt/storage';
import { MIGRATIONS } from '../src/main/history-store';
import plugin, { wire } from '../src/main/index';
import type { EconomySource } from '../src/main/source';
import { DAY_MS, dayOf } from '../src/shared/history';
import { manifest } from '../src/shared/manifest';
import type { Detail, ListResult, Overview, TotalsView } from '../src/shared/types';
import { FETCHED_AT, snapshot } from './fixtures';

function setup(over: { settings?: SettingsValues; fail?: boolean; now?: number } = {}) {
  const db = openDb(':memory:');
  db.migrate(MIGRATIONS);
  const handlers = new Map<string, (...a: unknown[]) => unknown>();
  const tools = toolSink();
  const hotkeys = new Map<string, () => void>();
  const emit = vi.fn();
  const overlay = { open: vi.fn(), close: vi.fn(), toggle: vi.fn(), isOpen: () => false };
  let settings: SettingsValues = { ...defaultsOf(manifest.settings!), ...over.settings };
  const settingsFns: Array<(v: SettingsValues) => void> = [];
  const icon = vi.fn(async (url: string) => `data:${url}`);
  const ctx = {
    bus: createEventBus<GameEvents>(),
    store: kvStore(db, 'economy'),
    db,
    emit,
    overlay,
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    settings: {
      get: () => settings,
      onChange: (fn: (v: SettingsValues) => void) => (settingsFns.push(fn), () => {}),
    },
    services: { icon },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => handlers.set(m, fn),
    tool: tools.tool,
    hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => {}) },
  } as unknown as MainContext;

  let snap: EconomySnapshot = snapshot();
  let status: EconomyStatus = {
    league: 'Test League',
    fetchedAt: FETCHED_AT,
    stale: false,
    loading: false,
    error: null,
    failed: [],
  };
  const source: EconomySource = {
    league: () => 'Test League',
    baseCurrency: () => 'exalted',
    snapshot: vi.fn(async () => {
      if (over.fail) throw new Error('offline');
      return snap;
    }),
    status: () => status,
    history: async () => [{ day: dayOf(FETCHED_AT) - 5, value: 0.9 }],
  };
  const now = over.now ?? FETCHED_AT + 60_000;
  const w = wire(ctx, { source, now: () => now, watchMs: 0 });
  const call = <T>(m: string, ...a: unknown[]) => handlers.get(m)!(...a) as Promise<T>;
  return {
    tools,
    bus: ctx.bus,
    db,
    w,
    call,
    emit,
    overlay,
    hotkeys,
    icon,
    source,
    setSnap: (s: EconomySnapshot) => (snap = s),
    setStatus: (s: Partial<EconomyStatus>) => (status = { ...status, ...s }),
    setSettings: (s: SettingsValues) => {
      settings = { ...settings, ...s };
      settingsFns.forEach((f) => f(settings));
    },
  };
}

describe('economy main', () => {
  it('serves an overview with the resolved unit, groups and saved view', async () => {
    const { call } = setup();
    const o = await call<Overview>('overview');
    expect(o).toMatchObject({
      league: 'Test League',
      unit: 'exalted',
      fetchedAt: FETCHED_AT,
      stale: false,
      error: null,
      view: { group: 'Currency', sort: 'value', range: '7' },
    });
    expect(o.groups.map((g) => g.key)).toEqual(['Currency', 'Runes', 'Omens', 'Uniques']);
    await call('set-view', { group: 'Omens', sort: 'bogus' });
    expect((await call<Overview>('overview')).view).toEqual({ group: 'Omens', sort: 'value', range: '7' });
  });

  it('loads new prices as soon as the host says they arrived', async () => {
    const { bus, call, source, setStatus } = setup();
    await call('overview');
    const calls = vi.mocked(source.snapshot).mock.calls.length;
    setStatus({ fetchedAt: FETCHED_AT + 1000 });
    bus.emit('economy:updated', { league: 'Test League', at: FETCHED_AT + 1000 });
    await vi.waitFor(() => expect(vi.mocked(source.snapshot).mock.calls.length).toBeGreaterThan(calls));
  });

  it('uses the tool unit over the app unit when one is set', async () => {
    const { call } = setup({ settings: { unit: 'chaos' } });
    expect((await call<Overview>('overview')).unit).toBe('chaos');
  });

  it('marks old prices as stale', async () => {
    const { call } = setup({ now: FETCHED_AT + 2 * 3_600_000 });
    expect((await call<Overview>('overview')).stale).toBe(true);
  });

  it('says plainly when no prices can be loaded and keeps the totals usable', async () => {
    const { call } = setup({ fail: true });
    const o = await call<Overview>('overview');
    expect(o.fetchedAt).toBeNull();
    expect(o.error).toContain('Check your internet connection');
    expect(await call<ListResult>('list', { group: 'Currency', search: '', sort: 'value' })).toEqual({
      rows: [],
      total: 0,
    });
    expect((await call<TotalsView>('totals')).rows).toEqual([]);
    expect(await call('currencies')).toEqual([]);
  });

  it('lists entries with the unique listing threshold from settings', async () => {
    const { call, setSettings } = setup();
    const q = { group: 'Uniques', search: '', sort: 'value' };
    expect((await call<ListResult>('list', q)).total).toBe(2);
    setSettings({ minListings: 0 });
    expect((await call<ListResult>('list', q)).total).toBe(3);
    expect((await call<ListResult>('list', { ...q, sort: 'nope', search: 7 })).total).toBe(3);
  });

  it('gives Claude prices by search or group, and the history of one entry', async () => {
    const { tools } = setup();
    expect(tools.names()).toEqual(['history', 'prices']);
    const top = await tools.call<{
      league: string;
      groups: Array<{ group: string }>;
      rows: Array<{ key: string; group: string }>;
    }>('prices');
    expect(top.league).toBe('Test League');
    expect(top.rows.length).toBeGreaterThan(0);
    expect(top.rows.every((r) => r.group === 'Currency')).toBe(true);
    expect(top.groups.map((g) => g.group)).toContain('Uniques');
    const uniques = await tools.call<{ total: number }>('prices', { group: 'Uniques' });
    expect(uniques.total).toBe(2);
    const key = top.rows[0]!.key;
    const h = await tools.call<{ key: string; points: Array<{ date: string; divine: number }> }>('history', {
      key,
      range: '7',
    });
    expect(h.key).toBe(key);
    expect(h.points.at(-1)!.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await expect(tools.call('history', { key: 'nope' })).rejects.toThrow(
      'There is no price for "nope". Take a key from economy_prices.',
    );
  });

  it('records one point a day per item and prunes old days', async () => {
    const { call, w, setSnap, setSettings } = setup();
    await call('overview');
    expect(w.history.count()).toBe(9);
    setSnap(snapshot({ fetchedAt: FETCHED_AT + 1000, entries: snapshot().entries.slice(0, 1) }));
    await call('overview');
    expect(w.history.count()).toBe(9);
    expect(w.history.points('Test League', 'x:divine')).toEqual([{ day: dayOf(FETCHED_AT), value: 1 }]);
    w.history.record('Test League', dayOf(FETCHED_AT) - 200, [{ key: 'x:divine', value: 2 }]);
    setSettings({ historyDays: 30 });
    expect(w.history.points('Test League', 'x:divine')).toHaveLength(1);
  });

  it('records nothing when local history is off', async () => {
    const { call, w } = setup({ settings: { recordHistory: false } });
    await call('overview');
    expect(w.history.count()).toBe(0);
  });

  it('merges source history, local history and the current price for the chart', async () => {
    const { call, w } = setup();
    const today = dayOf(FETCHED_AT);
    w.history.record('Test League', today - 40, [{ key: 'x:divine', value: 0.8 }]);
    w.history.record('Test League', today - 5, [{ key: 'x:divine', value: 0.95 }]);
    const week = await call<Detail>('detail', 'x:divine', '7');
    expect(week.row.name).toBe('Divine Orb');
    expect(week.points).toEqual([
      { day: today - 5, value: 0.95 },
      { day: today, value: 1 },
    ]);
    const all = await call<Detail>('detail', 'x:divine', 'all');
    expect(all.points.map((p) => p.day)).toEqual([today - 40, today - 5, today]);
    expect(await call('detail', 'x:missing', '7')).toBeNull();
  });

  it('keeps a priced totals list and tells the UI when it changes', async () => {
    const { call, emit } = setup();
    expect(await call('totals-add', 'x:divine', 2)).toBe(true);
    expect(await call('totals-add', 'u:572', 5)).toBe(true);
    expect(await call('totals-add', 'x:nothing', 1)).toBe(false);
    await call('totals-set', 'x:divine', 3);
    let t = await call<TotalsView>('totals');
    expect(t.rows.map((r) => [r.key, r.qty])).toEqual([
      ['x:divine', 3],
      ['u:572', 5],
    ]);
    expect(t.total).toBeCloseTo(4);
    expect(emit).toHaveBeenCalledWith('totals');
    await call('totals-remove', 'u:572');
    expect((await call<TotalsView>('totals')).rows).toHaveLength(1);
    await call('totals-clear');
    t = await call<TotalsView>('totals');
    expect(t.rows).toEqual([]);
  });

  it('lists exchange currencies for the converter, most valuable first', async () => {
    const { call } = setup();
    const list = await call<Array<{ key: string }>>('currencies');
    expect(list.map((c) => c.key)).toEqual(['x:divine', 'x:chaos', 'x:regal', 'x:exalted']);
  });

  it('refreshes on request and picks up new prices from the watch', async () => {
    const { call, w, emit, source, setSnap, setStatus } = setup();
    await call('refresh');
    expect(source.snapshot).toHaveBeenLastCalledWith({ refresh: true });
    emit.mockClear();
    await w.tick();
    expect(emit).toHaveBeenCalledWith('status');
    expect(emit).not.toHaveBeenCalledWith('prices');
    setStatus({ loading: true });
    await w.tick();
    const later = FETCHED_AT + DAY_MS;
    setSnap(snapshot({ fetchedAt: later }));
    setStatus({ loading: false, fetchedAt: later });
    emit.mockClear();
    await w.tick();
    expect(emit).toHaveBeenCalledWith('prices');
    expect(w.history.points('Test League', 'x:divine').map((p) => p.day)).toEqual([
      dayOf(FETCHED_AT),
      dayOf(later),
    ]);
  });

  it('fetches only game CDN icons, and the hotkey toggles the panel', async () => {
    const { call, icon, hotkeys, overlay } = setup();
    expect(await call('icon', 'https://web.poecdn.com/a.png')).toBe('data:https://web.poecdn.com/a.png');
    expect(await call('icon', 'https://example.com/a.png')).toBeNull();
    expect(icon).toHaveBeenCalledOnce();
    hotkeys.get('toggle')!();
    expect(overlay.toggle).toHaveBeenCalledWith('panel');
  });

  it('exports the manifest and migrations', () => {
    expect(plugin.manifest.id).toBe('economy');
    expect(plugin.migrations?.[0]?.id).toBe('economy/001_history');
  });
});
