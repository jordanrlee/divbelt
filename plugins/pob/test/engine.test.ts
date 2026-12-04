import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  detectInstall,
  installCandidates,
  installedVersion,
  INSTALL_NAME,
  versionStamp,
} from '../src/main/detect';
import { PobEngine, type SpawnHost } from '../src/main/engine';
import { LiveScheduler, toView } from '../src/main/live';
import {
  ENGINE_SCHEMA,
  engineDir,
  engineStamp,
  isPrepared,
  prepareEngine,
  WORKER_FILE,
} from '../src/main/prepare';
import { CalcError, cleanError, WorkerClient } from '../src/main/worker';
import { mergeEdits, normalizeEdits, editCount } from '../src/shared/edits';
import type { BuildEdits, CalcResult } from '../src/shared/types';
import { FAKE_HOST, fakePob, pobManifest } from './fixtures';

const tmp = (p: string) => mkdtempSync(join(tmpdir(), p));

/** Runs the fake host for an engine folder, with extra environment. */
const fakeHost =
  (extra: Record<string, string> = {}): SpawnHost =>
  (dir) =>
    spawn(process.execPath, [FAKE_HOST], {
      env: { ...process.env, DIVBELT_POB_ENGINE: dir, ...extra },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });

const engines: PobEngine[] = [];
afterEach(() => {
  engines.splice(0).forEach((e) => e.stop());
});

const makeEngine = (opts: { pob?: string; host?: SpawnHost; timeout?: number; maxMb?: number } = {}) => {
  const status = vi.fn();
  let now = 0;
  const log = { info: vi.fn(), warn: vi.fn() };
  const root = tmp('pob-engines-');
  const e = new PobEngine({
    root,
    settings: () => ({ pobPath: opts.pob ?? '', timeout: opts.timeout ?? 20 }),
    env: {},
    spawnHost: opts.host ?? fakeHost(),
    log,
    onStatus: status,
    now: () => now,
    maxMb: opts.maxMb,
  });
  e.enabled = true;
  engines.push(e);
  return { e, root, status, log, tick: (ms: number) => (now += ms) };
};

const XML = '<PathOfBuilding2><Build level="80" className="Witch"/></PathOfBuilding2>';

describe('finding Path of Building', () => {
  it('finds the install in AppData and reads its version', () => {
    const appdata = tmp('appdata-');
    const pob = join(appdata, INSTALL_NAME);
    mkdirSync(pob);
    const fake = fakePob();
    for (const f of ['Launch.lua', 'lua51.dll', 'manifest.xml'])
      writeFileSync(join(pob, f), readFileSync(join(fake, f)));
    mkdirSync(join(pob, 'Modules'));
    writeFileSync(join(pob, 'Modules', 'Main.lua'), '');
    expect(installCandidates({ APPDATA: appdata, USERPROFILE: 'C:/Users/x' })[0]).toBe(pob);
    expect(detectInstall('', { APPDATA: appdata })).toEqual({
      ok: true,
      install: { path: pob, version: '0.23.1' },
    });
    expect(versionStamp(pob)).toBe('0.23.1-601768bd1');
  });

  it('picks Path of Building PoE2 when the PoE1 install sits next to it, and never the PoE1 one', () => {
    const appdata = tmp('both-');
    const install = (name: string, source: string) => {
      const dir = join(appdata, name);
      mkdirSync(join(dir, 'Modules'), { recursive: true });
      for (const f of ['Launch.lua', 'lua51.dll']) writeFileSync(join(dir, f), '');
      writeFileSync(join(dir, 'Modules', 'Main.lua'), '');
      writeFileSync(join(dir, 'manifest.xml'), pobManifest('2.55.0').replace('PathOfBuilding-PoE2', source));
      return dir;
    };
    const poe1 = install('Path of Building Community', 'PathOfBuilding');
    expect(detectInstall('', { APPDATA: appdata })).toMatchObject({ ok: false });
    const poe2 = install(INSTALL_NAME, 'PathOfBuilding-PoE2');
    expect(detectInstall('', { APPDATA: appdata })).toMatchObject({ ok: true, install: { path: poe2 } });
    expect(installCandidates({ APPDATA: appdata })).not.toContain(poe1);
  });

  it('says why a folder does not work', () => {
    const empty = tmp('empty-');
    expect(detectInstall('', { APPDATA: empty })).toEqual({
      ok: false,
      message: 'Path of Building PoE2 is not installed. Install it, or set its folder in Settings.',
    });
    expect(detectInstall(join(empty, 'nope'), {})).toMatchObject({
      message: 'The Path of Building folder in Settings does not exist.',
    });
    expect(detectInstall(empty, {})).toMatchObject({
      message: expect.stringMatching(/not an installed Path of Building PoE2/),
    });
    const poe1 = fakePob();
    writeFileSync(
      join(poe1, 'manifest.xml'),
      pobManifest('2.55.0').replace('PathOfBuilding-PoE2', 'PathOfBuilding'),
    );
    expect(detectInstall(poe1, {})).toMatchObject({
      message: 'The folder in Settings holds Path of Building for Path of Exile 1.',
    });
    expect(installedVersion(empty)).toBe('');
  });
});

