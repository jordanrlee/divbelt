import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launchApp, type Launched } from './harness';

// a public PoB2 build whose amulet anoints Preemptive Strike
const code = readFileSync(join(process.cwd(), 'packages/build/test/fixtures/maxroll-c75wj0yu.txt'), 'utf8');
const TRIBAL_FURY = 750;

let L: Launched;
const errors: string[] = [];

test.beforeAll(async () => {
  L = await launchApp();
  L.appPage.on('pageerror', (e) => errors.push(e.message));
  await L.appPage.setViewportSize({ width: 1240, height: 900 });
});

test.afterAll(async () => {
  await L?.app.close();
});

const shot = (name: string) => L.appPage.screenshot({ path: `test-results/shots/${name}.png` });

async function search(q: string) {
  const page = L.appPage;
  await page.getByTestId('inst-find').fill(q);
  await expect(page.getByTestId('inst-find-list').getByRole('button').first()).toHaveAccessibleName(
    'Tribal Fury',
    { timeout: 60_000 },
  );
}

test('the owner finds Tribal Fury by name and by what it does', async () => {
  const page = L.appPage;
  await page.getByTestId('nav-tool:instilling/instilling').click();
  for (const [i, q] of ['Tribal Fury', 'Strikes deal splash damage'].entries()) {
    await search(q);
    const detail = page.getByTestId('inst-find-detail');
    await expect(detail).toContainText('Tribal Fury');
    await expect(page.getByTestId('inst-find-stats')).toHaveText('Strikes deal Splash Damage');
    const recipe = page.getByTestId('inst-find-recipe');
    await expect(recipe).toContainText('Concentrated Liquid Isolation');
    await expect(recipe).toContainText('Diluted Liquid Ire');
    await expect(page.getByTestId('inst-find-total')).not.toContainText('No price', { timeout: 30_000 });
    const tree = page.getByTestId('inst-find-tree');
    await expect(tree.locator(`[data-node="${TRIBAL_FURY}"]`)).toHaveAttribute('data-state', 'target');
    await expect(detail).toContainText('Import a build to see how far this notable is from your tree');
    await page.getByTestId('inst-finder').scrollIntoViewIfNeeded();
    await shot(`page-instilling-find-${i}`);
  }
});

test('with a build, the finder shows the path from the build and its anointment', async () => {
  const page = L.appPage;
  await page.getByTestId('nav-tool:build-import/import').click();
  await page.getByTestId('bi-paste-text').fill(code);
  await page.getByTestId('bi-paste-import').click();
  await expect(page.getByTestId('bi-paste-note')).toContainText('It is now the active build.');
  await page.getByTestId('nav-tool:instilling/instilling').click();
  await search('Tribal Fury');
  await expect(page.getByTestId('inst-find-detail')).toContainText(/\d+ points from /);
  const tree = page.getByTestId('inst-find-tree');
  await expect(tree.locator('[data-state="path"]').first()).toBeAttached();
  await shot('page-instilling-find-build');
  await page.getByTestId('inst-find').fill('Preemptive Strike');
  const first = page.getByTestId('inst-find-list').getByRole('button').first();
  await expect(first).toHaveAccessibleName('Preemptive Strike');
  await expect(first).toContainText('Build');
  await shot('page-instilling-find-anointed');
});

test('no window reported an error', () => {
  expect(errors).toEqual([]);
});
