import type { BuildSnapshot } from '@divbelt/build';
import { createEventBus, type GameEvents } from '@divbelt/core';
import { HttpClient } from '@divbelt/net';
import type { GggAccountApi, GggAccountStatus, MainContext } from '@divbelt/plugin-api';
import { readFileSync } from 'node:fs';
import { parseTree, type PassiveTree } from '@divbelt/tree';
import { describe, expect, it, vi } from 'vitest';
import plugin from '../src/main/index';
import type { BuildView, GggView, ImportState, NinjaView, Outcome, PassivesState } from '../src/shared/types';
import { characterJson, characterList, memoryStore } from './fixtures';

/** A GGG account service whose answers the test controls. */
function fakeGgg(available = true) {
  const st: GggAccountStatus = { available, signedIn: false, account: null, scopes: [] };
  const answers = new Map<string, () => unknown>([
    ['/character/poe2', () => characterList()],
    ['/character/poe2/Testchar', () => characterJson()],
  ]);
  const paths: string[] = [];
  const api: GggAccountApi & { st: GggAccountStatus } = {
    st,
    status: () => ({ ...st }),
    signIn: vi.fn(async () => {
      if (!st.available) throw new Error('not set up');
      st.signedIn = true;
      st.account = 'Tester#1234';
      return { ...st };
    }),
    signOut: vi.fn(async () => {
      st.signedIn = false;
      st.account = null;
    }),
    get: async <T>(path: string): Promise<T> => {
      paths.push(path);
      if (!st.signedIn) throw new Error('Sign in first.');
      const answer = answers.get(path);
      if (!answer) throw new Error('HTTP 404');
      return answer() as T;
    },
  };
  return { api, answers, paths };
}

const witchTree = () =>
  parseTree(
    JSON.parse(
      readFileSync(new URL('../../../packages/tree/test/fixtures/tree-witch.json', import.meta.url), 'utf8'),
    ),
  );
const pobCode = (id: string) =>
  readFileSync(new URL(`../../../packages/build/test/fixtures/maxroll-${id}.txt`, import.meta.url), 'utf8');

const ninjaRaw = [
  { name: 'Big', level: 95, className: 'Titan', league: 'Runes of Aldur', leagueUrl: 'runesofaldur' },
  { name: 'Spark', level: 70, className: 'Stormweaver', league: 'Standard', leagueUrl: 'standard' },
];

function activate(
  opts: {
    available?: boolean;
    tag?: string;
    ninja?: () => Response;
    /** poe.ninja's Path of Building export; a Stormweaver code by default. */
    exported?: () => Response;
    clipboard?: string;
    tree?: PassiveTree | null;
  } = {},
) {
  const methods = new Map<string, (...a: unknown[]) => unknown>();
  const bus = createEventBus<GameEvents>();
  const ggg = fakeGgg(opts.available ?? true);
  const urls: string[] = [];
  let active: BuildSnapshot | null = null;
  const settingsListeners: Array<() => void> = [];
  const ctx = {
    store: memoryStore(),
    bus,
    log: { error: vi.fn(), warn: vi.fn() },
    emit: vi.fn(),
    settings: {
      get: () => ({ accountTag: opts.tag ?? '' }),
      onChange: (fn: () => void) => void settingsListeners.push(fn),
    },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => void methods.set(m, fn),
    services: {
      ggg: ggg.api,
      builds: {
        active: () => active,
        setActive: vi.fn((b: BuildSnapshot | null) => {
          active = b;
        }),
      },
      http: new HttpClient({
        fetch: async (u: string) => {
          urls.push(u);
          if (u.includes('/pob/raw/')) return (opts.exported ?? (() => new Response(pobCode('4s7us0qb'))))();
          return (opts.ninja ?? (() => Response.json(ninjaRaw)))();
        },
        retries: 0,
        sleep: async () => {},
      }),
      openExternal: vi.fn(async () => undefined),
      showAppPage: vi.fn(),
      clipboard: { readText: vi.fn(async () => opts.clipboard ?? '') },
      passiveTree: {
        load: vi.fn(async () => {
          if (opts.tree === null) throw new Error('offline');
          return { tree: opts.tree ?? witchTree(), stale: null };
        }),
      },
    },
  };
  void plugin.activate(ctx as unknown as MainContext);
  const call = <T>(m: string, ...a: unknown[]) => Promise.resolve(methods.get(m)!(...a)) as Promise<T>;
  return { ctx, ggg, call, urls, bus, settingsListeners };
}

