import { expect, test } from '@playwright/test';
import { FakeGame, focusGame, hook, launchApp, shootOverlay, type Launched } from './harness';

let game: FakeGame;
let L: Launched;
const errors: string[] = [];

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

test('community crafts loads without errors or hotkey conflicts', async () => {
  const plugins = await hook<Array<{ manifest: { id: string }; error: string | null }>>(L.app, 'plugins');
  const me = plugins.find((p) => p.manifest.id === 'community-crafts');
  expect(me).toBeTruthy();
  expect(me!.error).toBeNull();
  const hk = await hook<{ conflicts: unknown[] }>(L.app, 'hotkeys');
  expect(hk.conflicts).toEqual([]);
});

test('the page lists the example crafts with steps and materials', async () => {
  await L.appPage.setViewportSize({ width: 1240, height: 820 });
  await L.appPage.getByTestId('nav-tool:community-crafts/crafts').click();
  await expect(L.appPage.getByTestId('cc-detail')).toBeVisible({ timeout: 15_000 });
  await expect(L.appPage.getByRole('button', { name: 'Life belt from an essence' })).toBeVisible();
  await L.appPage.getByRole('button', { name: 'Starter ring with life and resistances' }).click();
  await expect(L.appPage.getByTestId('cc-step-4')).toBeVisible();
  // a price for every shipped material, or a plain message when prices fail
  const total = L.appPage.getByTestId('cc-total');
  await expect(total).toContainText(/Prices from poe\.ninja|No price for|Prices could not load/, {
    timeout: 60_000,
  });
  const priced = await L.appPage
    .getByTestId('cc-materials')
    .getByText(/^(div|ex|c)$/)
    .count();
  const text = await total.textContent();
  expect(priced > 0 || /No price for|Prices could not load/.test(text ?? '')).toBe(true);
  await L.appPage.waitForTimeout(1500);
  await expect(L.appPage.getByRole('alert')).toHaveCount(0);
  await L.appPage.screenshot({ path: 'test-results/shots/page-community-crafts.png', fullPage: true });
});

test('the editor, import and export windows open and close', async () => {
  await L.appPage.getByTestId('cc-edit').click();
  await expect(L.appPage.getByTestId('cc-editor')).toBeVisible();
  await L.appPage.waitForTimeout(500);
  await L.appPage.screenshot({ path: 'test-results/shots/community-crafts-editor.png' });
  await L.appPage.keyboard.press('Escape');
  await expect(L.appPage.getByTestId('cc-editor')).toHaveCount(0);

  await L.appPage.getByTestId('cc-import-open').click();
  await L.appPage.getByTestId('cc-import-text').fill('{ "schemaVersion": 2 }');
  await L.appPage.getByTestId('cc-import-paste').click();
  await expect(
    L.appPage.getByText('The file uses format version 2. This app reads version 1.'),
  ).toBeVisible();
  await L.appPage.waitForTimeout(500);
  await L.appPage.screenshot({ path: 'test-results/shots/community-crafts-import.png' });
  await L.appPage.getByTestId('cc-import-close').click();

  await L.appPage.getByTestId('cc-export').click();
  await expect(L.appPage.getByTestId('cc-export-folder')).not.toHaveValue('');
  await L.appPage.waitForTimeout(500);
  await L.appPage.screenshot({ path: 'test-results/shots/community-crafts-export.png' });
  await L.appPage.keyboard.press('Escape');
  await expect(L.appPage.getByTestId('cc-export-dialog')).toHaveCount(0);
});

test('the replay panel shows the step and moves one step per hotkey press', async () => {
  await L.appPage.getByTestId('cc-replay').click();
  await focusGame(L.app, game);
  await expect(L.overlay.getByTestId('cc-replay-panel')).toBeVisible({ timeout: 10_000 });
  await expect(L.overlay.getByTestId('cc-replay-progress')).toHaveText('1 of 5');
  await hook(L.app, 'fireHotkey', 'community-crafts/next');
  await expect(L.overlay.getByTestId('cc-replay-progress')).toHaveText('2 of 5');
  await hook(L.app, 'fireHotkey', 'community-crafts/next');
  await hook(L.app, 'fireHotkey', 'community-crafts/back');
  await expect(L.overlay.getByTestId('cc-replay-progress')).toHaveText('2 of 5');
  await L.overlay.waitForTimeout(500);
  await shootOverlay(L.app, 'test-results/shots/panel-community-crafts-replay.png');
  await L.overlay.getByTestId('cc-replay-done').click();
  await expect(L.overlay.getByTestId('cc-replay-panel')).toHaveCount(0);
});

test('no window reported an error', () => {
  expect(errors).toEqual([]);
});
