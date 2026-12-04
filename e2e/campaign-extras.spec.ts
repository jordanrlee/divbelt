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

test('entering Freythorn shows its extras on the page', async () => {
  await focusGame(L.app, game);
  await hook(L.app, 'feedLog', [
    ...zoneLines(-60, 'G1_11', 10, 'Hunting Grounds'),
    levelLine(-50, 11),
    ...zoneLines(-10, 'G1_12', 11, 'Freythorn'),
  ]);
  await L.appPage.setViewportSize({ width: 1240, height: 820 });
  await L.appPage.getByTestId('nav-tool:campaign/campaign').click();
  await expect(L.appPage.getByTestId('campaign-here-G1_12')).toBeVisible({ timeout: 30_000 });
  await expect(L.appPage.getByTestId('campaign-zone-extras-G1_12')).toBeVisible();
  const king = L.appPage.getByTestId('campaign-extra-a1-king-in-the-mists');
  await expect(king).toContainText('+30 Spirit and an Uncut Spirit Gem');
  await expect(king).toContainText('Freythorn');
  await expect(L.appPage.getByTestId('campaign-extras')).toContainText('0 of 10 done in Act 1');
  await L.appPage.waitForTimeout(500);
  await L.appPage.screenshot({ path: 'test-results/shots/campaign-extras-page.png', fullPage: true });
  await L.appPage.getByTestId('campaign-extras').scrollIntoViewIfNeeded();
  await L.appPage
    .getByTestId('campaign-extras')
    .screenshot({ path: 'test-results/shots/campaign-extras-card.png' });
});

test('the panel shows the Freythorn extras and marks one done', async () => {
  await focusGame(L.app, game);
  await hook(L.app, 'fireHotkey', 'campaign/toggle');
  const panel = L.overlay.getByTestId('campaign-panel');
  await expect(panel).toContainText('Freythorn');
  const extras = L.overlay.getByTestId('campaign-panel-extras');
  await expect(extras).toContainText('Extras here, 0 of 2 done');
  await expect(extras).toContainText('+30 Spirit and an Uncut Spirit Gem');
  await L.overlay.waitForTimeout(600);
  await shootOverlay(L.app, 'test-results/shots/campaign-extras-panel.png');

  await L.overlay.getByTestId('campaign-panel-extra-toggle-a1-king-in-the-mists').click();
  await expect(extras).toContainText('Extras here, 1 of 2 done');
  await L.overlay.waitForTimeout(400);
  await shootOverlay(L.app, 'test-results/shots/campaign-extras-panel-done.png');
  await hook(L.app, 'fireHotkey', 'campaign/toggle');
});

test('the page shows the extra marked done in the panel', async () => {
  await expect(L.appPage.getByTestId('campaign-extras')).toContainText('1 of 10 done in Act 1');
  await L.appPage.getByTestId('campaign-extras').screenshot({
    path: 'test-results/shots/campaign-extras-card-done.png',
  });
});

test('no window reported an error', () => {
  expect(errors).toEqual([]);
});
