import { toolSink } from '@divbelt/plugin-api/testing';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BuildSnapshot } from '@divbelt/build';
import { createEventBus, type GameEvents, type SettingsValues } from '@divbelt/core';
import { HttpClient } from '@divbelt/net';
import type { MainContext } from '@divbelt/plugin-api';
import { openDb } from '@divbelt/storage';
import type { SpawnHost } from '../src/main/engine';
import { wire } from '../src/main/index';
import { MIGRATIONS } from '../src/main/store';
import type { ActionResult, ActiveView, LiveState, PobState, SavedBuild } from '../src/shared/types';
import { FAKE_HOST, fakePob, fixtureCode, SAMPLES } from './fixtures';

interface Opts {
  settings?: SettingsValues;
  respond?: (url: string) => Response | Promise<Response>;
  clipboard?: string;
  host?: Record<string, string>;
  env?: NodeJS.ProcessEnv;
  store?: Record<string, unknown>;
}

const stops: Array<() => void> = [];
afterEach(() => stops.splice(0).forEach((f) => f()));

const setup = (opts: Opts = {}) => {
  const db = openDb(':memory:');
  db.migrate(MIGRATIONS);
  const handlers = new Map<string, (...a: unknown[]) => unknown>();
  const tools = toolSink();
  const hotkeys = new Map<string, () => void>();
  const settingsFns: Array<(v: SettingsValues) => void> = [];
  const settings: SettingsValues = { pobPath: '', auto: true, timeout: 60, ...opts.settings };
  const bus = createEventBus<GameEvents>();
  const emit = vi.fn();
  const urls: string[] = [];
  let active: BuildSnapshot | null = null;
  const builds = {
    active: () => active,
    setActive: vi.fn((b: BuildSnapshot | null) => {
      active = b;
      bus.emit('build:changed', { at: 1, label: null });
    }),
  };
  const clipboard = { readText: vi.fn(async () => opts.clipboard ?? ''), writeText: vi.fn(async () => {}) };
  const spawnHost = vi.fn<SpawnHost>((dir) =>
    spawn(process.execPath, [FAKE_HOST], {
      env: { ...process.env, DIVBELT_POB_ENGINE: dir, ...opts.host },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    }),
  );
  const kv = new Map<string, unknown>(Object.entries(opts.store ?? {}));
  const log = { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() };
  const ctx = {
    db,
    bus,
    log,
    emit,
    store: {
      get: <T>(k: string, fallback: T) => (kv.has(k) ? (kv.get(k) as T) : fallback),
      set: (k: string, v: unknown) => void kv.set(k, v),
    },
    overlay: { open: vi.fn(), close: vi.fn(), toggle: vi.fn(), isOpen: () => false },
    settings: {
      get: () => settings,
      onChange: (fn: (v: SettingsValues) => void) => (settingsFns.push(fn), () => {}),
    },
    paths: { userData: tmpdir(), cache: mkdtempSync(join(tmpdir(), 'pob-cache-')), documents: tmpdir() },
    services: {
      http: new HttpClient({
        fetch: async (u: string) => {
          urls.push(u);
          return opts.respond ? opts.respond(u) : new Response('not found', { status: 404 });
        },
        retries: 0,
        sleep: async () => {},
      }),
      builds,
      clipboard,
      showAppPage: vi.fn(),
    },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => handlers.set(m, fn),
    tool: tools.tool,
    hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => {}) },
  } as unknown as MainContext;
  let ids = 0;
  let t = 1_000;
  const wired = wire(ctx, {
    now: () => t,
    newId: () => `id-${++ids}`,
    spawnHost,
    env: opts.env ?? {},
    debounceMs: 5,
  });
  stops.push(wired.stop);
  const call = <T>(m: string, ...a: unknown[]) => Promise.resolve(handlers.get(m)!(...a) as T);
  return {
    ctx,
    tools,
    db,
    call,
    emit,
    urls,
    spawnHost,
    kv,
    log,
    builds,
    clipboard,
    hotkeys,
    settings,
    setNow: (v: number) => void (t = v),
    changeSettings: (v: SettingsValues) => {
      Object.assign(settings, v);
      settingsFns.forEach((f) => f(settings));
    },
    state: () => call<PobState>('state'),
  };
};

