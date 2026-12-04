import { describe, expect, it, vi } from 'vitest';
import { createEventBus, defaultsOf, type GameEvents, type SettingsValues } from '@divbelt/core';
import type { MainContext } from '@divbelt/plugin-api';
import { kvStore, openDb } from '@divbelt/storage';
import plugin, { readSettings, wire } from '../src/main/index';
import { categoryKey, manifest } from '../src/shared/manifest';
import type { Detail, ListResult, Overview, WatchView } from '../src/shared/types';
import { fakeHttp, LEAGUE } from './fixtures';

function setup(over: { settings?: SettingsValues; fail?: (url: string) => boolean } = {}) {
  const db = openDb(':memory:');
  const handlers = new Map<string, (...a: unknown[]) => unknown>();
  const hotkeys = new Map<string, () => void>();
  const emit = vi.fn();
  const overlay = { open: vi.fn(), close: vi.fn(), toggle: vi.fn(), isOpen: () => false };
  let settings: SettingsValues = {
    ...defaultsOf(manifest.settings!),
    [categoryKey('Fragments')]: false,
    [categoryKey('Essences')]: false,
    [categoryKey('Omens')]: false,
    ...over.settings,
  };
  const settingsFns: Array<(v: SettingsValues) => void> = [];
  const { http, urls } = fakeHttp({ fail: over.fail });
  const showAppPage = vi.fn();
  let t = Date.UTC(2026, 11, 2, 12);
  const ctx = {
    bus: createEventBus<GameEvents>(),
    store: kvStore(db, 'currency-flipping'),
    db,
    emit,
    overlay,
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    settings: {
      get: () => settings,
      onChange: (fn: (v: SettingsValues) => void) => (settingsFns.push(fn), () => {}),
    },
    services: {
      http,
      economy: { league: () => LEAGUE },
      icon: vi.fn(async (u: string) => `data:${u}`),
      showAppPage,
    },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => handlers.set(m, fn),
    hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => {}) },
  } as unknown as MainContext;
  const w = wire(ctx, {
    now: () => t,
    sleep: async (ms) => void (t += ms),
    tickMs: 0,
  });
  const call = <T>(m: string, ...a: unknown[]) => handlers.get(m)!(...a) as Promise<T>;
  return {
    ctx,
    w,
    call,
    emit,
    urls,
    overlay,
    hotkeys,
    showAppPage,
    advance: (ms: number) => (t += ms),
    setSettings: (s: SettingsValues) => {
      settings = { ...settings, ...s };
      settingsFns.forEach((f) => f(settings));
    },
  };
}

const details = (urls: string[]) => urls.filter((u) => u.includes('/details?'));

