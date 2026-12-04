import { expect, test } from '@playwright/test';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { allowClaudeChanges, callJson, connectLikeClaude, desktopConfig, textOf } from './claude-client';
import {
  ASK_HOTKEY,
  bindHotkey,
  FakeGame,
  GAME_TITLE,
  hook,
  launchApp,
  shootOverlay,
  type Launched,
} from './harness';

let L: Launched;
// another app window the player works in; the app looks for a game title that no window has
let other: FakeGame;
const errors: string[] = [];
let client: Client | null = null;

test.beforeAll(async () => {
  L = await launchApp({ DIVBELT_GAME_TITLE: `${GAME_TITLE} not running` });
  L.appPage.on('pageerror', (e) => errors.push(`app: ${e.message}`));
  L.overlay.on('pageerror', (e) => errors.push(`overlay: ${e.message}`));
  other = await FakeGame.start();
});

test.afterAll(async () => {
  await client?.close().catch(() => undefined);
  await L?.app.close();
  await other?.stop();
});

test('debug mode shows the overlay without the game, so the player can ask Claude from any window', async () => {
  test.setTimeout(120_000);
  const page = L.appPage;
  await page.setViewportSize({ width: 1240, height: 900 });
  await allowClaudeChanges(page);
  const c = await connectLikeClaude(await desktopConfig(page));
  client = c.client;

  // without the game the overlay stays hidden
  expect(await hook<{ found: boolean }>(L.app, 'gameState')).toMatchObject({ found: false });
  expect(await hook<boolean>(L.app, 'overlayVisible')).toBe(false);

  await page.getByTestId('nav-settings').click();
  const debug = page.getByTestId('setting-debugMode');
  await expect(debug).toContainText('Debug mode');
  await debug.screenshot({ path: 'test-results/shots/debug-mode-setting.png' });
  await page.getByTestId('setting-debugMode-input').click();
  await bindHotkey(page, 'claude/ask', 'Control+Alt+Shift+J', ASK_HOTKEY.label);

  // the overlay covers the main screen's work area
  await expect.poll(() => hook<boolean>(L.app, 'overlayVisible')).toBe(true);
  const area = await L.app.evaluate(({ screen }) => screen.getPrimaryDisplay().workArea);
  expect(await hook(L.app, 'overlayBounds')).toEqual(area);
  // the overlay still lets every click through
  expect(await hook<string | null>(L.app, 'interactivePanel')).toBeNull();

  const waiting = callJson<{ question: string }>(client, 'claude_next_question', { timeoutSeconds: 55 });

  // the player works in another window and presses the hotkey there
  await other.send({ focus: true });
  await expect.poll(async () => (await other.send({}), other.focused)).toBe(true);
  await other.press(ASK_HOTKEY.key, ASK_HOTKEY.mods);
  const box = L.overlay.getByTestId('claude-ask');
  await expect(box).toBeVisible();
  await expect(L.overlay.getByTestId('claude-ask-status')).toHaveText('Listening');
  await expect(L.overlay.getByTestId('claude-ask-input')).toBeFocused();
  // the box has the keyboard, not the other window
  await expect.poll(async () => (await other.send({}), other.focused)).toBe(false);
  await shootOverlay(L.app, 'test-results/shots/debug-mode-ask.png');
  const otherKeys = await other.keys();

  // a dictation app types the question and presses Enter
  await other.type('chaos to exalt price\n');
  expect(await waiting).toMatchObject({ question: 'chaos to exalt price' });
  await expect(box).toBeHidden();
  expect(await other.keys()).toBe(otherKeys);
  // the overlay stays on the screen after the box gives the keyboard back
  await expect.poll(() => hook<boolean>(L.app, 'overlayVisible')).toBe(true);

  const said = await client.callTool({
    name: 'claude_say',
    arguments: { text: '1 Chaos Orb is about 31.7 Exalted Orbs.', tone: 'good' },
  });
  expect(textOf(said)).toBe('Shown over the game for 20 seconds.');
  await expect(L.overlay.getByTestId('claude-panel-asked')).toHaveText('You: chaos to exalt price');
  await expect(L.overlay.getByTestId('claude-panel-text')).toHaveText(
    '1 Chaos Orb is about 31.7 Exalted Orbs.',
  );
  expect(await hook<boolean>(L.app, 'overlayVisible')).toBe(true);
  await shootOverlay(L.app, 'test-results/shots/debug-mode-answer.png');

  // the player opens the box, then clicks back into the other window; the box stays on the screen
  await other.press(ASK_HOTKEY.key, ASK_HOTKEY.mods);
  await expect(L.overlay.getByTestId('claude-ask-input')).toBeFocused();
  await other.send({ focus: true });
  await expect.poll(async () => (await other.send({}), other.focused)).toBe(true);
  await expect.poll(() => hook<boolean>(L.app, 'overlayVisible')).toBe(true);
  await expect(box).toBeVisible();
  await other.press(ASK_HOTKEY.key, ASK_HOTKEY.mods);
  await expect(box).toBeHidden();
  expect(await hook<boolean>(L.app, 'overlayVisible')).toBe(true);

  // open, close with the hotkey, open again: the box comes back every time
  for (let i = 0; i < 2; i++) {
    await other.send({ focus: true });
    await expect.poll(async () => (await other.send({}), other.focused)).toBe(true);
    await other.press(ASK_HOTKEY.key, ASK_HOTKEY.mods);
    await expect(L.overlay.getByTestId('claude-ask-input')).toBeFocused();
    await expect.poll(() => hook<boolean>(L.app, 'overlayVisible')).toBe(true);
    await other.press(ASK_HOTKEY.key, ASK_HOTKEY.mods);
    await expect(box).toBeHidden();
    await expect.poll(() => hook<boolean>(L.app, 'overlayVisible')).toBe(true);
  }

  // debug mode off hides the overlay again
  await page.getByTestId('settings-tab-general').click();
  await page.getByTestId('setting-debugMode-input').click();
  await expect.poll(() => hook<boolean>(L.app, 'overlayVisible')).toBe(false);
  expect(await hook<string[]>(L.app, 'pasted')).toEqual([]);
  expect(errors).toEqual([]);
});