describe('importing codes', () => {
  it('imports the six sample builds with the stats Path of Building stored', async () => {
    const w = setup();
    for (const s of SAMPLES) {
      const r = await w.call<ActionResult>('import', fixtureCode(s.id));
      expect(r, s.id).toMatchObject({
        ok: true,
        message: `Imported ${s.ascendancy}, level ${s.level}. It is now the active build.`,
      });
      const b = (await w.call<SavedBuild>('build', r.id))!;
      expect([b.className, b.ascendancy, b.level, b.origin]).toEqual([
        s.className,
        s.ascendancy,
        s.level,
        'Pasted code',
      ]);
      for (const [k, v] of Object.entries(s.stats))
        expect(b.build.stats[k], `${s.id} ${k}`).toBeCloseTo(v, 6);
      expect(b.build.importedAt).toBe(1_000);
      expect(b.calc).toBeNull();
    }
    expect((await w.state()).builds).toHaveLength(6);
    expect(w.emit).toHaveBeenCalledWith('builds');
  });

  it('keeps the original code so the export is exact, and does not save a code twice', async () => {
    const w = setup();
    const code = `  ${fixtureCode('c75wj0yu').trim()}\n`;
    const first = await w.call<ActionResult>('import', code);
    const again = await w.call<ActionResult>('import', code);
    expect(again).toEqual({
      ok: true,
      id: first.id,
      message: 'This build is already saved as Blood Mage, level 95. It is now the active build.',
    });
    await w.call('copy-code', first.id);
    expect(w.clipboard.writeText).toHaveBeenCalledWith(fixtureCode('c75wj0yu').trim());
    expect((await w.state()).builds).toHaveLength(1);
  });

  it('answers bad input with plain sentences', async () => {
    const w = setup();
    const msg = async (t: string) => (await w.call<ActionResult>('import', t)).message;
    expect(await msg('   ')).toBe('Paste a Path of Building code or a build link first.');
    expect(await msg('hello there')).toMatch(/^This is not a Path of Building code\./);
    expect(await msg('eNrtPW1zm'.repeat(6))).toBe('This Path of Building code is damaged or incomplete.');
    expect(await msg('https://example.com/build/1')).toBe(
      'This link is not from a build site the app knows. Use a link from pobb.in, Maxroll, poe.ninja, poe2db, Pastebin, Rentry.',
    );
    expect(await msg('https://poe.ninja/poe2/profile/Someone-1234')).toBe(
      'This poe.ninja page is an account, not a character. Open one character on poe.ninja and paste its link.',
    );
    expect(w.urls).toEqual([]);
  });

  it('imports from the clipboard and says when it is empty', async () => {
    expect((await setup().call<ActionResult>('import-clipboard')).message).toMatch(/clipboard is empty/);
    const w = setup({ clipboard: fixtureCode('4s7us0qb') });
    expect(await w.call<ActionResult>('import-clipboard')).toMatchObject({ ok: true });
  });
});