describe('currency flipping main', () => {
  it('reads settings with defaults and the hour floor on refresh', () => {
    const { ctx, setSettings } = setup();
    expect(readSettings(ctx)).toEqual({
      categories: ['Currency', 'Runes'],
      refreshMinutes: 60,
      minVolume: 1,
      costPct: 1,
    });
    setSettings({ refreshMinutes: '5', costPct: 99, minVolume: -1 });
    expect(readSettings(ctx)).toMatchObject({ refreshMinutes: 60, costPct: 50, minVolume: 0 });
  });

  it('serves an overview for the app league and its categories', async () => {
    const { call, urls } = setup();
    const o = await call<Overview>('overview');
    expect(o).toMatchObject({ league: LEAGUE, error: null, rates: { exalted: 468.5, chaos: 7.64 } });
    expect(o.categories).toEqual([
      { key: 'Currency', label: 'Currency' },
      { key: 'Runes', label: 'Runes' },
    ]);
    expect(urls).toHaveLength(2);
    expect(details(urls)).toEqual([]);
  });

  it('lists items from the overview without loading any markets', async () => {
    const { call, urls } = setup();
    const all = await call<ListResult>('list', { minLiquidity: 'any', sort: 'bogus' });
    expect(all.total).toBeGreaterThan(40);
    const r = await call<ListResult>('list', { category: 'all', search: '', sort: 'bogus' });
    expect(r.total).toBeLessThan(all.total);
    expect(r.rows.every((x) => x.liquidity !== 'thin')).toBe(true);
    expect(r.rows.every((x) => x.volume >= 1)).toBe(true);
    expect(r.unchecked).toBe(r.rows.length);
    expect(details(urls)).toEqual([]);
  });

  it('loads the markets of an opened item once and puts its spread in the list', async () => {
    const { call, urls, emit } = setup();
    const d = (await call<Detail>('detail', 'Currency:perfect-chaos-orb'))!;
    expect(d.pairs.map((p) => p.currency)).toEqual(['chaos', 'exalted', 'divine']);
    expect(d.row.flip!.net).toBeCloseTo(1.7626, 3);
    expect(d.inactive).toEqual([]);
    expect(emit).toHaveBeenCalledWith('prices');
    await call('detail', 'Currency:perfect-chaos-orb');
    expect(details(urls)).toHaveLength(1);
    expect(d.row.flip!.suspect).toBe(true);
    expect((await call<ListResult>('list', { minSpread: 100 })).rows).toEqual([]);
    const r = await call<ListResult>('list', { minSpread: 100, minLiquidity: 'any' });
    expect(r.rows.map((x) => x.key)).toEqual(['Currency:perfect-chaos-orb']);
    expect(await call('detail', 'Currency:nothing')).toBeNull();
  });

  it('checks a capped batch of unchecked items on request', async () => {
    const { call, urls, emit } = setup();
    const n = await call<number>('check', [
      'Currency:alch',
      'Currency:perfect-chaos-orb',
      'Runes:aldurs-legacy',
      'Currency:missing',
    ]);
    expect(n).toBe(3);
    expect(details(urls)).toHaveLength(3);
    expect(emit).toHaveBeenCalledWith('progress');
    expect(await call<number>('check', ['Currency:alch'])).toBe(0);
    const keys = Array.from({ length: 40 }, (_, i) => `Currency:x${i}`);
    expect(await call<number>('check', keys)).toBe(0);
  });

  it('keeps a watchlist with the spread now and since added', async () => {
    const { call, ctx, emit } = setup();
    expect(await call('watch-add', 'Currency:perfect-chaos-orb')).toBe(true);
    expect(await call('watch-add', 'Currency:missing')).toBe(false);
    expect(emit).toHaveBeenCalledWith('watch');
    const v = await call<WatchView>('watchlist');
    expect(v.rows).toHaveLength(1);
    expect(v.rows[0]).toMatchObject({ key: 'Currency:perfect-chaos-orb', netChange: 0, valueChange: 0 });
    expect(v.rows[0]!.net).toBeCloseTo(1.7626, 3);
    expect(ctx.store.get<unknown[]>('watchlist', [])).toHaveLength(1);
    const list = await call<ListResult>('list', { minLiquidity: 'any' });
    expect(list.rows.find((x) => x.key === 'Currency:perfect-chaos-orb')!.watched).toBe(true);
    await call('watch-remove', 'Currency:perfect-chaos-orb');
    expect((await call<WatchView>('watchlist')).rows).toEqual([]);
  });

  it('refreshes no faster than five minutes and updates old rates on the tick', async () => {
    const { call, urls, w, advance } = setup();
    await call('overview');
    await call('refresh');
    expect(urls).toHaveLength(2);
    advance(6 * 60_000);
    await call('refresh');
    expect(urls).toHaveLength(4);
    await w.tick();
    expect(urls).toHaveLength(4);
    advance(61 * 60_000);
    await w.tick();
    expect(urls).toHaveLength(6);
  });

  it('says plainly when rates cannot load', async () => {
    const { call } = setup({ fail: () => true });
    const o = await call<Overview>('overview');
    expect(o.fetchedAt).toBeNull();
    expect(o.error).toContain('Check your internet connection');
    expect(await call<ListResult>('list', {})).toEqual({ rows: [], total: 0, unchecked: 0 });
    expect((await call<WatchView>('watchlist')).rows).toEqual([]);
  });

  it('fetches only game CDN icons, toggles the panel and opens the page', async () => {
    const { call, hotkeys, overlay, showAppPage } = setup();
    expect(await call('icon', 'https://web.poecdn.com/a.png')).toBe('data:https://web.poecdn.com/a.png');
    expect(await call('icon', 'https://example.com/a.png')).toBeNull();
    hotkeys.get('toggle')!();
    expect(overlay.toggle).toHaveBeenCalledWith('watchlist');
    await call('open-page');
    expect(showAppPage).toHaveBeenCalledWith('tool:currency-flipping/currency-flipping');
    expect(plugin.manifest.id).toBe('currency-flipping');
  });
});
