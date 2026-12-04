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

test('every tool loads without errors', async () => {
  const plugins = await hook<Array<{ manifest: { id: string }; error: string | null }>>(L.app, 'plugins');
  const broken = plugins.filter((p) => p.error).map((p) => `${p.manifest.id}: ${p.error}`);
  expect(broken).toEqual([]);
  const hk = await hook<{ conflicts: unknown[] }>(L.app, 'hotkeys');
  expect(hk.conflicts).toEqual([]);
});

for (const page of [
  'item-info/lookup',
  'notes/notes',
  'whiteboard/boards',
  'regex/builder',
  'trade-links/links',
  'price-check/prices',
]) {
  test(`the ${page} page renders`, async () => {
    await L.appPage.setViewportSize({ width: 1240, height: 820 });
    await L.appPage.getByTestId(`nav-tool:${page}`).click();
    await L.appPage.waitForTimeout(600);
    await expect(L.appPage.getByRole('alert')).toHaveCount(0);
    await L.appPage.screenshot({ path: `test-results/shots/page-${page.replace('/', '-')}.png` });
  });
}

const panels: Array<[string, string]> = [
  ['notes/toggle', 'notes'],
  ['whiteboard/toggle', 'whiteboard'],
  ['regex/toggle', 'regex'],
  ['trade-links/favorites', 'trade-links'],
];

for (const [hotkey, name] of panels) {
  test(`the ${name} panel opens and closes from its hotkey`, async () => {
    await focusGame(L.app, game);
    await hook(L.app, 'fireHotkey', hotkey);
    await L.overlay.waitForTimeout(700);
    await expect(L.overlay.getByRole('alert')).toHaveCount(0);
    await shootOverlay(L.app, `test-results/shots/panel-${name}.png`);
    await hook(L.app, 'fireHotkey', hotkey);
  });
}

test('item info shows the hovered item', async () => {
  await focusGame(L.app, game);
  writeNextItem(L.fakeKeys, fixture('rare-wand-advanced'));
  await hook(L.app, 'fireHotkey', 'item-info/show');
  await expect(L.overlay.getByText('Storm Chant').first()).toBeVisible({ timeout: 30_000 });
  await L.overlay.waitForTimeout(1500);
  await shootOverlay(L.app, 'test-results/shots/panel-item-info.png');
});

test('saving a trade link from the hovered item opens the save panel', async () => {
  await focusGame(L.app, game);
  writeNextItem(L.fakeKeys, fixture('rare-body-armour'));
  await hook(L.app, 'fireHotkey', 'trade-links/save-item');
  await expect(L.overlay.getByText('Tempest Cloak').first()).toBeVisible({ timeout: 30_000 });
  await L.overlay.waitForTimeout(1500);
  await shootOverlay(L.app, 'test-results/shots/panel-trade-links-save.png');
});

test('no window reported an error', () => {
  expect(errors).toEqual([]);
});
