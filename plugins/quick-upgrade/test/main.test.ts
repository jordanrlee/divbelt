import { describe, expect, it, vi } from 'vitest';
import type { BuildSnapshot } from '@divbelt/build';
import { createEventBus, type GameEvents } from '@divbelt/core';
import type { MainContext } from '@divbelt/plugin-api';
import { kvStore, openDb } from '@divbelt/storage';
import plugin from '../src/main/index';
import type { Choice, LastSearch, Profile, ProfilesInfo, Session } from '../src/shared/types';
import { builds, data, itemText } from './helpers';

// the balanced search for the rare body armour fixture, as the exact JSON text the trade site reads
const ARMOUR_QUERY =
  '{"query":{"status":{"option":"securable"},"stats":[{"type":"weight","value":{"min":83.1},"filters":[' +
  '{"id":"explicit.stat_3299347043","value":{"weight":0.25},"disabled":false},' +
  '{"id":"explicit.stat_4220027924","value":{"weight":0.45},"disabled":false},' +
  '{"id":"explicit.stat_3372524247","value":{"weight":0.45},"disabled":false},' +
  '{"id":"explicit.stat_1671376347","value":{"weight":0.45},"disabled":false}]}],' +
  '"filters":{"type_filters":{"filters":{"category":{"option":"armour.chest"},"rarity":{"option":"nonunique"}}}}},' +
  '"sort":{"price":"asc"}}';
const ARMOUR_URL = `https://www.pathofexile.com/trade2/search/poe2/Standard?q=${encodeURIComponent(ARMOUR_QUERY)}`;

function activate(capture: string | null, build: BuildSnapshot | null = null) {
  const methods = new Map<string, (...a: unknown[]) => unknown>();
  const hotkeys = new Map<string, () => void>();
  const bus = createEventBus<GameEvents>();
  const store = kvStore(openDb(':memory:'), 'quick-upgrade');
  let active = build;
  const ctx = {
    store,
    bus,
    log: { error: vi.fn() },
    emit: vi.fn(),
    settings: { get: () => ({ minPercent: 105, capLevel: true, status: 'securable' }) },
    hotkeys: { on: (id: string, fn: () => void) => void hotkeys.set(id, fn) },
    overlay: { open: vi.fn() },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => void methods.set(m, fn),
    services: {
      data: async () => data,
      economy: { league: () => 'Standard' },
      builds: { active: () => active },
      captureItem: vi.fn(async () => capture),
      openExternal: vi.fn(async () => undefined),
    },
  };
  void plugin.activate(ctx as unknown as MainContext);
  const call = <T>(m: string, ...a: unknown[]) => Promise.resolve(methods.get(m)!(...a)) as Promise<T>;
  const press = async () => {
    hotkeys.get('find')!();
    await vi.waitFor(() => expect(ctx.overlay.open).toHaveBeenCalled());
    return call<Session>('session');
  };
  const setBuild = (b: BuildSnapshot | null) => {
    active = b;
    bus.emit('build:changed', { at: 1, label: null });
  };
  return { ctx, call, press, store, setBuild };
}

