import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, type Launched } from './harness';

let L: Launched;
const errors: string[] = [];
// recorded poe.ninja answers for a made-up account; an address the recording does not hold answers 404
const RECORDING = join(process.cwd(), 'e2e/fixtures/ninja-import-http.json');
const shot = (name: string) => L.appPage.screenshot({ path: `test-results/shots/${name}.png` });

test.beforeAll(async () => {
  L = await launchApp({ DIVBELT_HTTP_REPLAY: RECORDING });
  L.appPage.on('pageerror', (e) => errors.push(`app: ${e.message}`));
  await L.appPage.setViewportSize({ width: 1240, height: 820 });
});

test.afterAll(async () => {
  await L?.app.close();
});

test('a character on the poe.ninja card imports with one click', async () => {
  const page = L.appPage;
  await page.getByTestId('nav-tool:build-import/import').click();
  const card = page.getByTestId('bi-ninja');
  await card.scrollIntoViewIfNeeded();
  await card.getByTestId('bi-ninja-account').fill('Tester#1234');
  await card.getByTestId('bi-ninja-save').click();
  const rows = card.getByTestId('bi-ninja-character');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Testchar');

  await rows.first().getByTestId('bi-ninja-import').click();
  await expect(card.getByTestId('bi-ninja-note')).toHaveText(
    'Imported Testchar. It is now the active build.',
  );
  await expect(page.getByTestId('bi-active-class')).toHaveText('Blood Mage (Witch), level 95');
  await expect(page.getByTestId('bi-items').getByTestId('bi-item')).toHaveCount(10);
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot('page-build-import-ninja-imported');

  // poe.ninja keeps no build for a character it does not list
  const gone = rows.nth(1).getByTestId('bi-ninja-import');
  await expect(gone).toBeDisabled();
  await gone.locator('..').hover();
  await expect(page.getByRole('tooltip')).toHaveText(
    'poe.ninja keeps no build of this character, as it does not list it.',
  );
  await shot('page-build-import-ninja-not-listed');
  await page.mouse.move(0, 0);
});

test('a pasted poe.ninja character link imports that character', async () => {
  const page = L.appPage;
  await page
    .getByTestId('bi-paste-text')
    .fill('https://poe.ninja/poe2/builds/runesofaldurhc/character/Tester-1234/Sparky');
  await page.getByTestId('bi-paste-import').click();
  await expect(page.getByTestId('bi-paste-note')).toHaveText('Imported Sparky. It is now the active build.');
  await expect(page.getByTestId('bi-active-class')).toContainText('Stormweaver');
  await expect(page.getByTestId('bi-history-row').first()).toContainText('Sparky');
  await page.getByTestId('bi-paste').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot('page-build-import-ninja-link');
  expect(errors).toEqual([]);
});
