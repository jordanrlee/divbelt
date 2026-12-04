import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { LogEntry } from '@divbelt/plugin-api';
import { CrashLog, crashReport, installCrashHandlers } from '../src/main/crash';
import { CHECK_EVERY_MS, UPDATE_FEED, Updater, type UpdaterBackend } from '../src/main/updater';

const info = { version: '0.1.0', electron: '45.5.0', platform: 'win32 x64' };
const entries = (n: number): LogEntry[] =>
  Array.from({ length: n }, (_, i) => ({
    at: i * 1000,
    level: 'info' as const,
    scope: 'app',
    message: `line ${i}`,
  }));

describe('crash reports', () => {
  it('holds the time, kind, versions, error and the last hundred log lines', () => {
    const r = crashReport('main', new Error('boom'), info, entries(150), 0);
    expect(r).toContain('Kind: main');
    expect(r).toContain('Version: 0.1.0 (Electron 45.5.0, win32 x64)');
    expect(r).toContain('Error: boom');
    expect(r).toContain('Last 100 log lines:');
    expect(r).toContain('line 149');
    expect(r).not.toContain('line 49\n');
    expect(crashReport('promise', 'plain text', info, [], 0)).toContain('plain text');
  });

  it('writes reports to its folder, lists them newest first and keeps twenty', () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'divbelt-crash-')), 'crashes');
    let t = Date.UTC(2026, 0, 1);
    const log = new CrashLog(
      dir,
      info,
      () => entries(3),
      () => (t += 1000),
    );
    const first = log.record('renderer', 'A window stopped: crashed')!;
    expect(readFileSync(first, 'utf8')).toContain('A window stopped: crashed');
    for (let i = 0; i < 24; i++) log.record('main', new Error(`e${i}`));
    const list = log.list();
    expect(list).toHaveLength(20);
    expect(list[0]!.file >= list[1]!.file).toBe(true);
  });

  it('records every kind of failure and closes the app only on a fatal one', () => {
    const handlers = new Map<string, (e: unknown) => void>();
    let gone: ((k: 'renderer' | 'process', w: string, r: string) => void) | null = null;
    const record = vi.fn(() => 'C:/crash.log');
    const onFatal = vi.fn();
    installCrashHandlers({
      crashes: { record } as unknown as CrashLog,
      log: { error: vi.fn() },
      onFatal,
      on: (ev, fn) => handlers.set(ev, fn),
      onGone: (fn) => (gone = fn),
    });
    handlers.get('unhandledRejection')!(new Error('late'));
    expect(onFatal).not.toHaveBeenCalled();
    gone!('renderer', 'A window', 'clean-exit');
    gone!('process', 'The GPU process', 'crashed');
    handlers.get('uncaughtException')!(new Error('fatal'));
    expect(record.mock.calls.map((c) => (c as unknown[])[0])).toEqual(['promise', 'process', 'main']);
    expect(onFatal).toHaveBeenCalledWith('C:/crash.log');
  });
});

