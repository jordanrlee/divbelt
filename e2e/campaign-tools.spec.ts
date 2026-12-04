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

const pad = (n: number) => String(n).padStart(2, '0');
/** A Client.txt time stamp for now plus the given seconds. */
const stamp = (plusSec: number) => {
  const d = new Date(Date.now() + plusSec * 1000);
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};
const zoneLines = (sec: number, areaId: string, level: number, name: string) => [
  `${stamp(sec)} 1 a [DEBUG Client 1] Generating level ${level} area "${areaId}" with seed 1`,
  `${stamp(sec)} 1 a [INFO Client 1] [SCENE] Set Source [${name}]`,
];
const levelLine = (sec: number, level: number) =>
  `${stamp(sec)} 1 a [INFO Client 1] : Testchar (Warrior) is now level ${level}`;

test('every campaign tool loads without errors', async () => {
  const plugins = await hook<Array<{ manifest: { id: string }; error: string | null }>>(L.app, 'plugins');
  const ids = plugins.map((p) => p.manifest.id);
  for (const id of ['campaign', 'speedrun', 'ascendancy-picker', 'selection-wheel', 'keyboard-layout'])
    expect(ids).toContain(id);
  expect(plugins.filter((p) => p.error).map((p) => `${p.manifest.id}: ${p.error}`)).toEqual([]);
  const hk = await hook<{ conflicts: unknown[] }>(L.app, 'hotkeys');
  expect(hk.conflicts).toEqual([]);
});

test('zone and level lines reach the campaign and the timer', async () => {
  await focusGame(L.app, game);
  await hook(L.app, 'feedLog', [
    ...zoneLines(-420, 'G1_1', 1, 'The Riverbank'),
    levelLine(-400, 2),
    ...zoneLines(-380, 'G1_town', 15, 'Clearfell Encampment'),
    ...zoneLines(-325, 'G1_2', 2, 'Clearfell'),
    levelLine(-300, 4),
    ...zoneLines(-240, 'G1_3', 3, 'Mud Burrow'),
  ]);
  await hook(L.app, 'fireHotkey', 'speedrun/start-pause');
  await hook(L.app, 'feedLog', [
    ...zoneLines(1, 'G1_4', 4, 'The Grelwood'),
    levelLine(2, 6),
    ...zoneLines(3, 'G1_13_1', 12, 'Ogham Farmlands'),
  ]);
});

for (const page of [
  'campaign/campaign',
  'speedrun/speedrun',
  'ascendancy-picker/characters',
  'keyboard-layout/keyboard',
]) {
  test(`the ${page} page renders`, async () => {
    await L.appPage.setViewportSize({ width: 1240, height: 820 });
    await L.appPage.getByTestId(`nav-tool:${page}`).click();
    await L.appPage.waitForTimeout(800);
    await expect(L.appPage.getByRole('alert')).toHaveCount(0);
    if (page === 'campaign/campaign')
      await expect(L.appPage.getByTestId('campaign-zones')).toContainText('Ogham Farmlands', {
        timeout: 30_000,
      });
    await L.appPage.screenshot({ path: `test-results/shots/page-${page.replace('/', '-')}.png` });
  });
}

const panels: Array<[string, string]> = [
  ['campaign/toggle', 'campaign'],
  ['speedrun/toggle', 'speedrun'],
  ['keyboard-layout/toggle', 'keyboard-layout'],
  ['ascendancy-picker/picker', 'ascendancy-picker'],
  ['selection-wheel/toggle', 'selection-wheel'],
];

for (const [hotkey, name] of panels) {
  test(`the ${name} panel opens and closes from its hotkey`, async () => {
    await focusGame(L.app, game);
    await hook(L.app, 'fireHotkey', hotkey);
    await L.overlay.waitForTimeout(900);
    await expect(L.overlay.getByRole('alert')).toHaveCount(0);
    if (name === 'campaign')
      await expect(L.overlay.getByTestId('campaign-panel')).toContainText('Ogham Farmlands');
    await shootOverlay(L.app, `test-results/shots/panel-${name}.png`);
    await hook(L.app, 'fireHotkey', hotkey);
    await L.overlay.waitForTimeout(300);
  });
}

test('no window reported an error', () => {
  expect(errors).toEqual([]);
});