describe('quick upgrade main', () => {
  it('copies the item once, opens the picker and shows the search before opening it', async () => {
    const { ctx, press } = activate(itemText('rare-body-armour'));
    const s = await press();
    expect(ctx.services.captureItem).toHaveBeenCalledOnce();
    expect(ctx.overlay.open).toHaveBeenCalledWith('picker', { id: 1 });
    expect(s).toMatchObject({ state: 'ready', choice: 'auto', item: { category: 'armour.chest' } });
    expect(s.query).toMatchObject({ profileName: 'Defence and tank', minimum: expect.any(Number) });
    expect(ctx.services.openExternal).not.toHaveBeenCalled();
  });

  it('opens the search in the browser once per confirm and remembers its link', async () => {
    const { ctx, call, press, store } = activate(itemText('rare-body-armour'));
    const s = await press();
    await call('choose', 'balanced');
    const done = await call<Session>('search', s.id);
    expect(done).toMatchObject({ state: 'done', result: { url: ARMOUR_URL } });
    expect(ctx.services.openExternal).toHaveBeenCalledOnce();
    expect(ctx.services.openExternal).toHaveBeenCalledWith(ARMOUR_URL);
    expect(store.get<LastSearch | null>('last', null)).toMatchObject({ url: ARMOUR_URL });
    expect(ctx.emit).toHaveBeenCalledWith('last', expect.objectContaining({ url: ARMOUR_URL }));
    await call('search', s.id);
    await call('choose', 'caster');
    expect(ctx.services.openExternal).toHaveBeenCalledOnce();
    expect(await call('last')).toMatchObject({ url: ARMOUR_URL });
    await call('open', ARMOUR_URL);
    expect(ctx.services.openExternal).toHaveBeenCalledTimes(2);
  });

  it('says when the browser cannot open and lets the user confirm again', async () => {
    const { ctx, call, press } = activate(itemText('rare-body-armour'));
    ctx.services.openExternal.mockRejectedValueOnce(new Error('no browser'));
    const s = await press();
    expect(await call<Session>('search', s.id)).toMatchObject({
      state: 'ready',
      openError: 'The browser could not be opened. See Logs for details.',
    });
    expect(await call<Session>('search', s.id)).toMatchObject({ state: 'done', openError: null });
  });

  it('explains a missing item and items it cannot search, without opening anything', async () => {
    const none = activate(null);
    expect(await none.press()).toMatchObject({ state: 'error', error: expect.stringContaining('No item') });
    const coin = activate(itemText('currency-divine'));
    expect((await coin.press()).error).toBe('Quick upgrade works on weapons, armour, jewellery and jewels.');
    expect(await coin.call<Session>('search', 1)).toMatchObject({ state: 'error' });
    expect(coin.ctx.services.openExternal).not.toHaveBeenCalled();
  });

  it('remembers the chosen profile for the next press', async () => {
    const { call, press, store } = activate(itemText('rare-body-armour'));
    await press();
    const s = await call<Session>('choose', 'caster');
    expect(s.query?.profileName).toBe('Caster');
    expect(store.get('choice', null)).toBe('caster');
    await call('choose', 'not-a-profile');
    expect(store.get('choice', null)).toBe('auto');
  });

  it('follows the active build: auto and level cap change when the build changes', async () => {
    const { call, press, setBuild, ctx } = activate(itemText('rare-body-armour'));
    expect((await press()).query?.maxLevel).toBeNull();
    expect(await call('build')).toBeNull();
    setBuild(builds['maxroll-4s7us0qb']!);
    expect(ctx.emit).toHaveBeenCalledWith('build');
    expect(await call('build')).toBe('Stormweaver, level 29');
    await vi.waitFor(async () => expect((await call<Session>('session')).query?.maxLevel).toBe(29));
    const s = await call<Session>('session');
    expect(s.query).toMatchObject({ profileName: 'Caster', reason: 'Frost Bomb is a spell' });
  });

  it('edits profiles through the store and refreshes the open search', async () => {
    const { call, press, ctx } = activate(itemText('rare-body-armour'));
    await press();
    await call('choose', 'balanced');
    const info = await call<ProfilesInfo>('profiles');
    const balanced = info.profiles[0]!;
    const life = balanced.stats.findIndex((s) => s.label === '+# to maximum Life');
    const edited: Profile = {
      ...balanced,
      stats: balanced.stats.map((s, i) => (i === life ? { ...s, weight: 1 } : s)),
    };
    await call('save-profile', edited);
    await vi.waitFor(async () =>
      expect(
        (await call<Session>('session')).query?.stats.find((s) => s.label === '+# to maximum Life')?.weight,
      ).toBe(1),
    );
    expect(ctx.emit).toHaveBeenCalledWith('profiles', expect.any(Array));
    const copyId = await call<string>('duplicate-profile', 'balanced');
    expect((await call<Choice[]>('choices')).some((c) => c.id === copyId)).toBe(true);
    await call('choose', copyId);
    await call('remove-profile', copyId);
    expect((await call<Session>('session')).choice).toBe('auto');
    await call('reset-profile', 'balanced');
    await call('reset-profiles');
    expect((await call<ProfilesInfo>('profiles')).profiles[0]!.stats[life]!.weight).toBe(0.25);
  });

  it('opens only trade site links', async () => {
    const { call, ctx } = activate(null);
    await call('open', 'https://example.com/x');
    await call('open', 'https://www.pathofexile.com/trade2/search/poe2/Standard/Q1');
    expect(ctx.services.openExternal).toHaveBeenCalledOnce();
  });
});
