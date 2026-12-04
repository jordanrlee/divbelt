import { _electron as electron, expect, type ElectronApplication, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

export const APP_DIR = resolve(fileURLToPath(new URL('.', import.meta.url)), '../apps/desktop');
/** Unique per test process, so a game window left by another run is never attached. */
export const GAME_TITLE = `DivBelt fake game ${process.pid}`;
const ELECTRON = join(APP_DIR, 'node_modules/electron/dist/electron.exe');

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The fake game window process; commands go to its localhost port, replies carry its bounds. */
export class FakeGame {
  bounds: Rect = { x: 0, y: 0, width: 0, height: 0 };

  private constructor(
    private readonly proc: ChildProcess,
    private readonly port: number,
  ) {}

  static async start(bounds: Rect = { x: 120, y: 80, width: 1280, height: 720 }): Promise<FakeGame> {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      DIVBELT_GAME_TITLE: GAME_TITLE,
      FAKE_GAME_BOUNDS: JSON.stringify(bounds),
    };
    delete env.ELECTRON_RUN_AS_NODE;
    const proc = spawn(ELECTRON, [join(APP_DIR, 'harness/fake-game.cjs')], {
      env,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const ready = await new Promise<{ port: number; bounds: Rect }>((ok, fail) => {
      const t = setTimeout(() => fail(new Error('fake game did not start')), 20_000);
      createInterface({ input: proc.stdout! }).on('line', (line) => {
        try {
          const o = JSON.parse(line) as { ready?: boolean; port: number; bounds: Rect };
          if (o.ready) {
            clearTimeout(t);
            ok(o);
          }
        } catch {
          // chromium noise on stdout
        }
      });
    });
    const game = new FakeGame(proc, ready.port);
    game.bounds = ready.bounds;
    return game;
  }

  focused = false;

  async send(cmd: Record<string, unknown>): Promise<Rect> {
    const res = await fetch(`http://127.0.0.1:${this.port}/`, { method: 'POST', body: JSON.stringify(cmd) });
    const o = (await res.json()) as { bounds: Rect; focused: boolean; error?: string };
    if (o.error) throw new Error(o.error);
    this.bounds = o.bounds;
    this.focused = o.focused;
    return o.bounds;
  }

  /** Presses OS keys for the text, as a dictation app does: a-z, 0-9, space, and Enter for a new line. */
  async type(text: string): Promise<void> {
    await this.send({ type: text });
  }

  /** Presses one OS key with modifiers, as the player presses a hotkey, such as ("Q", ["Alt"]). */
  async press(key: string, mods: string[] = []): Promise<void> {
    await this.send({ press: { key, mods } });
  }

  /** Every key the game window received, with named keys in brackets. */
  async keys(): Promise<string> {
    const res = await fetch(`http://127.0.0.1:${this.port}/`, { method: 'POST', body: '{}' });
    return ((await res.json()) as { keys: string }).keys;
  }

  async stop(): Promise<void> {
    await this.send({ close: true }).catch(() => undefined);
    await new Promise((r) => setTimeout(r, 300));
    this.proc.kill();
  }
}

export interface Launched {
  app: ElectronApplication;
  appPage: Page;
  overlay: Page;
  userData: string;
  fakeKeys: string;
}

/** Starts the built app (or a packaged executable) on a fresh profile, attached to the fake game, with fake key presses. */
export async function launchApp(
  extraEnv: Record<string, string> = {},
  opts: { keepTour?: boolean; executable?: string; recordVideoDir?: string } = {},
): Promise<Launched> {
  const userData = mkdtempSync(join(tmpdir(), 'divbelt-e2e-'));
  const fakeKeys = join(userData, 'fake-keys');
  mkdirSync(fakeKeys, { recursive: true });
  const clientLog = join(userData, 'Client.txt');
  writeFileSync(clientLog, '');
  // a Documents folder with the game folder and one filter, so no test reads the real one
  const documents = join(userData, 'Documents');
  const gameDocs = join(documents, 'My Games', 'Path of Exile 2');
  mkdirSync(gameDocs, { recursive: true });
  copyFileSync(
    join(APP_DIR, '../../packages/filter/test/fixtures/sample.filter'),
    join(gameDocs, 'Sample.filter'),
  );
  // an empty install folder, so no test reads the real game
  const gameFolder = join(userData, 'Game');
  mkdirSync(gameFolder, { recursive: true });
  const app = await electron.launch({
    executablePath: opts.executable ?? ELECTRON,
    args: opts.executable ? [] : [APP_DIR],
    timeout: 30_000,
    ...(opts.recordVideoDir && {
      recordVideo: { dir: opts.recordVideoDir, size: { width: 1280, height: 720 } },
    }),
    env: {
      ...process.env,
      DIVBELT_TEST: '1',
      DIVBELT_USER_DATA: userData,
      DIVBELT_GAME_TITLE: GAME_TITLE,
      DIVBELT_FAKE_KEYS: fakeKeys,
      DIVBELT_CLIENT_LOG: clientLog,
      DIVBELT_DOCUMENTS: documents,
      DIVBELT_GAME_FOLDER: gameFolder,
      // no Path of Building install, so no test reads the real one
      DIVBELT_POB_DIR: join(userData, 'Path of Building'),
      ...extraEnv,
    },
  });
  const pages = async () => {
    for (let i = 0; i < 100; i++) {
      const ws = app.windows();
      const overlay = ws.find((w) => w.url().includes('overlay.html'));
      const appPage = ws.find((w) => w.url().includes('app.html'));
      if (overlay && appPage) return { overlay, appPage };
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('app windows did not open');
  };
  const { overlay, appPage } = await pages();
  await appPage.waitForLoadState('domcontentloaded');
  await overlay.waitForLoadState('domcontentloaded');
  if (!opts.keepTour) await skipTour(appPage);
  return { app, appPage, overlay, userData, fakeKeys };
}

/** The Ask Claude hotkey the tests press; an installed DivBelt on this computer holds the default Alt+Q. */
export const ASK_HOTKEY = { label: 'Ctrl+Alt+Shift+J', key: 'J', mods: ['Ctrl', 'Alt', 'Shift'] };

/** Binds a hotkey in Settings, Hotkeys as a user does: click the field, press the keys. */
export async function bindHotkey(appPage: Page, id: string, keys: string, label: string): Promise<void> {
  await appPage.getByTestId('nav-settings').click();
  await appPage.getByTestId('settings-tab-hotkeys').click();
  const input = appPage.getByTestId(`hotkey-input-${id}`);
  await input.click();
  await appPage.keyboard.press(keys);
  await expect(input).toHaveText(label);
}

/** Skips the first-run tour as a user does, so a spec starts on a clear app window. */
export async function skipTour(appPage: Page): Promise<void> {
  await appPage.getByTestId('tour-skip').click({ timeout: 20_000 });
  await appPage.getByTestId('tour').waitFor({ state: 'detached' });
}

/** Calls a test hook in the app's main process. */
export function hook<T>(app: ElectronApplication, name: string, ...args: unknown[]): Promise<T> {
  return app.evaluate(
    (_electron, [n, a]) => {
      const h = (globalThis as unknown as { __divbeltTest: Record<string, (...x: unknown[]) => unknown> })
        .__divbeltTest;
      return h[n as string]!(...(a as unknown[])) as never;
    },
    [name, args] as const,
  ) as Promise<T>;
}

export function writeNextItem(fakeKeys: string, text: string): void {
  writeFileSync(join(fakeKeys, 'next-item.txt'), text);
}

/** Waits for the overlay to cover the given game bounds; a failure names every layer's bounds. */
export async function waitForOverlay(app: ElectronApplication, game: FakeGame, want: Rect): Promise<Rect> {
  try {
    return await waitFor(
      () => hook<Rect>(app, 'overlayBounds'),
      (b) => nearRect(b, want),
    );
  } catch (err) {
    const now = await game.send({});
    const tracker = await hook<unknown>(app, 'gameState');
    const visible = await hook<boolean>(app, 'overlayVisible');
    throw new Error(
      `${(err as Error).message}; wanted ${JSON.stringify(want)}; game now ${JSON.stringify(now)} ` +
        `focused ${game.focused}; tracker ${JSON.stringify(tracker)}; overlay visible ${visible}`,
      { cause: err },
    );
  }
}

export const nearRect = (a: Rect, b: Rect, tol = 2): boolean =>
  Math.abs(a.x - b.x) <= tol &&
  Math.abs(a.y - b.y) <= tol &&
  Math.abs(a.width - b.width) <= tol &&
  Math.abs(a.height - b.height) <= tol;

export async function waitFor<T>(
  fn: () => Promise<T>,
  ok: (v: T) => boolean,
  timeoutMs = 10_000,
): Promise<T> {
  const end = Date.now() + timeoutMs;
  let last: T = await fn();
  while (!ok(last)) {
    if (Date.now() > end) throw new Error(`condition not met; last value ${JSON.stringify(last)}`);
    await new Promise((r) => setTimeout(r, 100));
    last = await fn();
  }
  return last;
}

/** Brings the fake game to the front and waits until the overlay shows over it. */
export async function focusGame(app: ElectronApplication, game: FakeGame): Promise<void> {
  // Windows refuses focus changes while the user types or clicks elsewhere, so retry into a pause
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, attempt * 500));
    await game.send({ focus: true });
    try {
      await waitFor(
        () => hook<boolean>(app, 'overlayVisible'),
        (v) => v,
        4000,
      );
      await waitFor(
        () => hook<{ focused: boolean }>(app, 'gameState'),
        (s) => s.focused,
        4000,
      );
      return;
    } catch {
      // the OS refused the focus change; try again
    }
  }
  throw new Error('the fake game could not be brought to the front');
}

/** Saves what the overlay window really shows, as composited by Electron. */
export async function shootOverlay(app: ElectronApplication, path: string): Promise<void> {
  const b64 = await hook<string>(app, 'captureOverlay');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.from(b64, 'base64'));
}
