import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launchApp, type Launched } from './harness';

// a public PoB2 build, pasted the way a poe.ninja user pastes the Path of Building export
const code = readFileSync(join(process.cwd(), 'packages/build/test/fixtures/maxroll-c75wj0yu.txt'), 'utf8');

let L: Launched;
const errors: string[] = [];
const shot = (name: string) => L.appPage.screenshot({ path: `test-results/shots/${name}.png` });

test.beforeAll(async () => {
  L = await launchApp();
  L.appPage.on('pageerror', (e) => errors.push(`app: ${e.message}`));
  await L.appPage.setViewportSize({ width: 1240, height: 820 });
});

test.afterAll(async () => {
  await L?.app.close();
});

test('without a build, Inventory value and Passive tree say what to do', async () => {
  const page = L.appPage;
  await page.getByTestId('nav-tool:inventory-value/inventory').click();
  const gear = page.getByTestId('inventory-gear');
  await expect(
    gear.getByText('No build is active. Import one to value its worn items, jewels and runes.'),
  ).toBeVisible();
  await expect(page.getByTestId('inventory-gear-add')).toBeDisabled();
  await gear.scrollIntoViewIfNeeded();
  await shot('page-inventory-gear-empty');

  await page.getByTestId('nav-tool:passive-tree/tree').click();
  await expect(page.getByTestId('tree-canvas')).toBeVisible({ timeout: 60_000 });
  await page.getByTestId('tree-tab-build').click();
  await expect(page.getByTestId('tree-no-build')).toContainText('No build is active.');
  await page.getByTestId('tree-open-import').click();
  await expect(page.getByTestId('bi-paste')).toBeVisible();
});

test('a pasted Path of Building code becomes the active build with everything it holds', async () => {
  const page = L.appPage;
  await page.getByTestId('nav-tool:build-import/import').click();
  await page.getByTestId('bi-paste-text').fill(code);
  await page.getByTestId('bi-paste-import').click();
  await expect(page.getByTestId('bi-paste-note')).toHaveText(
    'Imported Blood Mage. It is now the active build.',
  );
  await expect(page.getByTestId('bi-active-class')).toHaveText('Blood Mage (Witch), level 95');
  await expect(page.getByTestId('bi-fact-items-value')).toHaveText('10');
  await expect(page.getByTestId('bi-fact-jewels-value')).toHaveText('6');
  await expect(page.getByTestId('bi-fact-flasks-value')).toHaveText('1');
  await expect(page.getByTestId('bi-stat-Life')).toContainText('1,930');
  await expect(page.getByTestId('bi-items').getByTestId('bi-item')).toHaveCount(10);
  await expect(page.getByTestId('bi-skills').getByTestId('bi-skill').first()).toBeVisible();
  await expect(page.getByTestId('bi-anointments')).toContainText('Preemptive Strike');
  await expect(page.getByTestId('bi-notables')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('bi-ascendancy')).toBeVisible();
  await expect(page.getByTestId('bi-jewel-list').getByTestId('bi-item')).toHaveCount(6);
  await expect(page.getByTestId('bi-used-row')).toHaveCount(7);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.waitForTimeout(300);
  await shot('page-build-import-summary');
  await page.getByTestId('bi-passives').scrollIntoViewIfNeeded();
  await shot('page-build-import-passives');
  await page.getByTestId('bi-used').scrollIntoViewIfNeeded();
  await shot('page-build-import-used');
  await page.getByTestId('bi-paste').scrollIntoViewIfNeeded();
  await shot('page-build-import-sources');
});

test('Inventory value prices the build gear and adds it to the scan', async () => {
  const page = L.appPage;
  await page.getByTestId('bi-equipment').getByTestId('bi-open-inventory-value').click();
  const gear = page.getByTestId('inventory-gear');
  await expect(gear).toContainText('Blood Mage (Witch), level 95, from Path of Building');
  // ten worn items, one charm, six jewels and one stack of soul cores
  await expect(gear.getByTestId('inventory-gear-row')).toHaveCount(18, { timeout: 30_000 });
  await expect(gear).toContainText(/\d+ rows? priced/);
  await gear.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot('page-inventory-gear');
  await page.getByTestId('inventory-gear-add').click();
  await expect(page.getByTestId('inventory-gear-add')).toHaveText('In the scan');
  await expect(page.getByTestId('inventory-scan')).toContainText('Current scan18');
  await page.getByTestId('inventory-scan').scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await shot('page-inventory-scan-with-gear');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('Passive tree shows the build, its class, ascendancy and allocated passives', async () => {
  const page = L.appPage;
  await page.getByTestId('nav-tool:passive-tree/tree').click();
  await expect(page.getByTestId('tree-canvas')).toBeVisible({ timeout: 60_000 });
  await page.getByTestId('tree-tab-build').click();
  await expect(page.getByTestId('tree-build-source')).toHaveText('Path of Building');
  await expect(page.getByTestId('tree-build-points')).toHaveText('117');
  await expect(page.getByTestId('tree-card')).toContainText('Witch, Blood Mage, 117 points, 7 ascendancy');
  await page.waitForTimeout(1200);
  await shot('page-passive-tree-active-build');
});

test('no window reported an error', () => {
  expect(errors).toEqual([]);
});
