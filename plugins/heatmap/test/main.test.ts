import type { BuildSnapshot } from '@divbelt/build';
import { createEventBus, type GameEvents } from '@divbelt/core';
import { HttpClient } from '@divbelt/net';
import type { MainContext } from '@divbelt/plugin-api';
import type { KvStore } from '@divbelt/storage';
import { describe, expect, it, vi } from 'vitest';
import plugin from '../src/main/index';
import type { HeatmapState, Outcome } from '../src/shared/types';

function memoryStore(): KvStore {
  const m = new Map<string, string>();
  return {
    get: <T>(key: string, fallback: T): T => (m.has(key) ? (JSON.parse(m.get(key)!) as T) : fallback),
    set: (key, value) => void m.set(key, JSON.stringify(value)),
    delete: (key) => void m.delete(key),
    keys: () => [...m.keys()].sort(),
    entries: () => [...m.entries()].map(([k, v]) => [k, JSON.parse(v)] as [string, unknown]),
    clear: () => m.clear(),
  };
}

const index = {
  buildLeagues: [
    { name: 'Runes of Aldur', url: 'runesofaldur' },
    { name: 'HC Runes of Aldur', url: 'runesofaldurhc' },
  ],
};

function activate(respond: () => Response = () => Response.json(index), league = 'Runes of Aldur') {
  const methods = new Map<string, (...a: unknown[]) => unknown>();
  const hotkeys = new Map<string, () => void>();
  const bus = createEventBus<GameEvents>();
  const urls: string[] = [];
  let active: Partial<BuildSnapshot> | null = null;
  const ctx = {
    store: memoryStore(),
    bus,
    log: { warn: vi.fn(), error: vi.fn() },
    emit: vi.fn(),
    hotkeys: { on: (id: string, fn: () => void) => void hotkeys.set(id, fn) },
    overlay: { toggle: vi.fn() },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => void methods.set(m, fn),
    services: {
      http: new HttpClient({
        fetch: async (u: string) => {
          urls.push(u);
          return respond();
        },
        retries: 0,
        sleep: async () => {},
      }),
      economy: { league: () => league },
      builds: { active: () => active },
      openExternal: vi.fn(async () => undefined),
    },
  };
  void plugin.activate(ctx as unknown as MainContext);
  const call = <T>(m: string, ...a: unknown[]) => Promise.resolve(methods.get(m)!(...a)) as Promise<T>;
  const setActive = (b: Partial<BuildSnapshot> | null) => (active = b);
  return { ctx, hotkeys, urls, call, bus, setActive };
}

describe('heatmap main', () => {
  it('toggles the picker panel from its hotkey', () => {
    const { hotkeys, ctx } = activate();
    hotkeys.get('panel')!();
    expect(ctx.overlay.toggle).toHaveBeenCalledWith('picker');
  });

  it('starts on Warrior in the app league and loads the poe.ninja leagues once', async () => {
    const { call, urls } = activate();
    const st = await call<HeatmapState>('state');
    expect(st).toEqual({
      picks: { className: 'Warrior', ascendancy: '', league: '' },
      appLeague: 'Runes of Aldur',
      leagues: [
        { name: 'Runes of Aldur', slug: 'runesofaldur' },
        { name: 'HC Runes of Aldur', slug: 'runesofaldurhc' },
      ],
      active: null,
    });
    await call('state');
    expect(urls).toEqual(['https://poe.ninja/poe2/api/data/index-state']);
  });

  it('remembers valid picks and refuses others', async () => {
    const { call, ctx } = activate();
    expect(
      await call('save', { className: 'Witch', ascendancy: 'Lich', league: 'HC Runes of Aldur' }),
    ).toEqual({
      ok: true,
      value: null,
    });
    expect(ctx.emit).toHaveBeenCalledWith('changed');
    expect((await call<HeatmapState>('state')).picks).toEqual({
      className: 'Witch',
      ascendancy: 'Lich',
      league: 'HC Runes of Aldur',
    });
    expect(
      (await call<Outcome<null>>('save', { className: 'Witch', ascendancy: 'Titan', league: '' })).ok,
    ).toBe(false);
    expect((await call<Outcome<null>>('save', 'nope')).ok).toBe(false);
  });

  it('opens the picked class in the picked league with its listed slug', async () => {
    const { call, ctx } = activate();
    await call('save', { className: 'Witch', ascendancy: 'Blood Mage', league: 'HC Runes of Aldur' });
    expect(await call('open')).toEqual({
      ok: true,
      value: 'https://poe.ninja/poe2/builds/runesofaldurhc?class=Blood+Mage&heatmap=true',
    });
    expect(ctx.services.openExternal).toHaveBeenCalledWith(
      'https://poe.ninja/poe2/builds/runesofaldurhc?class=Blood+Mage&heatmap=true',
    );
  });

  it('opens the app league by default, also when poe.ninja is down', async () => {
    const { call, ctx, urls } = activate(() => new Response('down', { status: 503 }));
    expect((await call<Outcome<string>>('open')).ok).toBe(true);
    expect(ctx.services.openExternal).toHaveBeenCalledWith(
      'https://poe.ninja/poe2/builds/runesofaldur?class=Warrior&heatmap=true',
    );
    expect(urls).toHaveLength(1);
    expect(ctx.log.warn).toHaveBeenCalled();
  });

  it('asks for a league when there is none', async () => {
    const { call, ctx } = activate(undefined, '');
    expect(await call('open')).toEqual({ ok: false, error: 'Pick a league first.' });
    expect(ctx.services.openExternal).not.toHaveBeenCalled();
  });

  it('opens the class of the active build', async () => {
    const { call, ctx, setActive } = activate();
    expect(await call('open-active')).toEqual({
      ok: false,
      error: 'Import a build first, then its class opens here.',
    });
    setActive({ character: 'Testchar', className: 'Ranger', ascendancy: 'Deadeye', level: 80 });
    expect((await call<HeatmapState>('state')).active).toEqual({
      className: 'Ranger',
      ascendancy: 'Deadeye',
      character: 'Testchar',
      level: 80,
    });
    await call('open-active');
    expect(ctx.services.openExternal).toHaveBeenLastCalledWith(
      'https://poe.ninja/poe2/builds/runesofaldur?class=Deadeye&heatmap=true',
    );
    setActive({ character: 'Testchar', className: 'Titan', ascendancy: '', level: 80 });
    await call('open-active');
    expect(ctx.services.openExternal).toHaveBeenLastCalledWith(
      'https://poe.ninja/poe2/builds/runesofaldur?class=Titan&heatmap=true',
    );
  });

  it('tells the UI when the active build or the app settings change', () => {
    const { bus, ctx } = activate();
    bus.emit('build:changed', { at: 1, label: null });
    bus.emit('settings:changed', { key: 'league' });
    expect(ctx.emit).toHaveBeenCalledTimes(2);
  });
});
