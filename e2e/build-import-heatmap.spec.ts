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

const characterJson = JSON.stringify({
  character: {
    name: 'Testchar',
    class: 'Blood Mage',
    league: 'Standard',
    level: 88,
    equipment: [
      {
        inventoryId: 'Weapon',
        frameType: 3,
        name: 'Test Spire',
        typeLine: 'Bone Wand',
        baseType: 'Bone Wand',
      },
      { inventoryId: 'Helm', frameType: 2, name: 'Doom Visor', typeLine: 'Iron Cap', baseType: 'Iron Cap' },
      { inventoryId: 'BodyArmour', frameType: 1, typeLine: 'Silk Robe', baseType: 'Silk Robe' },
      { inventoryId: 'Ring', frameType: 0, typeLine: 'Iron Ring', baseType: 'Iron Ring' },
      {
        inventoryId: 'Flask',
        x: 0,
        frameType: 1,
        typeLine: 'Ultimate Life Flask',
        baseType: 'Ultimate Life Flask',
      },
    ],
  },
});

test('both tools load without errors', async () => {
  const plugins = await hook<Array<{ manifest: { id: string }; error: string | null }>>(L.app, 'plugins');
  const ids = plugins.map((p) => p.manifest.id);
  for (const id of ['build-import', 'heatmap']) expect(ids).toContain(id);
  expect(plugins.filter((p) => p.error).map((p) => `${p.manifest.id}: ${p.error}`)).toEqual([]);
});

test('pasted character JSON becomes the active build', async () => {
  await L.appPage.setViewportSize({ width: 1240, height: 820 });
  await L.appPage.getByTestId('nav-tool:build-import/import').click();
  await expect(L.appPage.getByTestId('bi-ggg-unavailable')).toHaveText(
    'Path of Exile account sign-in is not set up in this build.',
  );
  await L.appPage.getByTestId('bi-paste-text').fill(characterJson);
  await L.appPage.getByTestId('bi-paste-import').click();
  await expect(L.appPage.getByTestId('bi-paste-note')).toHaveText(
    'Imported Testchar. It is now the active build.',
  );
  await expect(L.appPage.getByTestId('bi-active-class')).toHaveText('Blood Mage (Witch), level 88');
  await expect(L.appPage.getByTestId('bi-items').getByTestId('bi-item')).toHaveCount(4);
  await expect(L.appPage.getByTestId('bi-flask-list').getByTestId('bi-item')).toHaveCount(1);
  await expect(L.appPage.getByTestId('bi-history-row')).toHaveCount(1);
  await expect(L.appPage.getByRole('alert')).toHaveCount(0);
  await L.appPage.screenshot({ path: 'test-results/shots/page-build-import.png', fullPage: true });
});

test('the heatmap page shows the active build', async () => {
  await L.appPage.getByTestId('nav-tool:heatmap/heatmap').click();
  await expect(L.appPage.getByTestId('hm-active')).toContainText('Blood Mage, level 88');
  await expect(L.appPage.getByTestId('hm-open-active')).toBeEnabled();
  await expect(L.appPage.getByRole('alert')).toHaveCount(0);
  await L.appPage.screenshot({ path: 'test-results/shots/page-heatmap.png' });
});

test('the heatmap panel opens and closes from its hotkey', async () => {
  await focusGame(L.app, game);
  await hook(L.app, 'fireHotkey', 'heatmap/panel');
  await expect(L.overlay.getByTestId('hm-panel')).toBeVisible();
  await expect(L.overlay.getByTestId('hm-open-active')).toContainText('Blood Mage, level 88');
  await expect(L.overlay.getByTestId('hm-open-active')).toBeEnabled();
  await L.overlay.waitForTimeout(600);
  await shootOverlay(L.app, 'test-results/shots/panel-heatmap.png');
  await hook(L.app, 'fireHotkey', 'heatmap/panel');
  await expect(L.overlay.getByTestId('hm-panel')).toHaveCount(0);
});

test('no window reported an error', () => {
  expect(errors).toEqual([]);
});