describe('preparing the copy', () => {
  it('copies the calculation files, skips art, adds the headless files and stamps the copy', async () => {
    const pob = fakePob();
    const root = tmp('engines-');
    const stamp = engineStamp(versionStamp(pob));
    const dir = engineDir(root, stamp);
    expect(isPrepared(dir, stamp)).toBe(false);
    await prepareEngine(pob, dir, stamp);
    expect(isPrepared(dir, stamp)).toBe(true);
    for (const f of [
      'Launch.lua',
      'lua51.dll',
      'lua-utf8.dll',
      'Modules/Main.lua',
      'Data/Gems.lua',
      'TreeData/0_4/tree.lua',
    ])
      expect(existsSync(join(dir, f)), f).toBe(true);
    for (const f of ['TreeData/0_4/skills.png', 'Assets', 'SimpleGraphic.dll', 'manifest.xml'])
      expect(existsSync(join(dir, f)), f).toBe(false);
    expect(readFileSync(join(dir, 'HeadlessWrapper.lua'), 'utf8')).toContain('dofile("Launch.lua")');
    expect(readFileSync(join(dir, WORKER_FILE), 'utf8')).toContain('function divbelt_call');
    expect(existsSync(`${dir}.tmp`)).toBe(false);
    expect(stamp).toBe(`0.23.1-601768bd1|${ENGINE_SCHEMA}`);
    expect(engineDir(root, engineStamp('0.23.2'))).not.toBe(dir);
  });
});