describe('importing links', () => {
  it('fetches the raw code of a build link with one public GET', async () => {
    const w = setup({ respond: () => new Response(fixtureCode('ix9r0wd9')) });
    const r = await w.call<ActionResult>('import', 'https://maxroll.gg/poe2/pob/ix9r0wd9');
    expect(r).toMatchObject({
      ok: true,
      message: 'Imported Warbringer, level 87. It is now the active build.',
    });
    expect(w.urls).toEqual(['https://maxroll.gg/poe2/api/pob/ix9r0wd9']);
    const b = (await w.call<SavedBuild>('build', r.id))!;
    expect(b.origin).toBe('https://maxroll.gg/poe2/pob/ix9r0wd9');
    expect(b.build.stats.FireResist).toBe(76);
  });

  it('finds the code inside a JSON answer', async () => {
    const w = setup({ respond: () => Response.json({ data: { pob: fixtureCode('z04il07a') } }) });
    const r = await w.call<ActionResult>('import', 'http://pobb.in/abc123');
    expect(r.ok).toBe(true);
    expect(w.urls).toEqual(['https://pobb.in/pob/abc123']);
  });

  it('says what went wrong without codes', async () => {
    const answer = (res: () => Response | Promise<Response>) =>
      setup({ respond: res }).call<ActionResult>('import', 'https://pobb.in/abc123');
    expect((await answer(() => new Response('x', { status: 404 }))).message).toBe(
      'The build was not found on pobb.in. Check the link.',
    );
    expect((await answer(() => new Response('x', { status: 403 }))).message).toBe(
      'pobb.in did not let the app read this build. Copy the code from the site instead.',
    );
    expect((await answer(() => new Response('x', { status: 500 }))).message).toBe(
      'pobb.in could not be reached. Check your connection and try again.',
    );
    expect((await answer(() => Promise.reject(new TypeError('fetch failed')))).message).toBe(
      'pobb.in could not be reached. Check your connection and try again.',
    );
    expect((await answer(() => new Response('<html>hi</html>'))).message).toBe(
      'The page on pobb.in holds no Path of Building code.',
    );
  });
});

describe('saved builds', () => {
  it('renames, activates, shows the active build and deletes', async () => {
    const w = setup();
    const a = await w.call<ActionResult>('import', fixtureCode('c75wj0yu'));
    w.setNow(2_000);
    const b = await w.call<ActionResult>('import', fixtureCode('m2mv805p'));
    expect((await w.state()).builds.map((x) => x.id)).toEqual([b.id, a.id]);
    // an import makes the new build the active one
    expect((await w.state()).activeId).toBe(b.id);
    expect(w.builds.setActive).toHaveBeenLastCalledWith(expect.objectContaining({ ascendancy: 'Deadeye' }));

    expect(await w.call<ActionResult>('rename', a.id, '  My   witch ')).toMatchObject({ ok: true });
    expect((await w.call<ActionResult>('rename', a.id, '  ')).message).toBe('A build needs a name.');
    expect((await w.call<ActionResult>('rename', 'gone', 'x')).ok).toBe(false);

    w.emit.mockClear();
    expect(await w.call<ActionResult>('activate', a.id)).toMatchObject({
      ok: true,
      message: 'My witch is now the active build of every tool.',
    });
    expect(w.builds.setActive).toHaveBeenCalledWith(expect.objectContaining({ ascendancy: 'Blood Mage' }));
    expect(w.emit).toHaveBeenCalledWith('active');
    expect((await w.state()).activeId).toBe(a.id);
    expect(await w.call<ActiveView>('active')).toMatchObject({ name: 'My witch', saved: true });

    // another tool sets a different build active
    w.builds.setActive({ ...w.builds.active()!, source: 'ggg', character: 'Other', importedAt: 5 });
    expect((await w.state()).activeId).toBeNull();
    expect(await w.call<ActiveView>('active')).toMatchObject({ name: 'Other', saved: false });

    expect(await w.call<ActionResult>('delete', b.id)).toMatchObject({ ok: true });
    expect((await w.call<ActionResult>('delete', b.id)).ok).toBe(false);
    expect(await w.call('build', b.id)).toBeNull();
    expect((await w.call<ActionResult>('activate', b.id)).ok).toBe(false);
    expect((await w.call<ActionResult>('copy-code', b.id)).ok).toBe(false);
  });

  it('has no active view without an active build', async () => {
    expect(await setup().call('active')).toBeNull();
  });

  it('toggles the panel, opens settings and reloads on settings changes', async () => {
    const w = setup();
    w.hotkeys.get('toggle')!();
    await w.call('toggle-panel');
    expect(w.ctx.overlay.toggle).toHaveBeenCalledTimes(2);
    await w.call('open-settings');
    expect(w.ctx.services.showAppPage).toHaveBeenCalledWith('settings');
    w.emit.mockClear();
    w.changeSettings({ pobPath: 'C:/PoB' });
    expect(w.emit).toHaveBeenCalledWith('builds');
    expect((await w.state()).engine).toMatchObject({ phase: 'missing', pobPath: '' });
  });
});

