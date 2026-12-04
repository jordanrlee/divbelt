import { expect, test } from '@playwright/test';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { FakeGame, focusGame, hook, launchApp, shootOverlay, waitFor, type Launched } from './harness';

let game: FakeGame;
let L: Launched;
const errors: string[] = [];
const SHOTS = 'test-results/shots';

test.beforeAll(async () => {
  L = await launchApp();
  L.appPage.on('pageerror', (e) => errors.push(`app: ${e.message}`));
  L.overlay.on('pageerror', (e) => errors.push(`overlay: ${e.message}`));
  game = await FakeGame.start();
  await focusGame(L.app, game);
});

test.afterAll(async () => {
  await L?.app.close();
  await game?.stop();
});

const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (plusSec: number) => {
  const d = new Date(Date.now() + plusSec * 1000);
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};
let tick = 0;
/** Appends chat lines to the Client.txt the app follows, as the game writes them. */
const writeChat = (...bodies: string[]) =>
  appendFileSync(
    join(L.userData, 'Client.txt'),
    bodies.map((b) => `${stamp(tick++ - 120)} 1 a [INFO Client 1] ${b}\n`).join(''),
  );
const clipboard = () => hook<string>(L.app, 'clipboard');
const expectClipboard = (want: string) =>
  waitFor(clipboard, (c) => c === want, 5000).then((c) => expect(c).toBe(want));

test('chat lines from Client.txt show in the log, grouped by partner and channel', async () => {
  writeChat(
    '@From Buyer_One: Hi, I would like to buy your Divine Orb listed for 1 exalted in Standard (stash tab "~price"; position: left 1, top 2)',
    '@To Buyer_One: Sure, one moment',
    '%Carrylead: Party up, run starts in two minutes',
    '&<CARRY> Guildie: anyone up for a boss kill?',
    '#Shouter: global chat is not kept by default',
    ': You have entered Clearfell Encampment.',
    '%Partymate: ready when you are',
  );
  await L.appPage.setViewportSize({ width: 1240, height: 900 });
  await L.appPage.getByTestId('nav-tool:chat-log/chat').click();
  const list = L.appPage.getByTestId('chat-convo-list');
  await expect(list.getByRole('button')).toHaveCount(3, { timeout: 15_000 });
  await expect(L.appPage.getByTestId('chat-convo-party')).toBeVisible();
  await expect(L.appPage.getByTestId('chat-convo-guild')).toBeVisible();
  await expect(L.appPage.getByTestId('chat-convo-whisper:buyer_one')).toBeVisible();
  await expect(L.appPage.getByTestId('chat-convo-global')).toHaveCount(0);

  // a new whisper after the page is open shows as unread
  writeChat('@From <CARRY> Raider: wts Xesht kill? how much');
  await expect(L.appPage.getByTestId('chat-unread-whisper:raider')).toBeVisible();
  await expect(L.appPage.getByTestId('chat-unread-whisper:raider')).toHaveText('1');
  await expect(L.appPage.getByTestId('chat-unread-guild')).toHaveText('1');
  await L.appPage.waitForTimeout(500);
  await L.appPage.screenshot({ path: `${SHOTS}/chat-log-page.png`, fullPage: true });
});

test('reply, quick reply and invite copy the right text', async () => {
  const page = L.appPage;
  await page.getByTestId('chat-convo-whisper:buyer_one').click();
  const thread = page.getByTestId('chat-thread');
  await expect(thread).toContainText('Buyer_One');
  await expect(thread).toContainText('Whisper, 2 lines');

  await page.getByTestId('chat-draft').fill('Ready, invite sent');
  await page.getByTestId('chat-copy-reply').click();
  await expectClipboard('@Buyer_One Ready, invite sent');
  await expect(page.getByTestId('chat-copied')).toHaveText('Copied - press Enter, Ctrl+V, Enter');

  await page.getByTestId('chat-quick-0').click();
  await expectClipboard('@Buyer_One One moment');

  await page.getByTestId('chat-thread-invite').click();
  await expectClipboard('/invite Buyer_One');

  const first = page.getByTestId('chat-thread-lines').locator('[data-chat-line]').first();
  await first.hover();
  await page.waitForTimeout(300);
  await thread.screenshot({ path: `${SHOTS}/chat-log-thread.png` });
  await first.locator('[data-testid$="-copy"]').click();
  await expectClipboard(
    'Hi, I would like to buy your Divine Orb listed for 1 exalted in Standard (stash tab "~price"; position: left 1, top 2)',
  );

  await page.getByTestId('chat-convo-party').click();
  await page.getByTestId('chat-draft').fill('');
  const partyLine = page.getByTestId('chat-thread-lines').locator('[data-chat-line]').last();
  await partyLine.hover();
  await partyLine.locator('[data-testid$="-reply"]').click();
  await expectClipboard('%');
  await partyLine.locator('[data-testid$="-kick"]').click();
  await expectClipboard('/kick Partymate');
});