describe('the worker process', () => {
  it('answers requests in order and reports failures as sentences', async () => {
    const dir = tmp('engine-');
    writeFileSync(join(dir, WORKER_FILE), '');
    const onExit = vi.fn();
    const w = await WorkerClient.start(fakeHost()(dir), { readyTimeoutMs: 20_000, onExit });
    const a = await w.request<{ level: number; stats: { Life: number } }>(
      'sync',
      { key: 'a', xml: XML, edits: {} },
      20_000,
    );
    expect(a.level).toBe(80);
    expect(a.stats.Life).toBe(1800);
    const b = await w.request<{ level: number }>('sync', { key: 'a', edits: { level: 90 } }, 20_000);
    expect(b.level).toBe(90);
    await expect(w.request('sync', { key: 'b', edits: {} }, 20_000)).rejects.toThrow('No build is loaded.');
    expect(w.rss).toBe(100);
    w.kill();
    expect(w.alive).toBe(false);
    expect(onExit).toHaveBeenCalledTimes(1);
    await expect(w.request('sync', {}, 1000)).rejects.toThrow('Path of Building is not running.');
  });

  it('stops a request that runs past the time limit', async () => {
    const dir = tmp('engine-');
    writeFileSync(join(dir, WORKER_FILE), '');
    const onExit = vi.fn();
    const w = await WorkerClient.start(fakeHost({ DIVBELT_FAKE_POB_DELAY: '3000' })(dir), {
      readyTimeoutMs: 20_000,
      onExit,
    });
    await expect(w.request('sync', { key: 'a', xml: XML }, 200)).rejects.toThrow(
      'Path of Building did not finish within 0 seconds.',
    );
    expect(w.alive).toBe(false);
    expect(onExit).toHaveBeenCalled();
  });

  it('rejects a start that fails or a process that dies', async () => {
    const dir = tmp('engine-');
    writeFileSync(join(dir, WORKER_FILE), '');
    await expect(
      WorkerClient.start(fakeHost({ DIVBELT_FAKE_POB_MODE: 'fail-start' })(dir), {
        readyTimeoutMs: 20_000,
        onExit: () => {},
      }),
    ).rejects.toThrow('Path of Building could not load its data.');
    const died = spawn(process.execPath, ['-e', 'process.exit(2)'], {
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    await expect(WorkerClient.start(died, { readyTimeoutMs: 20_000, onExit: () => {} })).rejects.toThrow(
      'Path of Building stopped while starting (exit code 2).',
    );
    const crash = await WorkerClient.start(fakeHost({ DIVBELT_FAKE_POB_MODE: 'crash' })(dir), {
      readyTimeoutMs: 20_000,
      onExit: () => {},
    });
    await expect(crash.request('sync', {}, 20_000)).rejects.toThrow(/Path of Building stopped/);
  });

  it('keeps one line of a Lua error', () => {
    expect(cleanError('^1boom\nstack traceback:')).toBe('boom');
    expect(new CalcError('a', 'b').detail).toBe('b');
  });
});

describe('the engine', () => {
  it('goes from detected through preparing and starting to ready, once', async () => {
    const pob = fakePob();
    const { e, root } = makeEngine({ pob });
    e.enabled = false;
    e.detect();
    expect(e.status()).toMatchObject({ phase: 'detected', pobPath: pob, version: '0.23.1' });
    expect(e.status().message).toMatch(/Set up runs it/);
    e.enabled = true;
    const phases: string[] = [];
    const watch = setInterval(() => phases.push(e.status().phase), 1);
    const [w1, w2] = await Promise.all([e.start(), e.start()]);
    clearInterval(watch);
    expect(w1).toBe(w2);
    expect(e.status().phase).toBe('ready');
    expect(readdirSync(root).filter((n) => n.startsWith('engine-'))).toHaveLength(1);
    const r = await e.run<{ level: number }>('sync', { key: 'k', xml: XML, edits: {} });
    expect(r.level).toBe(80);
  });

  it('says when Path of Building is missing and runs nothing', async () => {
    const host = vi.fn(fakeHost());
    const { e } = makeEngine({ pob: join(tmp('x-'), 'gone'), host });
    e.detect();
    expect(e.status().phase).toBe('missing');
    await expect(e.run('sync', {})).rejects.toThrow(
      'The Path of Building folder in Settings does not exist.',
    );
    expect(host).not.toHaveBeenCalled();
  });

  it('prepares a new copy when Path of Building updates', async () => {
    const pob = fakePob('0.23.1-aaaaaaa');
    const { e, root, tick } = makeEngine({ pob });
    await e.run('sync', { key: 'k', xml: XML, edits: {} });
    writeFileSync(join(pob, 'manifest.xml'), pobManifest('0.23.2-bbbbbbb'));
    tick(10_000);
    await e.run('sync', { key: 'k', xml: XML, edits: {} });
    expect(e.status().version).toBe('0.23.1');
    tick(30_000);
    await e.run('sync', { key: 'k', xml: XML, edits: {} });
    expect(e.status()).toMatchObject({ phase: 'ready', version: '0.23.2' });
    const dirs = readdirSync(root).filter((n) => n.startsWith('engine-'));
    expect(dirs).toEqual([engineDir(root, engineStamp('0.23.2-bbbbbbb')).split(/[\\/]/).pop()]);
  });

  it('reports a failed start and starts again on the next request', async () => {
    const pob = fakePob();
    let mode = 'fail-start';
    const { e } = makeEngine({ pob, host: (dir) => fakeHost({ DIVBELT_FAKE_POB_MODE: mode })(dir) });
    await expect(e.run('sync', { key: 'k', xml: XML })).rejects.toThrow(
      'Path of Building could not load its data.',
    );
    expect(e.status()).toMatchObject({
      phase: 'error',
      message: 'Path of Building could not load its data.',
    });
    mode = '';
    await e.run('sync', { key: 'k', xml: XML, edits: {} });
    expect(e.status().phase).toBe('ready');
  });

  it('restarts above the memory limit and after a crash', async () => {
    const pob = fakePob();
    const { e, log } = makeEngine({ pob, maxMb: 50 });
    await e.run('sync', { key: 'k', xml: XML, edits: {} });
    expect(log.info).toHaveBeenCalledWith('pob engine: restarting at 100 MB');
    expect(e.status()).toMatchObject({
      phase: 'detected',
      message: 'Path of Building starts with the next calculation.',
    });
    await e.run('sync', { key: 'k', xml: XML, edits: {} });
    const crashing = makeEngine({ pob, host: fakeHost({ DIVBELT_FAKE_POB_MODE: 'crash' }) });
    await expect(crashing.e.run('sync', {})).rejects.toThrow(/Path of Building stopped/);
    expect(crashing.e.status().phase).toBe('error');
    expect(crashing.e.status().message).toMatch(/It starts again with the next calculation\.$/);
  });
});

describe('edits', () => {
  it('merges, clears and orders edits', () => {
    const a = mergeEdits({}, { mainGroup: 2, mainSkill: 3, level: 120.4, config: { b: true, a: 5 } });
    expect(a).toEqual({ mainGroup: 2, mainSkill: 3, level: 100, config: { b: true, a: 5 } });
    expect(JSON.stringify(normalizeEdits(a))).toBe(
      '{"mainGroup":2,"mainSkill":3,"level":100,"config":{"a":5,"b":true}}',
    );
    const b = mergeEdits(a, { mainGroup: 4, level: null, config: { a: null, c: 'Pinnacle', d: Number.NaN } });
    expect(normalizeEdits(b)).toEqual({ mainGroup: 4, config: { b: true, c: 'Pinnacle' } });
    expect(editCount(b)).toBe(3);
    expect(normalizeEdits(mergeEdits(b, { mainGroup: null, config: { b: null, c: null } }))).toEqual({});
  });

  it('keeps a valid change list in order, drops bad entries, and clears it with null', () => {
    const good = { id: 1, op: 'allocate' as const, args: { nodes: [7] }, label: 'Allocate Heavy Buffer' };
    const bad = [
      { id: 1.5, op: 'allocate', args: {}, label: 'x' },
      { id: 2, op: 'run_script', args: {}, label: 'x' },
      { id: 3, op: 'unequip', args: [], label: 'x' },
      { id: 4, op: 'unequip', args: { slot: 'Helmet' } },
    ];
    const a = mergeEdits({ level: 90 }, { changes: [good, ...(bad as never[])] });
    expect(normalizeEdits(a)).toEqual({ level: 90, changes: [good] });
    expect(editCount(a)).toBe(2);
    expect(JSON.stringify(normalizeEdits(a))).toBe(`{"level":90,"changes":[${JSON.stringify(good)}]}`);
    expect(mergeEdits(a, { level: 80 }).changes).toEqual([good]);
    expect(normalizeEdits(mergeEdits(a, { changes: null }))).toEqual({ level: 90 });
    expect(normalizeEdits(mergeEdits(a, { changes: [] }))).toEqual({ level: 90 });
    const many = Array.from({ length: 250 }, (_, i) => ({ ...good, id: i + 1 }));
    expect(mergeEdits({}, { changes: many }).changes).toHaveLength(200);
  });
});

describe('the live scheduler', () => {
  const answer = (level: number) => ({
    stats: { Life: level },
    base: [],
    groups: [{ index: 1, label: 'Spark', enabled: true, skills: ['Spark'] }],
    mainGroup: 1,
    mainSkill: 1,
    level,
    config: [],
  });

  const make = (run: (op: string, args: { edits?: BuildEdits }) => Promise<unknown>) => {
    let edits: BuildEdits = {};
    const persisted: CalcResult[] = [];
    const changed = vi.fn();
    const s = new LiveScheduler({
      run: run as never,
      source: (id) => (id === 'gone' ? null : { xml: XML, edits }),
      engineName: () => 'PoB',
      now: () => 5,
      changed,
      persist: (_id, c) => persisted.push(c),
      log: { warn: vi.fn(), error: vi.fn() },
      debounceMs: 5,
    });
    return { s, persisted, changed, setEdits: (e: BuildEdits) => (edits = e) };
  };

  it('runs once for a burst of changes and keeps the newest result with skill damage', async () => {
    const run = vi.fn(async (op: string, args: { edits?: BuildEdits }) =>
      op === 'sync' ? answer(args.edits?.level ?? 1) : { Spark: 9 },
    );
    const m = make(run);
    for (const level of [10, 20, 30]) {
      m.setEdits({ level });
      m.s.request('a');
    }
    expect(m.s.busy('a')).toBe(true);
    await m.s.idle();
    expect(run.mock.calls.map((c) => c[0])).toEqual(['sync', 'skill_dps']);
    expect(m.s.view('a')).toMatchObject({
      level: 30,
      stats: { Life: 30 },
      base: {},
      skillDps: { Spark: 9 },
      engine: 'PoB',
    });
    expect(m.persisted).toEqual([{ at: 5, stats: { Life: 30 }, skillDps: { Spark: 9 }, engine: 'PoB' }]);
    expect(m.s.running()).toEqual([]);
  });

  it('drops the answer of a run that newer edits made stale', async () => {
    let release: () => void = () => {};
    const run = vi.fn(async (op: string, args: { edits?: BuildEdits }) => {
      if (op === 'sync' && args.edits?.level === 10) await new Promise<void>((r) => (release = r));
      return op === 'sync' ? answer(args.edits?.level ?? 1) : {};
    });
    const m = make(run);
    m.setEdits({ level: 10 });
    m.s.request('a', true);
    await new Promise((r) => setTimeout(r, 5));
    m.setEdits({ level: 40 });
    m.s.request('a');
    release();
    await m.s.idle();
    expect(m.s.view('a')?.level).toBe(40);
    expect(run.mock.calls.filter((c) => c[0] === 'sync')).toHaveLength(2);
  });

  it('keeps a failure as a sentence and clears it on success', async () => {
    let fail = true;
    const m = make(async (op) => {
      if (fail) throw new CalcError('Path of Building did not finish within 5 seconds.');
      return op === 'sync' ? answer(1) : {};
    });
    m.s.request('a', true);
    await m.s.idle();
    expect(m.s.error('a')).toBe('Path of Building did not finish within 5 seconds.');
    fail = false;
    m.s.request('a', true);
    await m.s.idle();
    expect(m.s.error('a')).toBeNull();
    m.s.request('gone', true);
    await m.s.idle();
    expect(m.s.view('gone')).toBeNull();
    m.s.forget('a');
    expect(m.s.view('a')).toBeNull();
  });

  it('reads a worker answer with empty Lua tables and rejects one without stats', () => {
    expect(toView('a', { ...answer(3), config: {}, groups: {} } as never, {}, 'e', 1)).toMatchObject({
      groups: [],
      config: [],
    });
    expect(() => toView('a', { ...answer(1), stats: [] } as never, {}, 'e', 1)).toThrow(
      'Path of Building returned no stats for this build.',
    );
    const option = { var: 'multiplierRage', label: 'Rage:', section: 'General', kind: 'number', value: null };
    expect(toView('a', { ...answer(1), config: [option] }, {}, 'e', 1).config).toEqual([
      { ...option, label: 'Rage', options: undefined },
    ]);
  });
});
