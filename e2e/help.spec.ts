import { expect, test } from '@playwright/test';
import { bindHotkey, launchApp, skipTour, type Launched } from './harness';

let L: Launched;
const errors: string[] = [];
const SHOTS = 'test-results/shots';
const STEPS = 6;

test.beforeAll(async () => {
  L = await launchApp({}, { keepTour: true });
  L.appPage.on('pageerror', (e) => errors.push(e.message));
  await L.appPage.setViewportSize({ width: 1240, height: 820 });
});

test.afterAll(async () => {
  await L?.app.close();
});

const stepText = (k: number) => `Step ${k} of ${STEPS}`;

test('the tour shows on a fresh profile, walks every step and can be skipped', async () => {
  const page = L.appPage;
  const card = page.getByTestId('tour-card');
  await expect(card).toBeVisible();
  await expect(page.getByTestId('tour-step')).toHaveText(stepText(1));
  await expect(page.getByTestId('tour-next')).toBeFocused();
  for (let k = 1; k <= STEPS; k++) {
    await expect(page.getByTestId('tour-step')).toHaveText(stepText(k));
    // the cut-out and the card slide to their place
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/help-tour-${k}.png` });
    if (k < STEPS) await page.getByTestId('tour-next').click();
  }
  await expect(page.getByTestId('tour-next')).toHaveText('Done');
  await page.getByTestId('tour-back').click();
  await expect(page.getByTestId('tour-step')).toHaveText(stepText(STEPS - 1));
  await page.getByTestId('tour-skip').click();
  await expect(page.getByTestId('tour')).toHaveCount(0);
  // nothing blocks input once the tour ends
  await page.getByTestId('nav-settings').click();
  await expect(page.getByTestId('settings-tab-general')).toBeVisible();
  await page.getByTestId('nav-home').click();
  await expect(page.getByTestId('move-mode')).toBeVisible();
});

test('the Help page renders its guides, search, hotkeys and report tabs', async () => {
  const page = L.appPage;
  await page.getByTestId('nav-tool:help/help').click();
  const reader = page.getByTestId('help-guide');
  await expect(reader.getByRole('heading', { name: 'Getting started' })).toBeVisible();
  await expect(reader.getByText('Use windowed fullscreen')).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/help-page.png` });

  await page.getByTestId('help-search').fill('heatmap');
  const first = page.getByTestId('help-guide-list').getByRole('option').first();
  await expect(first).toHaveAttribute('data-testid', 'help-guide-heatmap');
  await first.click();
  await expect(reader.getByRole('heading', { name: 'Heatmap', exact: true })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/help-search.png` });

  await page.getByTestId('help-search').fill('Dock to');
  await expect(page.getByTestId('help-guide-list').getByRole('option').first()).toBeVisible();
  await page.getByTestId('help-guide-list').getByRole('option').first().click();
  await page.screenshot({ path: `${SHOTS}/help-search-table.png` });

  await page.getByTestId('help-tab-hotkeys').click();
  const sheet = page.getByTestId('help-hotkeys');
  await expect(sheet.getByTestId('help-hotkeys-price-check')).toBeVisible();
  await expect(sheet.getByTestId('help-hotkeys-help')).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/help-hotkeys.png` });

  await page.getByTestId('help-tab-report').click();
  await expect(page.getByTestId('help-report')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/help-report.png` });
  expect(errors).toEqual([]);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('every tool page has a help icon that opens its guide in a drawer', async () => {
  const page = L.appPage;
  for (const group of await page.locator('[data-testid^="nav-group-"][aria-expanded="false"]').all()) {
    await group.click();
  }
  const keys: string[] = [];
  for (const item of await page.locator('[data-testid^="nav-tool:"]').all()) {
    keys.push((await item.getAttribute('data-testid'))!.slice(4));
  }
  expect(keys.length).toBeGreaterThan(30);
  for (const key of keys) {
    await page.getByTestId(`nav-${key}`).click();
    const icon = page.getByTestId('page-help');
    if (key === 'tool:help/help') {
      await expect(page.getByTestId('help-guide')).toBeVisible();
      await expect(icon).toHaveCount(0);
      continue;
    }
    await expect(icon, key).toBeVisible();
    await icon.click();
    const drawer = page.getByTestId('guide-drawer');
    await expect(drawer.getByRole('heading', { level: 2 }).first(), key).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
  }

  await page.getByTestId('nav-tool:regex/builder').click();
  await page.getByTestId('page-help').hover();
  await expect(page.getByRole('tooltip', { name: 'How to use this tool' })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/help-icon.png` });
  await page.getByTestId('page-help').click();
  const drawer = page.getByTestId('guide-drawer');
  await expect(drawer.getByRole('heading', { name: 'Regex', exact: true })).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/help-drawer.png` });
  await page.getByTestId('guide-body').hover();
  await page.mouse.wheel(0, 20000);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/help-drawer-end.png` });

  await page.getByTestId('guide-open-help').click();
  await expect(drawer).toHaveCount(0);
  await expect(
    page.getByTestId('help-guide').getByRole('heading', { name: 'Regex', exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId('help-guide-regex')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('help-guide-regex')).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: `${SHOTS}/help-from-drawer.png` });
  expect(errors).toEqual([]);
});

