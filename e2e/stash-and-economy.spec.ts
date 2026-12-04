import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bank, fsb5, tone, wavFile } from '../plugins/loot-filter/test/fsb-fixture';
import { FakeGame, focusGame, hook, launchApp, shootOverlay, writeNextItem, type Launched } from './harness';

const fixture = (n: string) =>
  readFileSync(join(process.cwd(), 'packages/item-parser/test/fixtures', `${n}.txt`), 'utf8');

const TOOLS = ['economy', 'instilling', 'inventory-value', 'stash-overlay', 'loot-filter'];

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

test('every stash and economy tool loads without errors', async () => {
  const plugins = await hook<Array<{ manifest: { id: string }; error: string | null }>>(L.app, 'plugins');
  const ids = plugins.map((p) => p.manifest.id);
  for (const id of TOOLS) expect(ids).toContain(id);
  expect(plugins.filter((p) => p.error).map((p) => `${p.manifest.id}: ${p.error}`)).toEqual([]);
  const hk = await hook<{ conflicts: unknown[] }>(L.app, 'hotkeys');
  expect(hk.conflicts).toEqual([]);
});

test('the inventory value hotkey adds the hovered items', async () => {
  for (const item of ['currency-divine', 'currency-stack-commas', 'unique-helmet-corrupted']) {
    await focusGame(L.app, game);
    writeNextItem(L.fakeKeys, fixture(item));
    await hook(L.app, 'fireHotkey', 'inventory-value/add');
    await L.overlay.waitForTimeout(600);
  }
  await expect(L.overlay.getByText('Divine Orb').first()).toBeVisible({ timeout: 30_000 });
  await shootOverlay(L.app, 'test-results/shots/panel-inventory-value.png');
  await hook(L.app, 'fireHotkey', 'inventory-value/toggle');
});

const pages = [
  'economy/economy',
  'instilling/instilling',
  'inventory-value/inventory',
  'stash-overlay/stash-overlay',
  'loot-filter/editor',
];

for (const page of pages) {
  test(`the ${page} page renders`, async () => {
    await L.appPage.setViewportSize({ width: 1240, height: 820 });
    await L.appPage.getByTestId(`nav-tool:${page}`).click();
    await L.appPage.waitForTimeout(1500);
    if (page === 'loot-filter/editor') {
      await L.appPage.getByRole('combobox').first().click();
      await L.appPage.getByRole('option', { name: /Sample\.filter/ }).click();
      await L.appPage.waitForTimeout(1500);
    }
    await expect(L.appPage.getByRole('alert')).toHaveCount(0);
    await L.appPage.screenshot({ path: `test-results/shots/page-${page.replace('/', '-')}.png` });
  });
}

