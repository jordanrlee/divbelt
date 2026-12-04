import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FakeGame, focusGame, hook, launchApp, shootOverlay, type Launched } from './harness';

const code = (id: string) =>
  readFileSync(join(process.cwd(), 'packages/build/test/fixtures', `maxroll-${id}.txt`), 'utf8');

let game: FakeGame;
let L: Launched;
const errors: string[] = [];

test.beforeAll(async () => {
  L = await launchApp();
  L.appPage.on('pageerror', (e) => errors.push(`app: ${e.message}`));
  L.overlay.on('pageerror', (e) => errors.push(`overlay: ${e.message}`));
  game = await FakeGame.start();
});

test.afterAll(async () => {
  await L?.app.close();
  await game?.stop();
});

test('the Path of Building tool loads without errors', async () => {
  const plugins = await hook<Array<{ manifest: { id: string }; error: string | null }>>(L.app, 'plugins');
  expect(plugins.find((p) => p.manifest.id === 'pob')).toMatchObject({ error: null });
  const hk = await hook<{ conflicts: unknown[] }>(L.app, 'hotkeys');
  expect(hk.conflicts).toEqual([]);
});

test('a pasted code imports, shows its stored stats and becomes the active build', async () => {
  const page = L.appPage;
  await page.setViewportSize({ width: 1240, height: 820 });
  await page.getByTestId('nav-tool:pob/pob').click();
  await page.getByTestId('pob-input').fill('not a code');
  await page.getByTestId('pob-import-button').click();
  await expect(page.getByTestId('pob-import-message')).toHaveText(/^This is not a Path of Building code\./);
  await page.getByTestId('pob-input').fill(code('c75wj0yu'));
  await page.getByTestId('pob-import-button').click();
  await expect(page.getByTestId('pob-import-message')).toHaveText(
    'Imported Blood Mage, level 95. It is now the active build.',
  );
  await expect(page.getByTestId('pob-stat-Life-value')).toHaveText('1,930');
  await expect(page.getByTestId('pob-stat-EnergyShield-value')).toHaveText('3,043');
  await expect(page.getByTestId('pob-stat-Spirit-value')).toHaveText('376');
  await expect(page.getByTestId('pob-stat-TotalDPS-value')).toHaveText('28,374.8');
  await expect(page.getByTestId('pob-activate')).toHaveText('Active build');
  await expect(page.getByTestId('pob-activate')).toBeDisabled();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/shots/page-pob.png', fullPage: true });
  await page.getByTestId('pob-slot-gloves').scrollIntoViewIfNeeded();
  await page.getByTestId('pob-slot-gloves').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/shots/page-pob-equipment.png' });
  await page.getByTestId('pob-all-stats').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/shots/page-pob-bottom.png' });
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('the active build panel opens and closes from its hotkey', async () => {
  await focusGame(L.app, game);
  await hook(L.app, 'fireHotkey', 'pob/toggle');
  await expect(L.overlay.getByTestId('pob-panel-Life')).toHaveText('1,930', { timeout: 15_000 });
  await shootOverlay(L.app, 'test-results/shots/panel-pob.png');
  await hook(L.app, 'fireHotkey', 'pob/toggle');
  await L.overlay.waitForTimeout(300);
});

test('no window reported an error', () => {
  expect(errors).toEqual([]);
});
