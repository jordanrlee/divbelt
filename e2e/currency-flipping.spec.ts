import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { FakeGame, focusGame, hook, launchApp, shootOverlay, type Launched } from './harness';

let game: FakeGame;
let L: Launched;
const errors: string[] = [];
// recorded league list and poe.ninja answers; DIVBELT_E2E_RECORD=1 records them again from the live sites
const RECORDING = join(process.cwd(), 'e2e/fixtures/currency-flipping-http.json');

test.beforeAll(async () => {
  L = await launchApp(
    process.env.DIVBELT_E2E_RECORD === '1'
      ? { DIVBELT_HTTP_RECORD: RECORDING }
      : { DIVBELT_HTTP_REPLAY: RECORDING },
  );
  L.appPage.on('pageerror', (e) => errors.push(`app: ${e.message}`));
  L.overlay.on('pageerror', (e) => errors.push(`overlay: ${e.message}`));
  game = await FakeGame.start();
});

test.afterAll(async () => {
  await L?.app.close();
  await game?.stop();
});

test('the currency flipping page lists opportunities and opens an item', async () => {
  test.setTimeout(180_000);
  await L.appPage.setViewportSize({ width: 1240, height: 900 });
  await L.appPage.getByTestId('nav-tool:currency-flipping/currency-flipping').click();
  const first = L.appPage.locator('[data-testid^="flip-row-"]').first();
  await expect(first).toBeVisible({ timeout: 60_000 });
  await expect(L.appPage.getByText(/lag the live exchange/).first()).toBeVisible();
  await L.appPage.getByTestId('flip-check').click();
  await expect(L.appPage.getByTestId('flip-count')).toContainText('Loading markets');
  await expect(L.appPage.getByTestId('flip-count')).not.toContainText('Loading markets', { timeout: 90_000 });
  await L.appPage.screenshot({ path: 'test-results/shots/page-currency-flipping.png' });
  const key = await first.getAttribute('data-testid');
  await first.click();
  await expect(L.appPage.locator('[data-testid^="flip-pair-"]').first()).toBeVisible({ timeout: 30_000 });
  // opening an item never moves the rows
  await L.appPage.waitForTimeout(500);
  expect(await first.getAttribute('data-testid')).toBe(key);
  await L.appPage.getByTestId('flip-watch').click();
  await expect(L.appPage.locator('[data-testid^="flip-watch-"][role="button"]')).toHaveCount(1);
  await L.appPage.screenshot({ path: 'test-results/shots/page-currency-flipping-item.png' });
  const choose = async (testId: string, option: string) => {
    await L.appPage.getByTestId(testId).locator('xpath=..').getByRole('combobox').click();
    await L.appPage.getByRole('option', { name: option, exact: true }).click();
  };
  await choose('flip-liquidity', 'Any liquidity');
  await choose('flip-spread', 'Spread > 25%');
  const spreads = L.appPage.locator('[data-testid^="flip-spread-"]');
  await expect(spreads.first()).toBeVisible();
  // percents never run past "+999%+"
  for (const t of await spreads.allTextContents()) expect(t.length).toBeLessThanOrEqual(6);
  await L.appPage.screenshot({ path: 'test-results/shots/page-currency-flipping-wide.png' });
  await expect(L.appPage.getByRole('alert')).toHaveCount(0);
});

test('the watchlist panel opens over the game and closes', async () => {
  await focusGame(L.app, game);
  await hook(L.app, 'fireHotkey', 'currency-flipping/toggle');
  await expect(L.overlay.getByTestId('flip-panel')).toBeVisible();
  await expect(L.overlay.locator('[data-testid^="flip-watch-spread-"]')).toHaveCount(1);
  await L.overlay.waitForTimeout(800);
  await shootOverlay(L.app, 'test-results/shots/panel-currency-flipping.png');
  await L.overlay.getByTestId('flip-close').click();
  await expect(L.overlay.getByTestId('flip-panel')).toHaveCount(0);
  expect(errors).toEqual([]);
});