test('the loot filter plays the alert sounds of its rules', async () => {
  const page = L.appPage;
  await page.setViewportSize({ width: 1240, height: 820 });
  await page.getByTestId('nav-tool:loot-filter/editor').click();
  const card = page.getByTestId('loot-filter-rule-card');
  await expect(card).toContainText('Line 6 of the base filter');
  const play = card.getByTestId('loot-filter-style-play');

  // no sound bank in the game folder yet: the button says why it is silent
  await play.click();
  await expect(play).toHaveAttribute('data-state', 'error');
  const noBank = "The game's alert sounds were not found in its install folder.";
  await expect(page.getByRole('tooltip', { name: noBank })).toBeVisible();
  await expect(page.locator('.MuiTooltip-tooltip', { hasText: noBank })).toHaveCSS('opacity', '1');
  await card.scrollIntoViewIfNeeded();
  await card.screenshot({ path: 'test-results/shots/loot-filter-sound-error.png' });

  // a bank like the game's, built for the test: sound 1 is a quiet two-second tone
  const bankDir = join(L.userData, 'Game', 'FMOD', 'Desktop');
  mkdirSync(bankDir, { recursive: true });
  const frames = 88_200;
  writeFileSync(
    join(bankDir, 'Four_ItemFilter.bank'),
    bank(fsb5([{ name: 'AlertSound_01', data: tone(frames, 440, 600), frames }], 2)),
  );
  await play.click();
  await expect(play).toHaveAttribute('data-state', 'playing');
  await expect(play).toHaveAttribute('aria-label', 'Stop');
  await page.mouse.move(0, 0);
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await card.screenshot({ path: 'test-results/shots/loot-filter-sound-playing.png' });
  await play.click();
  await expect(play).toHaveAttribute('data-state', 'idle');

  // the speaker beside the label preview plays the same sound
  const speaker = card.getByTestId('loot-filter-preview-sound');
  await speaker.click();
  await expect(speaker).toHaveAttribute('data-state', 'playing');
  await expect(play).toHaveAttribute('data-state', 'idle');
  await page.mouse.move(0, 0);
  await expect(page.getByRole('tooltip', { name: 'Stop' })).toHaveCount(0);
  await card.screenshot({ path: 'test-results/shots/loot-filter-sound-speaker.png' });
  await expect(speaker).toHaveAttribute('data-state', 'idle', { timeout: 5000 });

  // a custom sound plays from the filter folder; the file holds WAV data, which the decoder sniffs
  await page.getByTestId('loot-filter-category').filter({ hasText: 'Uniques' }).click();
  await expect(card).toContainText('Line 30 of the base filter');
  await play.click();
  await expect(play).toHaveAttribute('data-state', 'error');
  const noFile = '"uniques.mp3" was not found in the filter folder.';
  await expect(page.getByRole('tooltip', { name: noFile })).toBeVisible();
  writeFileSync(
    join(L.userData, 'Documents', 'My Games', 'Path of Exile 2', 'uniques.mp3'),
    wavFile(tone(frames, 660, 600), frames),
  );
  await play.click();
  await expect(play).toHaveAttribute('data-state', 'playing');
  await page.mouse.move(0, 0);
  await expect(page.getByRole('tooltip', { name: 'Stop' })).toHaveCount(0);
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/shots/loot-filter-sound-custom.png' });
  await play.click();
  await expect(play).toHaveAttribute('data-state', 'idle');

  // the category style dialog plays the sound it sets, then the sound is taken off again
  await page.getByTestId('loot-filter-group-style').click();
  const dialog = page.getByTestId('loot-filter-group-dialog');
  const pickSound = async (name: string) => {
    await dialog.getByTestId('loot-filter-group-editor-sound').locator('..').getByRole('combobox').click();
    await page.getByRole('option', { name, exact: true }).click();
  };
  await pickSound('Sound 1');
  const groupPlay = dialog.getByTestId('loot-filter-group-editor-play');
  await groupPlay.click();
  await expect(groupPlay).toHaveAttribute('data-state', 'playing');
  await page.mouse.move(0, 0);
  await expect(page.getByRole('tooltip', { name: 'Stop' })).toHaveCount(0);
  await dialog.screenshot({ path: 'test-results/shots/loot-filter-sound-group.png' });
  await groupPlay.click();
  await pickSound('None');
  await expect(groupPlay.locator('..')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

const panels: Array<[string, string]> = [
  ['economy/toggle', 'economy'],
  ['instilling/toggle', 'instilling'],
  ['stash-overlay/toggle', 'stash-overlay'],
];

for (const [hotkey, name] of panels) {
  test(`the ${name} panel opens and closes from its hotkey`, async () => {
    await focusGame(L.app, game);
    await hook(L.app, 'fireHotkey', hotkey);
    await L.overlay.waitForTimeout(1500);
    await expect(L.overlay.getByRole('alert')).toHaveCount(0);
    await shootOverlay(L.app, `test-results/shots/panel-${name}.png`);
    await hook(L.app, 'fireHotkey', hotkey);
    await L.overlay.waitForTimeout(300);
  });
}

test('the loot filter lookup shows the rule for the hovered item', async () => {
  await focusGame(L.app, game);
  writeNextItem(L.fakeKeys, fixture('currency-divine'));
  await hook(L.app, 'fireHotkey', 'loot-filter/lookup');
  await L.overlay.waitForTimeout(1500);
  await expect(L.overlay.getByRole('alert')).toHaveCount(0);
  await shootOverlay(L.app, 'test-results/shots/panel-loot-filter.png');
});

test('no window reported an error', () => {
  expect(errors).toEqual([]);
});
