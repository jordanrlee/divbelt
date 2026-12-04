import type { Locator, Page } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APP_DIR, FakeGame, focusGame, hook, launchApp, writeNextItem, type Launched } from './harness';

/** Where the how-to videos of the Help drawer live. */
export const VIDEO_DIR = join(APP_DIR, '../../plugins/help/videos');

const ROOT = process.cwd();
/** The text of an item fixture, such as `item('omen')`. */
export const item = (name: string) =>
  readFileSync(join(ROOT, 'packages/item-parser/test/fixtures', `${name}.txt`), 'utf8');
/** A Path of Building code fixture, such as `buildCode('c75wj0yu')`. */
export const buildCode = (id: string) =>
  readFileSync(join(ROOT, 'packages/build/test/fixtures', `maxroll-${id}.txt`), 'utf8');

/** A target is a test id, or a CSS selector when it starts with `#`, `.` or `[`. */
const selector = (t: string) => (/^[#.[]/.test(t) ? t : `[data-testid="${t}"]`);

/** A control: a test id (or a CSS selector starting with `#`, `.` or `[`), or any locator. */
export type Target = string | Locator;

export interface ClipCtx {
  L: Launched;
  page: Page;
  game: FakeGame;
  /** Shows a caption and outlines the targets; no text or no targets clears them. */
  say(text: string, targets?: Target[], pad?: number): Promise<void>;
  /** Waits, so the viewer can read. */
  hold(ms: number): Promise<void>;
  /** Opens a tool page from the sidebar, as a player does. */
  open(navKey: string): Promise<void>;
  /** Moves the cursor to a control and clicks it. */
  click(target: Target): Promise<void>;
  /** Clicks a field and types into it key by key. */
  type(target: Target, text: string): Promise<void>;
  /** Clicks a field and puts the whole text in at once, such as a paste. */
  paste(target: Target, text: string): Promise<void>;
  /** Presses the hotkey action of a tool with an item under the cursor in the fake game. */
  fire(action: string, itemText?: string): Promise<void>;
  /** Appends chat or info lines to the game log the app follows, as the game writes them. */
  log(...bodies: string[]): void;
  /** Appends the two lines the game writes when the character enters an area, such as `G1_2` named Clearfell. */
  area(level: number, areaId: string, name: string): void;
  /** Draws the overlay panel inside the app window; call again for a newer state. */
  panel(panelId: string): Promise<void>;
  /** Removes the drawn overlay panel. */
  hidePanel(): Promise<void>;
}

export interface Clip {
  /** The guide id, which is the video file name. */
  id: string;
  /** Extra environment for the app. */
  env?: Record<string, string>;
  run(c: ClipCtx): Promise<void>;
}

async function showCursor(page: Page) {
  await page.evaluate(`(() => {
    const dot = document.createElement('div');
    dot.style.cssText =
      'position:fixed;z-index:2147483647;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;' +
      'background:rgba(255,255,255,0.35);border:2px solid #fff;pointer-events:none;left:-50px;top:-50px;' +
      'transition:transform 120ms';
    document.body.appendChild(dot);
    addEventListener('mousemove', (e) => {
      dot.style.left = e.clientX + 'px';
      dot.style.top = e.clientY + 'px';
    });
    addEventListener('mousedown', () => (dot.style.transform = 'scale(0.7)'));
    addEventListener('mouseup', () => (dot.style.transform = 'scale(1)'));
  })()`);
}

/** Rewrites any Windows user folder in the page text, so no clip shows a real user name. */
async function scrubPaths(page: Page) {
  // the backslash is built from its char code, so no escaping layer can change the pattern
  await page.evaluate(`(() => {
    const bs = String.fromCharCode(92);
    const re = new RegExp('([A-Za-z]):' + bs + bs + 'Users' + bs + bs + '[^' + bs + bs + 's"<>' + bs + "'" + ']+', 'g');
    const fix = (root) => {
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const t = n.nodeValue;
        const r = t.replace(re, (m, d) => d + ':' + bs + 'Users' + bs + 'Player');
        if (r !== t) n.nodeValue = r;
      }
    };
    fix(document.body);
    new MutationObserver(() => fix(document.body)).observe(document.body, {
      childList: true, subtree: true, characterData: true,
    });
  })()`);
}

async function setCaption(page: Page, text: string) {
  await page.evaluate(`((t) => {
    let el = document.getElementById('ek-caption');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ek-caption';
      el.style.cssText =
        'position:fixed;z-index:2147483645;left:268px;bottom:28px;max-width:560px;padding:14px 20px;' +
        'border-radius:14px;background:rgba(0,0,0,0.9);border:1px solid rgba(255,255,255,0.18);' +
        'color:#fff;font:700 21px/1.3 Nunito,system-ui,sans-serif;pointer-events:none;';
      document.body.appendChild(el);
    }
    el.textContent = t;
    el.style.display = t ? 'block' : 'none';
  })(${JSON.stringify(text)})`);
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function setHighlight(page: Page, rects: Rect[], pad: number) {
  await page.evaluate(`((rects, pad) => {
    if (!document.getElementById('ek-pulse-style')) {
      const st = document.createElement('style');
      st.id = 'ek-pulse-style';
      st.textContent =
        '@keyframes ek-pulse{0%,100%{box-shadow:0 0 0 0 rgba(255,210,74,.55),0 0 18px rgba(255,210,74,.45)}' +
        '50%{box-shadow:0 0 0 7px rgba(255,210,74,0),0 0 26px rgba(255,210,74,.7)}}';
      document.head.appendChild(st);
    }
    const old = document.getElementById('ek-highlight');
    if (old) old.remove();
    if (rects.length === 0) return;
    const left = Math.min(...rects.map((r) => r.x)) - pad;
    const top = Math.min(...rects.map((r) => r.y)) - pad;
    const right = Math.max(...rects.map((r) => r.x + r.width)) + pad;
    const bottom = Math.max(...rects.map((r) => r.y + r.height)) + pad;
    const el = document.createElement('div');
    el.id = 'ek-highlight';
    el.style.cssText =
      'position:fixed;z-index:2147483644;pointer-events:none;left:' + left + 'px;top:' + top + 'px;width:' +
      (right - left) + 'px;height:' + (bottom - top) + 'px;border:3px solid #ffd24a;border-radius:14px;' +
      'animation:ek-pulse 1.1s ease-in-out infinite;';
    document.body.appendChild(el);
  })(${JSON.stringify(rects)}, ${pad})`);
}

async function mirror(L: Launched, panelId: string) {
  const box = await L.overlay.getByTestId(panelId).boundingBox();
  if (!box) throw new Error(`${panelId} is not on screen`);
  const png = await hook<string>(L.app, 'captureOverlay');
  await L.appPage.evaluate(`((png, box) => {
    let el = document.getElementById('ek-mirror');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ek-mirror';
      document.body.appendChild(el);
    }
    el.style.cssText =
      'position:fixed;z-index:2147483646;pointer-events:none;top:56px;right:24px;' +
      'width:' + box.width + 'px;height:' + box.height + 'px;border-radius:18px;background:url(data:image/png;base64,' +
      png + ') -' + box.x + 'px -' + box.y + 'px no-repeat, #0c0c0d';
  })(${JSON.stringify(png)}, ${JSON.stringify(box)})`);
}

const locOf = (page: Page, t: Target): Locator =>
  (typeof t === 'string' ? page.locator(selector(t)) : t).first();

async function moveTo(page: Page, t: Target) {
  const loc = locOf(page, t);
  await loc.scrollIntoViewIfNeeded();
  const box = await loc.boundingBox();
  if (!box) throw new Error(`${String(t)} is not on screen`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 30 });
  await page.waitForTimeout(500);
}

/** Cuts the launch time off the start of a recording with ffmpeg (FFMPEG, or `ffmpeg` on the path); without ffmpeg the recording is copied as it is. */
function trimLead(from: string, to: string, seconds: number) {
  const ffmpeg = process.env.FFMPEG ?? 'ffmpeg';
  const run = spawnSync(
    ffmpeg,
    [
      '-v',
      'error',
      '-y',
      '-ss',
      String(Math.max(0, seconds)),
      '-i',
      from,
      '-an',
      '-c:v',
      'libvpx',
      '-b:v',
      '1800k',
      '-crf',
      '12',
      to,
    ],
    { stdio: 'ignore' },
  );
  if (run.status !== 0) copyFileSync(from, to);
}

/** Records one clip and saves it as the video of its guide. */
export async function recordClip(clip: Clip): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'divbelt-video-'));
  const launched = Date.now();
  const L = await launchApp(clip.env ?? {}, { recordVideoDir: dir });
  // the overlay shows only while the game has focus
  const game = await FakeGame.start();
  await focusGame(L.app, game);
  const page = L.appPage;
  await page.setViewportSize({ width: 1280, height: 720 });
  await showCursor(page);
  await scrubPaths(page);
  await page.mouse.move(640, 360);
  const lead = (Date.now() - launched) / 1000;
  const c: ClipCtx = {
    L,
    page,
    game,
    async say(text, targets = [], pad = 8) {
      await setCaption(page, text);
      const rects: Rect[] = [];
      for (const t of targets) {
        const box = await locOf(page, t).boundingBox();
        if (box) rects.push(box);
      }
      await setHighlight(page, rects, pad);
    },
    hold: (ms) => page.waitForTimeout(ms),
    async open(navKey) {
      const group = page.locator('[data-testid^="nav-group-"][aria-expanded="false"]');
      const item = page.getByTestId(`nav-${navKey}`);
      for (let i = 0; i < 6 && (await item.count()) === 0; i++) {
        const g = group.first();
        if ((await g.count()) === 0) break;
        await g.click();
        await page.waitForTimeout(300);
      }
      await moveTo(page, `nav-${navKey}`);
      await setHighlight(page, [], 0);
      await page.mouse.down();
      await page.waitForTimeout(100);
      await page.mouse.up();
      await page.waitForTimeout(700);
    },
    async click(target) {
      await moveTo(page, target);
      await page.mouse.down();
      await page.waitForTimeout(100);
      await page.mouse.up();
      await page.waitForTimeout(400);
    },
    async type(target, text) {
      await moveTo(page, target);
      await page.mouse.down();
      await page.mouse.up();
      await locOf(page, target).fill('');
      await locOf(page, target).pressSequentially(text, { delay: 220 });
    },
    async paste(target, text) {
      await moveTo(page, target);
      await page.mouse.down();
      await page.mouse.up();
      await locOf(page, target).fill(text);
    },
    async fire(action, itemText) {
      await focusGame(L.app, game);
      if (itemText !== undefined) writeNextItem(L.fakeKeys, itemText);
      await hook(L.app, 'fireHotkey', action);
    },
    log(...bodies) {
      const pad = (n: number) => String(n).padStart(2, '0');
      const stamp = () => {
        const d = new Date(Date.now() - 60_000);
        return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      };
      appendFileSync(
        join(L.userData, 'Client.txt'),
        bodies.map((b) => `${stamp()} 1 a [INFO Client 1] ${b}\n`).join(''),
      );
    },
    area(level, areaId, name) {
      const pad = (n: number) => String(n).padStart(2, '0');
      const d = new Date(Date.now() - 60_000);
      const t = `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      appendFileSync(
        join(L.userData, 'Client.txt'),
        `${t} 1 a [DEBUG Client 1] Generating level ${level} area "${areaId}" with seed 1
${t} 1 a [INFO Client 1] [SCENE] Set Source [${name}]
`,
      );
    },
    panel: (panelId) => mirror(L, panelId),
    async hidePanel() {
      await page.evaluate(`(() => { const e = document.getElementById('ek-mirror'); if (e) e.remove(); })()`);
    },
  };
  try {
    await clip.run(c);
    await c.say('');
    await page.waitForTimeout(600);
  } finally {
    const video = page.video();
    await L.app.close();
    await game.stop();
    if (video) trimLead(await video.path(), join(VIDEO_DIR, `${clip.id}.webm`), lead - 0.3);
  }
}