describe('Path of Exile account', () => {
  it('shows sign-in as unavailable and refuses to sign in', async () => {
    const { call, ggg } = activate({ available: false });
    expect(await call<GggView>('ggg')).toEqual({
      available: false,
      signedIn: false,
      account: null,
      loaded: false,
      characters: [],
      error: null,
    });
    expect(await call<Outcome<null>>('ggg-sign-in')).toEqual({
      ok: false,
      error: 'Path of Exile sign-in is not set up in this build.',
    });
    expect(ggg.api.signIn).not.toHaveBeenCalled();
    expect(ggg.paths).toEqual([]);
  });

  it('does not load characters while signed out', async () => {
    const { call, ggg } = activate();
    const v = await call<GggView>('ggg');
    expect(v).toMatchObject({ available: true, signedIn: false, loaded: false });
    expect(ggg.paths).toEqual([]);
    expect((await call<Outcome<BuildView>>('ggg-import', 'Testchar')).ok).toBe(false);
  });

  it('signs in, lists the characters and signs out', async () => {
    const { call, ggg, ctx } = activate();
    expect(await call<Outcome<null>>('ggg-sign-in')).toEqual({ ok: true, value: null });
    expect(ctx.emit).toHaveBeenCalledWith('ggg');
    const v = await call<GggView>('ggg');
    expect(v).toMatchObject({ signedIn: true, account: 'Tester#1234', loaded: true, error: null });
    expect(v.characters.map((c) => [c.name, c.ascendancy || c.className])).toEqual([
      ['Testchar', 'Titan'],
      ['Lowchar', 'Witch'],
    ]);
    await call('ggg');
    expect(ggg.paths).toEqual(['/character/poe2']);
    await call('ggg', { refresh: true });
    expect(ggg.paths).toHaveLength(2);

    await call('ggg-sign-out');
    expect(ggg.api.signOut).toHaveBeenCalled();
    expect(await call<GggView>('ggg')).toMatchObject({ signedIn: false, account: null, characters: [] });
  });

  it('reports a sign-in that does not finish', async () => {
    const { call, ggg, ctx } = activate();
    vi.mocked(ggg.api.signIn).mockRejectedValueOnce(new Error('closed'));
    expect(await call<Outcome<null>>('ggg-sign-in')).toEqual({
      ok: false,
      error: 'Sign-in did not finish. Try again.',
    });
    expect(ctx.log.warn).toHaveBeenCalled();
  });

  it('imports a character and makes it the active build', async () => {
    const { call, ggg, ctx } = activate();
    await call('ggg-sign-in');
    const out = await call<Outcome<BuildView>>('ggg-import', 'Testchar');
    expect(ggg.paths).toContain('/character/poe2/Testchar');
    expect(out.ok && out.value).toMatchObject({
      character: 'Testchar',
      className: 'Warrior',
      ascendancy: 'Titan',
      origin: 'Path of Exile account',
    });
    expect(ctx.services.builds.setActive).toHaveBeenCalledWith(
      expect.objectContaining({ character: 'Testchar', ascendancy: 'Titan' }),
    );
    const st = await call<ImportState>('state');
    expect(st.active?.character).toBe('Testchar');
    expect(st.history.map((h) => [h.character, h.active])).toEqual([['Testchar', true]]);
  });

  it('turns list and import errors into plain text', async () => {
    const { call, ggg } = activate();
    await call('ggg-sign-in');
    ggg.answers.set('/character/poe2', () => {
      throw new Error('HTTP 503');
    });
    expect((await call<GggView>('ggg')).error).toBe(
      'Path of Exile did not return your characters. Try again in a moment.',
    );
    ggg.answers.set('/character/poe2', () => ({ nope: true }));
    expect((await call<GggView>('ggg', { refresh: true })).error).toBe(
      'Path of Exile returned a character list this tool cannot read.',
    );
    expect(await call<Outcome<BuildView>>('ggg-import', 'Missing')).toEqual({
      ok: false,
      error: 'Path of Exile did not return this character. Try again in a moment.',
    });
    ggg.answers.set('/character/poe2/Odd', () => ({ character: { level: 3 } }));
    expect(await call<Outcome<BuildView>>('ggg-import', 'Odd')).toEqual({
      ok: false,
      error: 'The JSON has no character in it.',
    });
    expect((await call<Outcome<BuildView>>('ggg-import', 42)).ok).toBe(false);
  });

  it('forgets the list and tells the UI when the account changes', async () => {
    const { call, ggg, ctx, bus } = activate();
    await call('ggg-sign-in');
    await call('ggg');
    ctx.emit.mockClear();
    bus.emit('account:changed', { at: 1, signedIn: true });
    expect(ctx.emit).toHaveBeenCalledWith('ggg');
    await call('ggg');
    expect(ggg.paths).toEqual(['/character/poe2', '/character/poe2']);
  });
});

