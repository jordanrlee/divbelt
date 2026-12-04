import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FakeGame, focusGame, hook, launchApp, shootOverlay, writeNextItem, type Launched } from './harness';

const fixture = (n: string) =>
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

test('quick upgrade loads without errors or hotkey conflicts', async () => {
  const plugins = await hook<Array<{ manifest: { id: string }; error: string | null }>>(L.app, 'plugins');
  expect(plugins.find((p) => p.manifest.id === 'quick-upgrade')?.error).toBeNull();
  const hk = await hook<{ conflicts: unknown[] }>(L.app, 'hotkeys');
  expect(hk.conflicts).toEqual([]);
});

test('the hotkey copies the hovered item and shows the weighted search before opening it in the browser', async () => {
  writeNextItem(L.fakeKeys, fixture('rare-boots-hybrid-advanced'));
  await hook(L.app, 'fireHotkey', 'quick-upgrade/find');
  const panel = L.overlay.getByTestId('upgrade-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('Gale Tread');
  await expect(L.overlay.getByTestId('upgrade-stats')).toContainText('Movement Speed', { timeout: 60_000 });
  await expect(L.overlay.getByTestId('upgrade-summary')).toContainText('Your item scores');
  await expect(L.overlay.getByTestId('upgrade-search')).toBeEnabled();
  await expect(L.overlay.getByTestId('upgrade-search')).toHaveText('Open search');
  await expect(L.overlay.getByTestId('upgrade-message')).toContainText('runs the search in your browser');
  await shootOverlay(L.app, 'test-results/shots/panel-quick-upgrade.png');
  await L.overlay.getByRole('button', { name: 'Caster' }).click();
  await expect(L.overlay.getByTestId('upgrade-panel')).toContainText('Spell levels');
  await shootOverlay(L.app, 'test-results/shots/panel-quick-upgrade-caster.png');
  await L.overlay.getByTestId('upgrade-close').click();
  await expect(L.overlay.getByTestId('upgrade-panel')).toHaveCount(0);
});

test('the quick upgrade page shows the profiles editor', async () => {
  await L.appPage.setViewportSize({ width: 1240, height: 900 });
  await L.appPage.getByTestId('nav-tool:quick-upgrade/quick-upgrade').click();
  await expect(L.appPage.getByTestId('profiles-card')).toBeVisible();
  await expect(L.appPage.getByTestId('weight-list')).toContainText('+# to maximum Life');
  await expect(L.appPage.getByTestId('last-card')).toContainText('No search yet.');
  await expect(L.appPage.getByTestId('stat-pick-placeholder')).toHaveText('Pick a stat to add');
  await expect(L.appPage.getByTestId('stat-add')).toBeDisabled();
  await L.appPage.screenshot({ path: 'test-results/shots/page-quick-upgrade.png' });
  expect(errors).toEqual([]);
});