test('the tour starts again from the Help page and returns there', async () => {
  const page = L.appPage;
  await page.getByTestId('help-tab-guides').click();
  await page.getByTestId('help-tour').click();
  await expect(page.getByTestId('tour-step')).toHaveText(stepText(1));
  await page.getByTestId('tour-next').click();
  await page.getByTestId('tour-next').click();
  await page.getByTestId('tour-next').click();
  await expect(page.getByTestId('move-mode')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tour')).toHaveCount(0);
  await expect(page.getByTestId('help-guide')).toBeVisible();
});

const VIDEO = `document.querySelector('[data-testid="guide-video"]')`;

test('the price check guide is short, shows the live key and follows a rebind', async () => {
  const page = L.appPage;
  if (await page.getByTestId('tour').isVisible()) await skipTour(page);
  await page.getByTestId('nav-tool:price-check/prices').click();
  await page.getByTestId('page-help').click();
  const drawer = page.getByTestId('guide-drawer');
  const key = drawer.getByTestId('guide-key-price-check/check');
  const video = drawer.getByTestId('guide-video');
  await expect(video).toBeVisible();
  await expect.poll(() => page.evaluate<number>(`${VIDEO}.duration`)).toBeGreaterThan(5);
  for (const at of [2, 5, 8, 11, 14]) {
    await page.evaluate(`${VIDEO}.currentTime = ${at}`);
    await page.waitForTimeout(600);
    await video.screenshot({ path: `${SHOTS}/help-price-check-video-${at}.png` });
  }
  await expect(key).toHaveText('Ctrl+D');
  await expect(drawer.getByTestId('guide-keys-price-check')).toContainText('Ctrl+Alt+D');
  await expect(page.getByTestId('guide-more')).not.toHaveAttribute('open', '');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/help-price-check.png` });
  await page.getByTestId('guide-more').locator('summary').click();
  await page.screenshot({ path: `${SHOTS}/help-price-check-more.png` });
  await page.keyboard.press('Escape');

  await bindHotkey(page, 'price-check/check', 'Control+Shift+F6', 'Ctrl+Shift+F6');
  await page.getByTestId('nav-tool:price-check/prices').click();
  await page.getByTestId('page-help').click();
  await expect(drawer.getByTestId('guide-key-price-check/check')).toHaveText('Ctrl+Shift+F6');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/help-price-check-rebound.png` });
  await page.keyboard.press('Escape');
});

test('Show me closes the drawer and rings the control the step names', async () => {
  const page = L.appPage;
  await page.getByTestId('nav-tool:heatmap/heatmap').click();
  await page.getByTestId('page-help').click();
  await expect(page.getByTestId('guide-show-hm-class')).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/help-show-me-drawer.png` });
  await page.getByTestId('guide-show-hm-class').click();
  await expect(page.getByTestId('guide-drawer')).toHaveCount(0);
  const ring = page.getByTestId('ek-show-me');
  await expect(ring).toBeVisible();
  const target = (await page.evaluate(`(() => {
    const el = document.querySelector('[data-testid="hm-class"]');
    const r = (el.closest('.MuiInputBase-root, .MuiButtonBase-root') || el).getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width };
  })()`)) as { x: number; y: number; width: number };
  const box = (await ring.boundingBox())!;
  expect(Math.abs(box.x + 6 - target.x)).toBeLessThan(2);
  expect(Math.abs(box.y + 6 - target.y)).toBeLessThan(2);
  expect(Math.abs(box.width - 12 - target.width)).toBeLessThan(2);
  await page.screenshot({ path: `${SHOTS}/help-show-me.png` });
  await page.mouse.click(5, 5);
  await expect(ring).toHaveCount(0);
  expect(errors).toEqual([]);
});
