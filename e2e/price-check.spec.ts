import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  FakeGame,
  focusGame,
  hook,
  launchApp,
  shootOverlay,
  waitFor,
  writeNextItem,
  type Launched,
} from './harness';

const fixture = (n: string) =>
  readFileSync(join(process.cwd(), 'packages/item-parser/test/fixtures', `${n}.txt`), 'utf8');

let game: FakeGame;
let L: Launched;

test.beforeAll(async () => {
  L = await launchApp();
  game = await FakeGame.start();
  await focusGame(L.app, game);
});

test.beforeEach(async () => {
  await focusGame(L.app, game);
});

test.afterAll(async () => {
  await L?.app.close();
  await game?.stop();
});

test('the price check hotkey copies the hovered item and shows its poe.ninja price', async () => {
  writeNextItem(L.fakeKeys, fixture('currency-divine'));
  await hook(L.app, 'fireHotkey', 'price-check/check');
  const panel = L.overlay.getByTestId('price-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('Divine Orb');
  await expect(L.overlay.getByTestId('price-value')).toContainText(/1\s*div/, { timeout: 30_000 });
  expect(await hook<string>(L.app, 'clipboard')).not.toContain('Divine Orb');
  await shootOverlay(L.app, 'test-results/shots/price-currency.png');
});

test('a rare item gets a live trade search with editable filters', async () => {
  writeNextItem(L.fakeKeys, fixture('rare-body-armour'));
  await hook(L.app, 'fireHotkey', 'price-check/check');
  await expect(L.overlay.getByTestId('price-panel')).toContainText('Tempest Cloak');
  const filters = L.overlay.getByTestId('price-filters');
  await expect(filters).toContainText('+122 to maximum Life', { timeout: 60_000 });
  await expect(L.overlay.getByTestId('price-listings').or(L.overlay.getByTestId('price-error'))).toBeVisible({
    timeout: 60_000,
  });
  await shootOverlay(L.app, 'test-results/shots/price-rare.png');
});

test('no item under the cursor gives a clear message', async () => {
  writeNextItem(L.fakeKeys, '');
  await hook(L.app, 'fireHotkey', 'price-check/check');
  await expect(L.overlay.getByTestId('price-error')).toContainText('No item under the cursor');
});

test('the close button closes the panel and returns the mouse to the game', async () => {
  await L.overlay.getByTestId('price-close').click();
  await expect(L.overlay.getByTestId('price-panel')).toHaveCount(0);
  await waitFor(
    () => hook<string | null>(L.app, 'interactivePanel'),
    (p) => p === null,
  );
});