/** Waits until the value passes the check. */
const until = async <T>(get: () => Promise<T>, ok: (v: T) => boolean, ms = 10_000): Promise<T> => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await get();
    if (ok(v)) return v;
    if (Date.now() > end) throw new Error(`condition not met: ${JSON.stringify(v)}`);
    await new Promise((r) => setTimeout(r, 10));
  }
};

describe('live calculation', () => {
  it('finds Path of Building but copies and runs nothing before Set up', async () => {
    const pob = fakePob();
    const w = setup({ env: { DIVBELT_POB_DIR: pob } });
    const { id } = await w.call<ActionResult>('import', fixtureCode('4s7us0qb'));
    const s = await w.state();
    expect(s.engine).toMatchObject({ phase: 'detected', pobPath: pob, version: '0.23.1' });
    expect(s.enabled).toBe(false);
    expect(await w.call<LiveState>('live', id)).toEqual({
      view: null,
      edits: {},
      running: false,
      error: null,
    });
    expect((await w.call<ActionResult>('recalc', id)).ok).toBe(false);
    expect(w.spawnHost).not.toHaveBeenCalled();
  });

  it('sets up once, then recalculates the active build and every edit', async () => {
    const pob = fakePob();
    const w = setup({ env: { DIVBELT_POB_DIR: pob } });
    const { id } = await w.call<ActionResult>('import', fixtureCode('c75wj0yu'));
    expect(await w.call<ActionResult>('setup')).toEqual({
      ok: true,
      message: '',
    });
    expect(w.kv.get('engine.enabled')).toBe(true);
    expect((await w.state()).engine.phase).toBe('ready');
    const first = await until(
      () => w.call<LiveState>('live', id),
      (l) => !l.running && Object.keys(l.view?.skillDps ?? {}).length > 0,
    );
    expect(first.view).toMatchObject({
      level: 95,
      stats: { Life: 1950 },
      mainGroup: 1,
      engine: 'Path of Building PoE2 0.23.1',
    });
    expect(first.view!.config.length).toBe(8);

    const patch = { level: 50, mainGroup: 2, config: { useFrenzyCharges: true } };
    expect(await w.call<ActionResult>('edit', id, patch)).toMatchObject({ ok: true });
    const edited = await until(
      () => w.call<LiveState>('live', id),
      (l) => !l.running && l.view?.level === 50,
    );
    expect(edited.edits).toEqual({ mainGroup: 2, level: 50, config: { useFrenzyCharges: true } });
    expect(edited.view).toMatchObject({
      mainGroup: 2,
      stats: { Life: 1500, TotalDPS: 2250 },
      base: { Life: 1950, TotalDPS: 1000 },
    });
    expect((await w.call<SavedBuild>('build', id))!.calc).toMatchObject({
      stats: { Life: 1500 },
      skillDps: { Spark: 1000 },
    });

    expect(await w.call<ActionResult>('reset-edits', id)).toMatchObject({ ok: true });
    const back = await until(
      () => w.call<LiveState>('live', id),
      (l) => !l.running && l.view?.level === 95,
    );
    expect(back.edits).toEqual({});
    expect(w.spawnHost).toHaveBeenCalledTimes(1);
    expect((await w.call<ActionResult>('edit', 'gone', { level: 3 })).ok).toBe(false);
  });

  it('starts on its own after a restart once set up, and follows the active build', async () => {
    const pob = fakePob();
    const w = setup({ env: { DIVBELT_POB_DIR: pob }, store: { 'engine.enabled': true } });
    const a = await w.call<ActionResult>('import', fixtureCode('c75wj0yu'));
    const b = await w.call<ActionResult>('import', fixtureCode('4s7us0qb'));
    await until(
      () => w.call<LiveState>('live', b.id),
      (l) => !l.running && l.view !== null,
    );
    await w.call('activate', a.id);
    await until(
      () => w.call<LiveState>('live', a.id),
      (l) => !l.running && l.view?.level === 95,
    );
  });

  it('waits for the button when changes should not recalculate', async () => {
    const pob = fakePob();
    const w = setup({
      env: { DIVBELT_POB_DIR: pob },
      store: { 'engine.enabled': true },
      settings: { auto: false },
    });
    const { id } = await w.call<ActionResult>('import', fixtureCode('c75wj0yu'));
    await w.call('edit', id, { level: 60 });
    await new Promise((r) => setTimeout(r, 50));
    expect((await w.call<LiveState>('live', id)).view).toBeNull();
    expect(w.spawnHost).not.toHaveBeenCalled();
    expect(await w.call<ActionResult>('recalc', id)).toEqual({ ok: true, id, message: '' });
    const l = await until(
      () => w.call<LiveState>('live', id),
      (x) => !x.running && x.view !== null,
    );
    expect(l.view!.level).toBe(60);
    expect((await w.call<ActionResult>('recalc', 'gone')).message).toBe('This build is no longer saved.');
  });

  it('shows why a calculation failed', async () => {
    const pob = fakePob();
    const w = setup({
      env: { DIVBELT_POB_DIR: pob },
      store: { 'engine.enabled': true },
      host: { DIVBELT_FAKE_POB_MODE: 'fail-start' },
    });
    const { id } = await w.call<ActionResult>('import', fixtureCode('c75wj0yu'));
    const l = await until(
      () => w.call<LiveState>('live', id),
      (x) => !x.running && x.error !== null,
    );
    expect(l.error).toBe('Path of Building could not load its data.');
    expect((await w.state()).engine).toMatchObject({
      phase: 'error',
      message: 'Path of Building could not load its data.',
    });
    expect(await w.call<ActionResult>('setup')).toEqual({
      ok: false,
      message: 'Path of Building could not load its data.',
    });
  });

  it('says when Path of Building is not installed', async () => {
    const w = setup({ env: { APPDATA: mkdtempSync(join(tmpdir(), 'appdata-')) } });
    expect((await w.state()).engine).toMatchObject({
      phase: 'missing',
      message: 'Path of Building PoE2 is not installed. Install it, or set its folder in Settings.',
    });
    expect((await w.call<ActionResult>('setup')).ok).toBe(false);
  });
});

