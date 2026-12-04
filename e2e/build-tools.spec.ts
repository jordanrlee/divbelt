import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FakeGame, focusGame, hook, launchApp, shootOverlay, writeNextItem, type Launched } from './harness';

const code = (id: string) =>
  readFileSync(join(process.cwd(), 'packages/build/test/fixtures', `maxroll-${id}.txt`), 'utf8');
const item = (n: string) =>
  readFileSync(join(process.cwd(), 'packages/item-parser/test/fixtures', `${n}.txt`), 'utf8');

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

const BUILD_TOOLS = [
  'build-import',
  'community-crafts',
  'compare-item',
  'currency-flipping',
  'heatmap',
  'passive-tree',
  'pob',
  'quick-upgrade',
];

test('every build tool loads without errors and no hotkeys clash', async () => {
  const plugins = await hook<Array<{ manifest: { id: string }; error: string | null }>>(L.app, 'plugins');
  for (const id of BUILD_TOOLS)
    expect(
      plugins.find((p) => p.manifest.id === id),
      id,
    ).toMatchObject({ error: null });
  const hk = await hook<{ conflicts: unknown[] }>(L.app, 'hotkeys');
  expect(hk.conflicts).toEqual([]);
});

test('the compare hotkey compares the hovered item with the active build', async () => {
  const page = L.appPage;
  await page.setViewportSize({ width: 1240, height: 820 });
  await page.getByTestId('nav-tool:pob/pob').click();
  await page.getByTestId('pob-input').fill(code('c75wj0yu'));
  await page.getByTestId('pob-import-button').click();
  await expect(page.getByTestId('pob-import-message')).toHaveText(
    'Imported Blood Mage, level 95. It is now the active build.',
  );
  await expect(page.getByTestId('pob-activate')).toHaveText('Active build');

  await focusGame(L.app, game);
  writeNextItem(L.fakeKeys, item('rare-body-armour'));
  await hook(L.app, 'fireHotkey', 'compare-item/compare');
  await expect(L.overlay.getByTestId('compare-worn')).toBeVisible({ timeout: 15_000 });
  await expect(L.overlay.getByTestId('compare-rows').getByTestId('compare-row').first()).toBeVisible();
  await expect(L.overlay.getByRole('alert')).toHaveCount(0);
  await L.overlay.waitForTimeout(400);
  await shootOverlay(L.app, 'test-results/shots/panel-compare-item.png');
  await L.overlay.getByTestId('compare-close').click();
});

test('the worn items page renders', async () => {
  await L.appPage.getByTestId('nav-tool:compare-item/worn').click();
  await L.appPage.waitForTimeout(800);
  await expect(L.appPage.getByRole('alert')).toHaveCount(0);
  await L.appPage.screenshot({ path: 'test-results/shots/page-compare-item-worn.png' });
});

test('the passive tree draws the live tree and the active build', async () => {
  const page = L.appPage;
  await page.getByTestId('nav-tool:passive-tree/tree').click();
  await expect(page.getByTestId('tree-canvas')).toBeVisible({ timeout: 60_000 });
  await page.getByTestId('tree-tab-build').click();
  await page.waitForTimeout(1500);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/shots/page-passive-tree-build.png' });
  await page.getByTestId('tree-tab-plan').click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/shots/page-passive-tree-plan.png' });
});

test('no window reported an error', () => {
  expect(errors).toEqual([]);
});