test('search and the channel filter narrow the conversations', async () => {
  const page = L.appPage;
  const list = page.getByTestId('chat-convo-list');
  await page.getByTestId('chat-search').fill('boss kill');
  await expect(list.getByRole('button')).toHaveCount(1);
  await expect(page.getByTestId('chat-convo-guild')).toBeVisible();
  await page.getByTestId('chat-search').fill('');
  await page.getByTestId('chat-channel').locator('..').click();
  await page.getByRole('option', { name: 'Whispers' }).click();
  await expect(list.getByRole('button')).toHaveCount(2);
  await page.getByTestId('chat-channel').locator('..').click();
  await page.getByRole('option', { name: 'All channels' }).click();
  await expect(list.getByRole('button')).toHaveCount(4);
});

test('a custom message hotkey copies the message and shows the note over the game', async () => {
  const page = L.appPage;
  await expect(page.getByTestId('chat-custom-text-1')).toHaveValue('Wait until I say');
  await expect(page.getByTestId('chat-custom-text-2')).toHaveValue('Everybody zone in');
  await expect(page.getByTestId('chat-custom-text-3')).toHaveValue("Zone in but don't move");
  await page.getByTestId('chat-custom-key-1').click();
  await page.keyboard.press('Control+Alt+F9');
  await expect(page.getByTestId('chat-custom-key-1')).toHaveText('Ctrl+Alt+F9');
  const keys = await hook<{ bindings: Array<{ id: string; hotkey: string | null }> }>(L.app, 'hotkeys');
  expect(keys.bindings.find((b) => b.id === 'chat-log/custom-1')?.hotkey).toBe('Ctrl+Alt+F9');
  await page.getByTestId('chat-custom').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.getByTestId('chat-custom').screenshot({ path: `${SHOTS}/chat-log-custom.png` });
  await page.getByTestId('chat-quick-edit').scrollIntoViewIfNeeded();
  await page.getByTestId('chat-quick-edit').screenshot({ path: `${SHOTS}/chat-log-quick.png` });

  await focusGame(L.app, game);
  await hook(L.app, 'fireHotkey', 'chat-log/custom-1');
  await expectClipboard('%Wait until I say');
  const toast = L.overlay.getByTestId('chat-toast');
  await expect(toast).toHaveText('Copied - press Enter, Ctrl+V, Enter');
  await L.overlay.waitForTimeout(400);
  await shootOverlay(L.app, `${SHOTS}/chat-log-toast.png`);
  await expect(toast).toHaveCount(0, { timeout: 5000 });

  await hook(L.app, 'fireHotkey', 'chat-log/reply-last');
  await expectClipboard('@Raider ');
});

test('the overlay panel lists conversations and copies a quick reply', async () => {
  writeChat('@From Newbuyer: is the carry still on tonight?');
  await focusGame(L.app, game);
  await hook(L.app, 'fireHotkey', 'chat-log/toggle');
  const panel = L.overlay.getByTestId('chat-panel');
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('chat-unread-whisper:newbuyer')).toHaveText('1');
  await expect(panel.getByTestId('chat-panel-unread')).toHaveText('1 unread');
  await expect(panel.getByTestId('chat-convo-whisper:raider')).toBeVisible();
  await expect(panel.getByTestId('chat-panel-custom-2')).toHaveText('Everybody zone in');
  await L.overlay.waitForTimeout(500);
  await shootOverlay(L.app, `${SHOTS}/chat-log-panel.png`);

  await panel.getByTestId('chat-convo-whisper:raider').click();
  await expect(panel).toContainText('wts Xesht kill? how much');
  await L.overlay.waitForTimeout(400);
  await shootOverlay(L.app, `${SHOTS}/chat-log-panel-thread.png`);
  await panel.getByTestId('chat-panel-quick-1').click();
  await expectClipboard('@Raider Sold, sorry');
  // the copy closes the panel and hands focus back to the game
  await expect(panel).toHaveCount(0, { timeout: 5000 });
});

test('the app never types or pastes into the game', async () => {
  expect(await hook<string[]>(L.app, 'pasted')).toEqual([]);
});

test('clear empties the history', async () => {
  const page = L.appPage;
  await page.getByTestId('chat-clear').click();
  await page.getByTestId('chat-confirm-clear').click();
  await expect(page.getByTestId('chat-convo-list')).toContainText('No chat yet');
});

test('no window reported an error', () => {
  expect(errors).toEqual([]);
});