describe('Claude tools', () => {
  it('gives Claude the build tools with read and change access set', () => {
    const w = setup();
    expect(w.tools.names()).toEqual([
      'change_build',
      'compare_item',
      'config_options',
      'edit',
      'get_build',
      'import',
      'list_builds',
      'list_items',
      'list_skills',
      'live_stats',
      'rank_passives',
      'rank_supports',
      'remove_change',
      'reset_edits',
      'search_passives',
      'set_active',
      'what_if',
    ]);
    const change = ['change_build', 'edit', 'import', 'remove_change', 'reset_edits', 'set_active'];
    for (const n of w.tools.names())
      expect(w.tools.def(n).access, n).toBe(change.includes(n) ? 'change' : 'read');
  });

  it('lists and reads builds, with the notes marked as text from the build author', async () => {
    const w = setup();
    await expect(w.tools.call('get_build')).rejects.toThrow(/No saved build is the active build/);
    const r = await w.tools.call<{ id: string }>('import', { text: fixtureCode('c75wj0yu') });
    const list = await w.tools.call<{ activeId: string; builds: Array<{ id: string; name: string }> }>(
      'list_builds',
    );
    expect(list.activeId).toBe(r.id);
    expect(list.builds).toEqual([expect.objectContaining({ id: r.id, name: 'Blood Mage, level 95' })]);
    const b = await w.tools.call<Record<string, unknown>>('get_build');
    expect(b).toMatchObject({ id: r.id, className: 'Witch', ascendancy: 'Blood Mage', level: 95 });
    expect((b.storedStats as Array<{ stat: string }>).map((s) => s.stat)).toContain('Life');
    expect((b.skills as unknown[]).length).toBeGreaterThan(0);
    if (b.notes) expect(b.notes).toMatchObject({ from: 'build notes from the build author' });
    await expect(w.tools.call('get_build', { id: 'gone' })).rejects.toThrow(/There is no saved build "gone"/);
  });

  it('asks the player to set up live calculation before live numbers', async () => {
    const w = setup({ env: { DIVBELT_POB_DIR: fakePob() } });
    await w.tools.call('import', { text: fixtureCode('c75wj0yu') });
    await expect(w.tools.call('live_stats')).rejects.toThrow(
      'Live calculation is not set up. Ask the player to press Set up on the Path of Building page.',
    );
  });

  it('reads live numbers, edits a build and answers only the stats that changed', async () => {
    const w = setup({ env: { DIVBELT_POB_DIR: fakePob() } });
    const { id } = await w.tools.call<{ id: string }>('import', { text: fixtureCode('c75wj0yu') });
    expect((await w.call<ActionResult>('setup')).ok).toBe(true);
    const live = await w.tools.call<{
      level: number;
      stats: Array<{ stat: string; now: number; change: number }>;
    }>('live_stats');
    expect(live.level).toBe(95);
    expect(live.stats.find((s) => s.stat === 'Life')).toMatchObject({ now: 1950, imported: 1950, change: 0 });
    const found = await w.tools.call<{ stats: Array<{ stat: string; label: string }> }>('live_stats', {
      search: 'life',
    });
    expect(found.stats.map((s) => s.stat)).toContain('Life');
    expect(found.stats.every((s) => /life/i.test(s.stat) || /life/i.test(s.label))).toBe(true);
    const opts = await w.tools.call<{ count: number }>('config_options');
    expect(opts.count).toBe(8);

    const edited = await w.tools.call<{
      edits: unknown;
      changed: Array<{ stat: string; before: number; after: number }>;
    }>('edit', { level: 50, mainGroup: 2, config: { useFrenzyCharges: true } });
    expect(edited.edits).toEqual({ mainGroup: 2, level: 50, config: { useFrenzyCharges: true } });
    expect(edited.changed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ stat: 'Life', before: 1950, after: 1500, change: -450 }),
        expect.objectContaining({ stat: 'TotalDPS', after: 2250 }),
      ]),
    );
    expect(edited.changed.every((c) => c.before !== c.after)).toBe(true);
    // the page sees the same edits
    expect((await w.call<LiveState>('live', id)).edits).toEqual({
      mainGroup: 2,
      level: 50,
      config: { useFrenzyCharges: true },
    });

    await expect(w.tools.call('reset_edits')).resolves.toBe('Put back the build as imported.');
    const back = await w.tools.call<{ level: number }>('live_stats');
    expect(back.level).toBe(95);
    await expect(w.tools.call('edit', { level: 101 })).rejects.toThrow();
  });

  it('sets the active build and says when an import fails', async () => {
    const w = setup();
    const a = await w.tools.call<{ id: string }>('import', { text: fixtureCode('c75wj0yu') });
    await w.tools.call('import', { text: fixtureCode('4s7us0qb') });
    await expect(w.tools.call('set_active', { id: a.id })).resolves.toBe(
      'Blood Mage, level 95 is now the active build of every tool.',
    );
    expect(w.builds.setActive).toHaveBeenLastCalledWith(expect.objectContaining({ level: 95 }));
    await expect(w.tools.call('import', { text: 'not a build' })).rejects.toThrow(/./);
    expect(w.clipboard.readText).not.toHaveBeenCalled();
  });

  it('tries changes without keeping them, keeps checked changes, and removes one', async () => {
    const w = setup({ env: { DIVBELT_POB_DIR: fakePob() } });
    const { id } = await w.tools.call<{ id: string }>('import', { text: fixtureCode('c75wj0yu') });
    await expect(w.tools.call('what_if', { changes: [{ op: 'allocate', nodes: [7] }] })).rejects.toThrow(
      /Live calculation is not set up/,
    );
    expect((await w.call<ActionResult>('setup')).ok).toBe(true);

    const skills = await w.tools.call<{ groups: Array<{ gems: unknown[] }>; changes: unknown[] }>(
      'list_skills',
    );
    expect(skills.groups[0]!.gems).toHaveLength(2);
    expect(skills.changes).toEqual([]);

    const tried = await w.tools.call<{ ok: boolean; changed: Array<{ stat: string; change: number }> }>(
      'what_if',
      {
        changes: [{ op: 'allocate', nodes: [7, 'Heavy Buffer'] }],
      },
    );
    expect(tried.ok).toBe(true);
    expect(tried.changed).toEqual([expect.objectContaining({ stat: 'Life', change: 20 })]);
    expect((await w.call<LiveState>('live', id)).edits).toEqual({});

    await expect(
      w.tools.call('change_build', {
        changes: [
          { op: 'set_gem', group: 1, gem: 2, enabled: false },
          { op: 'set_gem', group: 9, gem: 1, enabled: false },
        ],
      }),
    ).rejects.toThrow('Nothing was kept. change 2 (set_gem): There is no skill group 9.');
    expect((await w.call<LiveState>('live', id)).edits).toEqual({});

    const kept = await w.tools.call<{ kept: Array<{ changeId: number }>; changed: Array<{ stat: string }> }>(
      'change_build',
      {
        changes: [
          { op: 'set_gem', group: 1, gem: 2, enabled: false },
          { op: 'allocate', nodes: ['Heavy Buffer'] },
        ],
      },
    );
    expect(kept.kept.map((k) => k.changeId)).toEqual([1, 2]);
    expect(kept.changed.map((c) => c.stat).sort()).toEqual(['Life', 'TotalDPS']);
    const edits = (await w.call<LiveState>('live', id)).edits;
    expect(edits.changes).toEqual([
      {
        id: 1,
        op: 'set_gem',
        args: { group: 1, gem: 2, enabled: false },
        label: 'Spark in skill group 1, off',
      },
      // the passive is kept by the id Path of Building allocated, not by its name
      { id: 2, op: 'allocate', args: { nodes: [100] }, label: 'Allocate Passive Heavy Buffer' },
    ]);
    const live = await w.tools.call<{
      stats: Array<{ stat: string; change: number }>;
      changeErrors: unknown[];
    }>('live_stats');
    expect(live.stats.find((x) => x.stat === 'TotalDPS')!.change).toBe(-100);
    expect(live.changeErrors).toEqual([]);

    await expect(w.tools.call('remove_change', { changeId: 1 })).resolves.toBe('Removed change 1.');
    await expect(w.tools.call('remove_change', { changeId: 1 })).rejects.toThrow(
      'The build has no change 1.',
    );
    expect((await w.call<LiveState>('live', id)).edits.changes!.map((c) => c.id)).toEqual([2]);
    await w.tools.call('reset_edits');
    expect((await w.call<LiveState>('live', id)).edits).toEqual({});
  });

  it('shows a kept change that no longer applies', async () => {
    const w = setup({ env: { DIVBELT_POB_DIR: fakePob() } });
    const { id } = await w.tools.call<{ id: string }>('import', { text: fixtureCode('c75wj0yu') });
    expect((await w.call<ActionResult>('setup')).ok).toBe(true);
    await w.call('edit', id, {
      changes: [{ id: 4, op: 'remove_gem', args: { group: 9, gem: 1 }, label: 'Remove a gem' }],
    });
    const live = await w.tools.call<{ changeErrors: unknown[] }>('live_stats');
    expect(live.changeErrors).toEqual([{ id: 4, error: 'There is no skill group 9.' }]);
  });
});