describe('character JSON', () => {
  it('imports pasted JSON with or without the wrapper', async () => {
    const { call, ctx } = activate();
    const out = await call<Outcome<BuildView>>('paste', JSON.stringify(characterJson()));
    expect(out.ok && out.value.items.map((i) => i.slot)).toEqual([
      'weapon1',
      'helmet',
      'bodyArmour',
      'flask2',
    ]);
    const bare = await call<Outcome<BuildView>>('paste', JSON.stringify(characterJson('Other').character));
    expect(bare.ok && bare.value.character).toBe('Other');
    expect(ctx.services.builds.setActive).toHaveBeenCalledTimes(2);
    expect((await call<ImportState>('state')).history.map((h) => h.character)).toEqual(['Other', 'Testchar']);
  });

  it('explains text that is not a character', async () => {
    const { call, ctx } = activate();
    expect(await call('paste', '')).toEqual({
      ok: false,
      error: 'Paste a Path of Building code, a build link or character JSON first.',
    });
    expect(await call('paste', '{oops')).toEqual({ ok: false, error: 'This is not character JSON.' });
    expect(await call('paste', `{${'x'.repeat(5_000_001)}`)).toEqual({
      ok: false,
      error: 'This text is too long to be one character.',
    });
    expect(ctx.services.builds.setActive).not.toHaveBeenCalled();
  });
});

