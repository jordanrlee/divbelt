import { expect, test, type Page } from '@playwright/test';
import { FakeGame, focusGame, hook, launchApp, shootOverlay, type Launched } from './harness';

const ACCENTS = ['crimson', 'ember', 'gold', 'verdant', 'azure', 'violet'];
const PANEL = 'panel-notes/panel';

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

// page scripts run in the renderers, so they are written as strings for the Node typecheck
const cssVar = (page: Page, name: string) =>
  page.evaluate<string>(
    `getComputedStyle(document.documentElement).getPropertyValue(${JSON.stringify(name)}).trim()`,
  );

const zoom = (page: Page) => page.evaluate<number>('window.devicePixelRatio');

const setEditing = (on: boolean) => L.appPage.evaluate(`window.divbelt.invoke('overlay:editing', ${on})`);

const SAMPLE = `document.querySelector('[data-testid="appearance-preview"] .MuiButton-contained')`;

/** The background of the sample button, and the accent it should show, as rgb() strings. */
const buttonColors = (page: Page) =>
  page.evaluate<{ got: string; want: string }>(`(() => {
    const probe = document.createElement('div');
    probe.style.color = 'var(--ek-accent)';
    document.body.append(probe);
    const want = getComputedStyle(probe).color;
    probe.remove();
    return { got: getComputedStyle(${SAMPLE}).backgroundColor, want };
  })()`);

const transition = () => L.appPage.evaluate<string>(`getComputedStyle(${SAMPLE}).transitionDuration`);

interface Box {
  transform: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  innerWidth: number;
  innerHeight: number;
}

const panelBox = () =>
  L.overlay.evaluate<Box>(`(() => {
    const el = document.querySelector('[data-testid="${PANEL}"]');
    const r = el.getBoundingClientRect();
    return {
      transform: getComputedStyle(el).transform,
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
    };
  })()`);

test('the appearance page changes the app window and the overlay at once, and resets', async () => {
  test.setTimeout(180_000);
  await L.appPage.setViewportSize({ width: 1240, height: 820 });
  await L.appPage.getByTestId('nav-tool:appearance/appearance').click();
  await expect(L.appPage.getByTestId('appearance-accent-crimson')).toHaveAttribute('aria-checked', 'true');

  await focusGame(L.app, game);
  await hook(L.app, 'fireHotkey', 'notes/toggle');
  await expect(L.overlay.getByTestId(PANEL)).toBeVisible();
  // move mode shows the panel frame and a Done button in the accent
  await setEditing(true);
  await expect(L.overlay.getByRole('button', { name: 'Done' })).toBeVisible();
  const before = await panelBox();
  expect(before.transform).toBe('none');
  expect(await cssVar(L.overlay, '--ek-accent')).toBe(await cssVar(L.appPage, '--ek-accent'));

  for (const id of ACCENTS) {
    await L.appPage.getByTestId(`appearance-accent-${id}`).click();
    await expect(L.appPage.getByTestId(`appearance-accent-${id}`)).toHaveAttribute('aria-checked', 'true');
    const accent = await cssVar(L.appPage, '--ek-accent');
    await expect.poll(() => cssVar(L.overlay, '--ek-accent')).toBe(accent);
    expect(await cssVar(L.appPage, '--ek-scarlet')).toBe(await cssVar(L.appPage, '--ek-accent-light'));
    // the button eases to its new color
    await expect
      .poll(async () => (await buttonColors(L.appPage)).got)
      .toBe((await buttonColors(L.appPage)).want);
    await L.appPage.mouse.move(0, 0);
    await L.appPage.waitForTimeout(300);
    await L.appPage.screenshot({ path: `test-results/shots/appearance-${id}.png` });
    await focusGame(L.app, game);
    await L.overlay.waitForTimeout(300);
    await shootOverlay(L.app, `test-results/shots/appearance-overlay-${id}.png`);
  }

  // the largest panel size scales the panel and keeps it inside the game window
  await L.appPage.getByTestId('appearance-scale').focus();
  await L.appPage.keyboard.press('End');
  await expect(L.appPage.getByTestId('appearance-row-overlayScale')).toContainText('130%');
  await expect.poll(async () => (await panelBox()).transform).toBe('matrix(1.3, 0, 0, 1.3, 0, 0)');
  const big = await panelBox();
  expect(big.width).toBeCloseTo(before.width * 1.3, 0);
  expect(big.left).toBeGreaterThanOrEqual(0);
  expect(big.top).toBeGreaterThanOrEqual(0);
  expect(big.right).toBeLessThanOrEqual(big.innerWidth + 0.5);
  expect(big.bottom).toBeLessThanOrEqual(big.innerHeight + 0.5);

  await L.appPage.getByTestId('appearance-opacity').focus();
  await L.appPage.keyboard.press('Home');
  await expect(L.appPage.getByTestId('appearance-row-overlayOpacity')).toContainText('70%');
  await expect.poll(() => cssVar(L.overlay, '--ek-overlay-surface')).toBe('rgba(18, 16, 17, 0.7)');
  await focusGame(L.app, game);
  await L.overlay.waitForTimeout(300);
  await shootOverlay(L.app, 'test-results/shots/appearance-overlay-scale-130.png');

  // large text zooms the app window only
  await L.appPage.getByTestId('appearance-text-size').locator('..').getByRole('combobox').click();
  await L.appPage.getByRole('option', { name: 'Large' }).click();
  await expect.poll(() => zoom(L.appPage)).toBeCloseTo(1.125, 3);
  expect(await zoom(L.overlay)).toBe(1);
  await L.appPage.mouse.move(0, 0);
  await L.appPage.waitForTimeout(300);
  await L.appPage.screenshot({ path: 'test-results/shots/appearance-large-text.png' });

  // reduced motion stops transitions
  expect(await transition()).not.toBe('0s');
  await L.appPage.getByTestId('appearance-motion').click();
  await expect.poll(transition).toBe('0s');

  // the choices persist across a reload
  await L.appPage.reload();
  await expect(L.appPage.getByTestId('appearance-accent-violet')).toHaveAttribute('aria-checked', 'true');
  await expect(L.appPage.getByTestId('appearance-row-overlayScale')).toContainText('130%');
  await expect.poll(() => zoom(L.appPage)).toBeCloseTo(1.125, 3);

  await L.appPage.getByRole('button', { name: 'Reset to defaults' }).click();
  await expect(L.appPage.getByTestId('appearance-accent-crimson')).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => cssVar(L.overlay, '--ek-accent')).toBe('#c4161f');
  await expect.poll(async () => (await panelBox()).transform).toBe('none');
  expect(await panelBox()).toEqual(before);
  expect(await cssVar(L.overlay, '--ek-overlay-surface')).toBe('rgba(18, 16, 17, 0.94)');
  await expect.poll(() => zoom(L.appPage)).toBe(1);
  await expect.poll(transition).not.toBe('0s');
  await expect(L.appPage.getByRole('alert')).toHaveCount(0);
  await L.appPage.mouse.move(0, 0);
  await L.appPage.waitForTimeout(300);
  await L.appPage.screenshot({ path: 'test-results/shots/appearance-reset.png' });
  await setEditing(false);
  expect(errors).toEqual([]);
});
