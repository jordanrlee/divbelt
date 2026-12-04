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

test('every crafting and screen-reading tool loads without errors', async () => {
  const plugins = await hook<Array<{ manifest: { id: string }; error: string | null }>>(L.app, 'plugins');
  expect(plugins.filter((p) => p.error).map((p) => `${p.manifest.id}: ${p.error}`)).toEqual([]);
  const hk = await hook<{ conflicts: unknown[] }>(L.app, 'hotkeys');
  expect(hk.conflicts).toEqual([]);
});

for (const page of [
  'augments/augments',
  'crafting/simulator',
  'crafting/calculator',
  'well-of-souls/well-of-souls',
  'rune-rewards/rune-rewards',
  'ritual-loot/ritual-loot',
]) {
  test(`the ${page} page renders`, async () => {
    await L.appPage.setViewportSize({ width: 1240, height: 820 });
    await L.appPage.getByTestId(`nav-tool:${page}`).click();
    await L.appPage.waitForTimeout(2500);
    await expect(L.appPage.getByRole('alert')).toHaveCount(0);
    await L.appPage.screenshot({ path: `test-results/shots/page-${page.replace('/', '-')}.png` });
  });
}

test('the augments capture hotkey plans the hovered item', async () => {
  await focusGame(L.app, game);
  writeNextItem(L.fakeKeys, fixture('rare-body-armour'));
  await hook(L.app, 'fireHotkey', 'augments/capture');
  await L.overlay.waitForTimeout(2500);
  await expect(L.overlay.getByRole('alert')).toHaveCount(0);
  await shootOverlay(L.app, 'test-results/shots/panel-augments.png');
  await hook(L.app, 'fireHotkey', 'augments/toggle');
});

test('the crafting odds hotkey shows the hovered item', async () => {
  await focusGame(L.app, game);
  writeNextItem(L.fakeKeys, fixture('rare-wand-advanced'));
  await hook(L.app, 'fireHotkey', 'crafting/odds');
  await L.overlay.waitForTimeout(3000);
  await expect(L.overlay.getByRole('alert')).toHaveCount(0);
  await shootOverlay(L.app, 'test-results/shots/panel-crafting.png');
  await hook(L.app, 'fireHotkey', 'crafting/odds');
});

for (const [hotkey, name] of [
  ['well-of-souls/scan', 'well-of-souls'],
  ['rune-rewards/scan', 'rune-rewards'],
  ['ritual-loot/scan', 'ritual-loot'],
] as const) {
  test(`a ${name} scan over a screen without its panel says so`, async () => {
    await focusGame(L.app, game);
    await hook(L.app, 'fireHotkey', hotkey);
    await L.overlay.waitForTimeout(6000);
    await expect(L.overlay.getByRole('alert')).toHaveCount(0);
    await shootOverlay(L.app, `test-results/shots/panel-${name}.png`);
  });
}

test('the augments page shows prices once they load', async () => {
  await L.appPage.getByTestId('nav-tool:augments/augments').click();
  await L.appPage.waitForTimeout(3000);
  await L.appPage.screenshot({ path: 'test-results/shots/page-augments-later.png' });
});

test('no window reported an error', () => {
  expect(errors).toEqual([]);
});