describe('Path of Building codes and links', () => {
  it('imports a pasted code, makes it active and shows everything it holds', async () => {
    const { call, ctx } = activate();
    const out = await call<Outcome<BuildView>>('paste', pobCode('c75wj0yu'));
    expect(out.ok && out.value).toMatchObject({ source: 'pob', ascendancy: 'Blood Mage', level: 95 });
    expect(ctx.services.builds.setActive).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'pob', className: 'Witch' }),
    );
    const a = (await call<ImportState>('state')).active!;
    expect(a.items.map((i) => i.slot)).not.toContain('charm1');
    expect(a.flasks.map((i) => i.slot)).toEqual(['charm1']);
    expect(a.items.find((i) => i.slot === 'gloves')).toMatchObject({
      name: "Atziri's Acuity",
      socketed: ['Soul Core of Azcapa'],
    });
    expect(a.jewels.map((j) => j.name)).toEqual([
      'Kraken Breath',
      'Bramble Heart',
      'Rapture Cut',
      'Controlled Metamorphosis',
      'Fulgent Ornament',
      'Blight Hope',
    ]);
    expect(a.anointments).toEqual(['Preemptive Strike']);
    expect(a.skills.find((s) => s.name.includes('Spark'))?.supports).toEqual([
      'Brutality',
      'Acceleration',
      'Chain',
    ]);
    expect(a.skills.find((s) => s.granted === 'passive')?.name).toBe('Life Remnants');
    expect(a.stats.find((s) => s.key === 'Life')).toMatchObject({ value: '1,930', tone: null });
    expect(a.stats.find((s) => s.key === 'FireResist')?.tone).toBe('good');
    expect(a.allocated).toBe(128);
  });

  it('imports from the clipboard and explains a poe.ninja account link', async () => {
    const { call } = activate({ clipboard: pobCode('ix9r0wd9') });
    expect((await call<Outcome<BuildView>>('paste-clipboard')).ok).toBe(true);
    expect(await call('paste', 'https://poe.ninja/poe2/profile/Some-1234')).toEqual({
      ok: false,
      error:
        'This poe.ninja page is an account, not a character. Open one character on poe.ninja and paste its link.',
    });
    expect((await call<Outcome<BuildView>>('paste', 'hello there')).ok).toBe(false);
  });

  it('names a pasted code after the poe.ninja character opened just before', async () => {
    const { call } = activate({ tag: 'Tester#1234' });
    await call('ninja');
    await call('open-ninja', 'Spark');
    // a Blood Mage is not the opened Stormweaver
    expect((await call<ImportState>('state')).active).toBeNull();
    const witch = await call<Outcome<BuildView>>('paste', pobCode('c75wj0yu'));
    expect(witch.ok && witch.value.character).toBe('');
    const storm = await call<Outcome<BuildView>>('paste', pobCode('4s7us0qb'));
    expect(storm.ok && storm.value).toMatchObject({
      character: 'Spark',
      origin: 'https://poe.ninja/poe2/builds/standard/character/Tester-1234/Spark',
    });
    expect((await call<ImportState>('state')).active?.league).toBe('Standard');
  });

  it('names the allocated passives from the shared tree, and says when it cannot', async () => {
    const { call } = activate();
    expect(await call<PassivesState>('passives')).toEqual({ passives: null, error: null });
    await call('paste', pobCode('c75wj0yu'));
    const p = (await call<PassivesState>('passives')).passives!;
    expect(p.points + p.ascendancyPoints + p.unknown).toBeGreaterThan(0);
    expect(p.ascendancyNotables.length).toBeGreaterThan(0);

    const off = activate({ tree: null });
    await off.call('paste', pobCode('c75wj0yu'));
    expect(await off.call<PassivesState>('passives')).toEqual({
      passives: null,
      error: 'The passive names could not load. Check the connection.',
    });
  });

  it('opens only the pages that read the build', async () => {
    const { call, ctx } = activate();
    await call('open-tool', 'tool:passive-tree/tree');
    await call('open-tool', 'settings');
    expect(ctx.services.showAppPage).toHaveBeenCalledTimes(1);
    expect(ctx.services.showAppPage).toHaveBeenCalledWith('tool:passive-tree/tree');
  });
});

describe('import history', () => {
  it('re-activates and removes an import, and keeps ten', async () => {
    const { call, ctx } = activate();
    for (let i = 0; i < 12; i++) await call('paste', JSON.stringify(characterJson(`C${i}`)));
    let st = await call<ImportState>('state');
    expect(st.history).toHaveLength(10);
    expect(st.history[0]).toMatchObject({ character: 'C11', active: true });

    const older = st.history[3]!;
    expect(await call('activate', older.key)).toEqual({ ok: true, value: null });
    st = await call<ImportState>('state');
    expect(st.active?.character).toBe(older.character);
    expect(st.history.filter((h) => h.active).map((h) => h.character)).toEqual([older.character]);

    await call('remove', older.key);
    st = await call<ImportState>('state');
    expect(st.history).toHaveLength(9);
    expect(st.history.some((h) => h.key === older.key)).toBe(false);
    expect(st.active?.character).toBe(older.character);
    expect(await call('activate', older.key)).toEqual({
      ok: false,
      error: 'This import is no longer in the list.',
    });
    expect(ctx.emit).toHaveBeenCalledWith('changed');
  });

  it('ignores broken stored entries', async () => {
    const { call, ctx } = activate();
    ctx.store.set('history', [{ nope: 1 }, null]);
    expect((await call<ImportState>('state')).history).toEqual([]);
    ctx.store.set('history', 'nope');
    expect((await call<ImportState>('state')).history).toEqual([]);
  });

  it('reloads the UI when another tool changes the active build', () => {
    const { bus, ctx } = activate();
    bus.emit('build:changed', { at: 1, label: null });
    expect(ctx.emit).toHaveBeenCalledWith('changed');
  });
});