describe('updater', () => {
  const backend = () => {
    const events = new Map<string, (i: unknown) => void>();
    const b: UpdaterBackend & { events: typeof events } = {
      autoDownload: false,
      autoInstallOnAppQuit: true,
      events,
      setFeedURL: vi.fn(),
      checkForUpdates: vi.fn(async () => {
        events.get('update-downloaded')?.({ version: '0.2.0' });
      }),
      quitAndInstall: vi.fn(),
      on: (ev, fn) => events.set(ev, fn),
    };
    return b;
  };
  const log = { info: vi.fn(), warn: vi.fn() };
  const feed = { provider: 'github' as const, owner: 'owner', repo: 'divbelt' };
  const timer = () => {
    const t = { fn: null as (() => void) | null, ms: 0 };
    const every = (fn: () => void, ms: number) => {
      t.fn = fn;
      t.ms = ms;
      return {};
    };
    return { t, every };
  };

  it('reads the same GitHub repository that electron-builder publishes to', () => {
    const builder = readFileSync(new URL('../electron-builder.yml', import.meta.url), 'utf8');
    expect(UPDATE_FEED).not.toBeNull();
    expect(builder).toContain(
      `publish:
  provider: github
  owner: ${UPDATE_FEED!.owner}
  repo: ${UPDATE_FEED!.repo}
  releaseType: release
`,
    );
  });

  it('stays off without a release feed, outside the installed app, or when the setting is off', async () => {
    const b = backend();
    const make = (o: Partial<ConstructorParameters<typeof Updater>[0]>) =>
      new Updater({ feed, packaged: true, enabled: () => true, backend: async () => b, log, ...o });
    expect(make({ feed: null }).describe()).toBe('Updates are off until the project publishes releases.');
    expect(make({ packaged: false }).describe()).toBe('Updates work in the installed app only.');
    expect(make({ enabled: () => false }).describe()).toBe('Update checks are off in Settings.');
    await make({ feed: null }).start();
    expect(b.checkForUpdates).not.toHaveBeenCalled();
    expect(make({ feed: null }).installOnExit(true)).toBe(false);
  });

  it('checks on start, downloads in the background and reports the ready version', async () => {
    const b = backend();
    const onChange = vi.fn();
    const { t, every } = timer();
    const u = new Updater({
      feed,
      packaged: true,
      enabled: () => true,
      backend: async () => b,
      log,
      onChange,
      every,
    });
    expect(u.describe()).toBe('The app checks for updates when it starts and every few hours.');
    await u.start();
    expect(b.setFeedURL).toHaveBeenCalledWith(feed);
    expect(b.autoDownload).toBe(true);
    expect(b.autoInstallOnAppQuit).toBe(false);
    expect(t.ms).toBe(CHECK_EVERY_MS);
    expect(onChange).toHaveBeenCalledWith({
      text: 'Version 0.2.0 is ready and installs when you quit.',
      ready: '0.2.0',
    });
    // once a version is ready, later checks stop
    t.fn!();
    expect(b.checkForUpdates).toHaveBeenCalledTimes(1);
  });

  it('checks again on the timer while nothing is ready, unless the setting is turned off', async () => {
    const b = { ...backend(), checkForUpdates: vi.fn(async () => null) };
    let on = true;
    const { t, every } = timer();
    const u = new Updater({ feed, packaged: true, enabled: () => on, backend: async () => b, log, every });
    await u.start();
    await u.start();
    t.fn!();
    expect(b.checkForUpdates).toHaveBeenCalledTimes(2);
    on = false;
    t.fn!();
    expect(b.checkForUpdates).toHaveBeenCalledTimes(2);
  });

  it('starts when the setting is turned on after launch', async () => {
    const b = backend();
    let on = false;
    const u = new Updater({
      feed,
      packaged: true,
      enabled: () => on,
      backend: async () => b,
      log,
      every: timer().every,
    });
    await u.start();
    expect(b.checkForUpdates).not.toHaveBeenCalled();
    on = true;
    await u.start();
    expect(b.checkForUpdates).toHaveBeenCalledTimes(1);
  });

  it('installs a ready version silently on exit, restarting only when asked', async () => {
    const b = backend();
    const u = new Updater({
      feed,
      packaged: true,
      enabled: () => true,
      backend: async () => b,
      log,
      every: timer().every,
    });
    expect(u.installOnExit(false)).toBe(false);
    await u.start();
    expect(u.installOnExit(false)).toBe(true);
    expect(b.quitAndInstall).toHaveBeenLastCalledWith(true, false);
    u.installOnExit(true);
    expect(b.quitAndInstall).toHaveBeenLastCalledWith(true, true);
  });

  it('logs a failed check and keeps running', async () => {
    const u = new Updater({
      feed,
      packaged: true,
      enabled: () => true,
      backend: async () => ({
        ...backend(),
        checkForUpdates: async () => Promise.reject(new Error('offline')),
      }),
      log,
      every: timer().every,
    });
    await expect(u.start()).resolves.toBeUndefined();
    expect(log.warn).toHaveBeenCalled();
  });
});
