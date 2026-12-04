import { expect, test } from '@playwright/test';
import {
  FakeGame,
  focusGame,
  hook,
  launchApp,
  nearRect,
  waitFor,
  waitForOverlay,
  type Launched,
  type Rect,
} from './harness';

let game: FakeGame;
let L: Launched;

test.beforeAll(async () => {
  L = await launchApp();
  game = await FakeGame.start();
  await focusGame(L.app, game);
});

test.afterAll(async () => {
  await L?.app.close();
  await game?.stop();
});

test('the overlay attaches to the game window and covers it', async () => {
  const state = await waitFor(
    () => hook<{ found: boolean }>(L.app, 'gameState'),
    (s) => s.found,
  );
  expect(state.found).toBe(true);
  const ob = await waitFor(
    () => hook<Rect>(L.app, 'overlayBounds'),
    (b) => nearRect(b, game.bounds),
  );
  expect(nearRect(ob, game.bounds)).toBe(true);
  expect(await hook<boolean>(L.app, 'overlayVisible')).toBe(true);
});

test('the overlay follows the game when it moves and resizes', async () => {
  // a focus while the game already has it taps Alt on the game, which must not change its client area
  await focusGame(L.app, game);
  const moved = await game.send({ move: { x: 260, y: 140 } });
  await waitForOverlay(L.app, game, moved);
  const resized = await game.send({ resize: { width: 1024, height: 640 } });
  const ob = await waitForOverlay(L.app, game, resized);
  expect(nearRect(ob, resized)).toBe(true);
});

test('a game capture leaves the overlay out and OCR reads the game text', async () => {
  // a capture holds only the part on screen, so the game must fit a small CI screen
  await game.send({ move: { x: 20, y: 20 } });
  const fit = await game.send({ resize: { width: 800, height: 500 } });
  await waitForOverlay(L.app, game, fit);
  await focusGame(L.app, game);
  // the picker covers the middle of the game, where the fake game prints its text
  await hook(L.app, 'fireHotkey', 'ascendancy-picker/picker');
  await expect(L.overlay.getByTestId('ap-panel')).toBeVisible();
  const shot = await hook<{ width: number; height: number; scale: number } | null>(L.app, 'captureGame');
  expect(shot).not.toBeNull();
  expect(shot!.width).toBe(Math.round(game.bounds.width * shot!.scale));
  expect(shot!.height).toBe(Math.round(game.bounds.height * shot!.scale));
  const lines = await hook<Array<{ text: string }> | null>(L.app, 'ocrGame');
  const text = (lines ?? []).map((l) => l.text.toLowerCase()).join(' | ');
  expect(text).toContain('fake game');
  expect(text).not.toContain('ascendancy');
  await hook(L.app, 'fireHotkey', 'ascendancy-picker/picker');
});

test('item art decodes to pixels for matching', async () => {
  const px = await hook<{ width: number; height: number; corner: number; center: number[] } | null>(
    L.app,
    'iconPixels',
    'Art/2DItems/Currency/CurrencyModValues.dds',
  );
  expect(px).not.toBeNull();
  expect(px!.width).toBeGreaterThan(20);
  expect(px!.height).toBeGreaterThan(20);
  // the art has a transparent corner and a colored middle
  expect(px!.corner).toBe(0);
  expect(Math.max(...px!.center)).toBeGreaterThan(40);
});

test('the overlay is click-through while no panel takes the mouse', async () => {
  expect(await hook<string | null>(L.app, 'interactivePanel')).toBeNull();
});

test('Client.txt lines become zone changes on the home page', async () => {
  await hook(L.app, 'feedLog', [
    '2026/11/29 12:00:00 1 a [DEBUG Client 1] Generating level 12 area "G1_13_1" with seed 1',
    '2026/11/29 12:00:01 1 a [INFO Client 1] [SCENE] Set Source [Ogham Farmlands]',
  ]);
  await expect(L.appPage.getByTestId('status-clientlog')).toContainText('Ogham Farmlands, area level 12');
  await expect(L.appPage.getByTestId('status-game')).toContainText(/In focus|Running/);
});

test('the app shell pages render without errors', async () => {
  const errors: string[] = [];
  L.appPage.on('pageerror', (e) => errors.push(e.message));
  await L.appPage.setViewportSize({ width: 1240, height: 820 });
  await L.appPage.screenshot({ path: 'test-results/shots/home.png' });
  for (const page of ['settings', 'logs', 'about']) {
    await L.appPage.getByTestId(`nav-${page}`).click();
    await L.appPage.waitForTimeout(250);
    await L.appPage.screenshot({ path: `test-results/shots/${page}.png` });
  }
  for (const tab of ['hotkeys', 'tools', 'backup']) {
    await L.appPage.getByTestId('nav-settings').click();
    await L.appPage.getByTestId(`settings-tab-${tab}`).click();
    await L.appPage.waitForTimeout(200);
    await L.appPage.screenshot({ path: `test-results/shots/settings-${tab}.png` });
  }
  expect(errors).toEqual([]);
});

test('the sidebar groups the tools and keeps Help in the footer', async () => {
  const page = L.appPage;
  await page.setViewportSize({ width: 1240, height: 820 });
  await page.getByTestId('nav-home').click();
  const footer = ['nav-tool:help/help', 'nav-tool:appearance/appearance', 'nav-settings', 'nav-about'];
  for (const id of footer) await expect(page.getByTestId(id)).toBeInViewport();
  await page.screenshot({ path: 'test-results/shots/sidebar.png' });

  const trade = page.getByTestId('nav-group-trade');
  await trade.click();
  await expect(trade).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('nav-tool:price-check/prices')).toHaveCount(0);
  await page.getByTestId('nav-group-crafting').click();
  await page.getByTestId('nav-group-league').click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: 'test-results/shots/sidebar-collapsed.png' });
  await page.reload();
  await expect(page.getByTestId('nav-group-trade')).toHaveAttribute('aria-expanded', 'false');
  for (const id of ['trade', 'crafting', 'league']) await page.getByTestId(`nav-group-${id}`).click();
  await expect(page.getByTestId('nav-tool:price-check/prices')).toBeVisible();
});

test('the sidebar shows the Divine Orb logo', async () => {
  const logo = L.appPage.getByTestId('app-logo');
  await expect(logo).toBeVisible();
  await expect
    .poll(() => logo.evaluate((img) => (img as unknown as { naturalWidth: number }).naturalWidth))
    .toBe(64);
  await L.appPage.getByTestId('nav-home').click();
  await logo.screenshot({ path: 'test-results/shots/sidebar-logo.png' });
});

test('app settings save and survive a reload', async () => {
  await L.appPage.getByTestId('nav-settings').click();
  await L.appPage.getByTestId('settings-tab-general').click();
  // the GGG OAuth client is built in, so players never enter one
  await expect(L.appPage.getByTestId('setting-gggClientId-input')).toHaveCount(0);
  await expect(L.appPage.getByText('Path of Exile account', { exact: true })).toHaveCount(0);
  const toggle = L.appPage.getByTestId('setting-includeHideouts-input');
  await toggle.click();
  await expect(toggle).toBeChecked();
  await L.appPage.reload();
  await L.appPage.getByTestId('nav-settings').click();
  await expect(L.appPage.getByTestId('setting-includeHideouts-input')).toBeChecked();
  await L.appPage.getByTestId('setting-includeHideouts-input').click();
  await expect(L.appPage.getByTestId('setting-includeHideouts-input')).not.toBeChecked();
});