describe('poe.ninja', () => {
  it('does not fetch without an account tag', async () => {
    const { call, urls } = activate();
    expect(await call<NinjaView>('ninja')).toEqual({
      account: '',
      fetchedAt: null,
      characters: [],
      error: null,
    });
    expect(urls).toEqual([]);
  });

  it('lists the public characters once and refetches on refresh', async () => {
    const { call, urls } = activate({ tag: 'Tester#1234' });
    const v = await call<NinjaView>('ninja');
    expect(urls).toEqual(['https://poe.ninja/poe2/api/profile/characters/Tester-1234/0']);
    expect(v.characters.map((c) => [c.name, c.className, c.level, c.league])).toEqual([
      ['Big', 'Titan', 95, 'Runes of Aldur'],
      ['Spark', 'Stormweaver', 70, 'Standard'],
    ]);
    await call('ninja');
    expect(urls).toHaveLength(1);
    await call('ninja', { refresh: true });
    expect(urls).toHaveLength(2);
  });

  it('shows a private profile as plain text', async () => {
    const { call } = activate({ tag: 'Tester#1234', ninja: () => new Response('no', { status: 404 }) });
    expect((await call<NinjaView>('ninja')).error).toContain('The profile may be private.');
  });

  it('opens a listed character on poe.ninja and nothing else', async () => {
    const { call, ctx } = activate({ tag: 'Tester#1234' });
    await call('ninja');
    expect(await call('open-ninja', 'Spark')).toEqual({ ok: true, value: null });
    expect(ctx.services.openExternal).toHaveBeenCalledWith(
      'https://poe.ninja/poe2/builds/standard/character/Tester-1234/Spark',
    );
    expect((await call<Outcome<null>>('open-ninja', 'https://evil.example')).ok).toBe(false);
    expect(ctx.services.openExternal).toHaveBeenCalledTimes(1);
  });

  it('imports a listed character through its Path of Building export', async () => {
    const { call, urls } = activate({ tag: 'Tester#1234' });
    await call('ninja');
    const out = await call<Outcome<BuildView>>('ninja-import', 'Spark');
    expect(urls.at(-1)).toBe(
      'https://poe.ninja/poe2/pob/raw/overview/code?account=Tester-1234&name=Spark&overview=standard',
    );
    expect(out.ok && out.value).toMatchObject({
      character: 'Spark',
      origin: 'https://poe.ninja/poe2/builds/standard/character/Tester-1234/Spark',
    });
    const active = (await call<ImportState>('state')).active;
    expect(active).toMatchObject({ league: 'Standard', ascendancy: 'Stormweaver' });
  });

  it('says why a character does not import', async () => {
    const gone = activate({ tag: 'Tester#1234', exported: () => new Response('', { status: 404 }) });
    await gone.call('ninja');
    expect(await gone.call('ninja-import', 'Big')).toEqual({
      ok: false,
      error: 'poe.ninja has no build for Big. poe.ninja keeps builds only of characters it lists.',
    });
    expect(await gone.call('ninja-import', 'Nobody')).toEqual({
      ok: false,
      error: 'This character is no longer in the list.',
    });
    expect((await gone.call<ImportState>('state')).active).toBeNull();
  });

  it('tells the UI when the account tag changes', () => {
    const { settingsListeners, ctx } = activate();
    settingsListeners.forEach((f) => f());
    expect(ctx.emit).toHaveBeenCalledWith('ninja');
  });
});
