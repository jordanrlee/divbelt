import { describe, expect, it, vi } from 'vitest';
import { HttpClient } from '@divbelt/net';
import type { MainContext } from '@divbelt/plugin-api';
import plugin from '../src/main/index';
import type { CharacterState, Outcome } from '../src/shared/types';
import { memoryStore } from './memory-store';

const raw = [
  { name: 'Big', level: 95, className: 'Titan', league: 'Runes of Aldur', leagueUrl: 'runesofaldur' },
  { name: 'Spark', level: 70, className: 'Stormweaver', league: 'Standard', leagueUrl: 'standard' },
];

function activate(accountTag = 'Name#1234', respond: () => Response = () => Response.json(raw)) {
  const methods = new Map<string, (...a: unknown[]) => unknown>();
  const hotkeys = new Map<string, () => void>();
  const settingsListeners: Array<(v: unknown) => void> = [];
  const urls: string[] = [];
  const values = { accountTag };
  const ctx = {
    store: memoryStore(),
    log: { error: vi.fn() },
    emit: vi.fn(),
    settings: {
      get: () => values,
      onChange: (fn: (v: unknown) => void) => {
        settingsListeners.push(fn);
        return () => undefined;
      },
    },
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
      economy: { league: () => 'Runes of Aldur' },
      openExternal: vi.fn(async () => undefined),
      showAppPage: vi.fn(),
    },
  };
  void plugin.activate(ctx as unknown as MainContext);
  const call = <T>(m: string, ...a: unknown[]) => Promise.resolve(methods.get(m)!(...a)) as Promise<T>;
  const changeSettings = (tag: string) => {
    values.accountTag = tag;
    settingsListeners.forEach((f) => f(values));
  };
  return { ctx, hotkeys, urls, call, changeSettings };
}

describe('ascendancy picker main', () => {
  it('toggles the picker panel from its hotkey', () => {
    const { hotkeys, ctx } = activate();
    hotkeys.get('picker')!();
    expect(ctx.overlay.toggle).toHaveBeenCalledWith('picker');
  });

  it('does not fetch without an account tag', async () => {
    const { call, urls } = activate('');
    expect(await call<CharacterState>('characters')).toEqual({
      account: '',
      league: 'Runes of Aldur',
      fetchedAt: null,
      characters: [],
      error: null,
    });
    expect(urls).toEqual([]);
  });

  it('fetches once, serves the cache, and refetches on refresh', async () => {
    const { call, urls, ctx } = activate();
    const [a, b] = await Promise.all([
      call<CharacterState>('characters'),
      call<CharacterState>('characters'),
    ]);
    expect(urls).toEqual(['https://poe.ninja/poe2/api/profile/characters/Name-1234/0']);
    expect(a.characters.map((c) => c.name)).toEqual(['Big', 'Spark']);
    expect(a.fetchedAt).toEqual(expect.any(Number));
    expect(b).toEqual(a);
    expect(ctx.emit).toHaveBeenCalledWith('changed');

    await call('characters');
    expect(urls).toHaveLength(1);
    await call('characters', { refresh: true });
    expect(urls).toHaveLength(2);
  });

  it('shows character errors as text and keeps the cached list', async () => {
    let fail = false;
    const { call, ctx } = activate('Name#1234', () =>
      fail ? new Response('nope', { status: 404 }) : Response.json(raw),
    );
    await call('characters');
    fail = true;
    const out = await call<CharacterState>('characters', { refresh: true });
    expect(out.error).toContain('The profile may be private.');
    expect(out.characters).toHaveLength(2);
    expect(ctx.log.error).not.toHaveBeenCalled();
  });

  it('explains a bad account tag', async () => {
    const { call, urls } = activate('not a tag');
    expect((await call<CharacterState>('characters')).error).toBe('Enter an account tag such as Name#1234.');
    expect(urls).toEqual([]);
  });

  it('tells the UI when the settings change', () => {
    const { changeSettings, ctx } = activate();
    changeSettings('Other#1234');
    expect(ctx.emit).toHaveBeenCalledWith('changed');
  });

  it('opens the builds page of an ascendancy in the app league', async () => {
    const { call, ctx } = activate();
    expect(await call<Outcome<null>>('open-builds', 'Blood Mage')).toEqual({ ok: true, value: null });
    expect(ctx.services.openExternal).toHaveBeenCalledWith(
      'https://poe.ninja/poe2/builds/runesofaldur?class=Blood%20Mage',
    );
  });

  it('refuses names that are not ascendancies', async () => {
    const { call, ctx } = activate();
    for (const bad of ['Witch', 'https://evil.com', 42])
      expect((await call<Outcome<null>>('open-builds', bad)).ok).toBe(false);
    expect(ctx.services.openExternal).not.toHaveBeenCalled();
  });

  it('opens the Characters page', async () => {
    const { call, ctx } = activate();
    await call('open-page');
    expect(ctx.services.showAppPage).toHaveBeenCalledWith('tool:ascendancy-picker/characters');
  });
});
