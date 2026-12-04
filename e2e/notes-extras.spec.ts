import { expect, test, type Page } from '@playwright/test';
import { FakeGame, focusGame, hook, launchApp, shootOverlay, type Launched } from './harness';

const PANEL = 'panel-notes/panel';

let game: FakeGame;
let L: Launched;
const errors: string[] = [];

test.beforeAll(async () => {
  L = await launchApp();
  L.appPage.on('pageerror', (e) => errors.push(`app: ${e.message}`));
  L.overlay.on('pageerror', (e) => errors.push(`overlay: ${e.message}`));
  game = await FakeGame.start();
});

test.afterAll(async () => {
  await L?.app.close();
  await game?.stop();
});

const body = (page: Page) => page.getByTestId('notes-body');
const value = (page: Page) => body(page).inputValue();
// page scripts run in the renderer, so they are written as strings for the Node typecheck
const caretToEnd = (page: Page) =>
  page.evaluate(
    `(() => { const t = document.querySelector('[data-testid="notes-body"]'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); })()`,
  );

test('the toolbar builds a rich note that the preview and the overlay draw', async () => {
  test.setTimeout(120_000);
  const page = L.appPage;
  await page.setViewportSize({ width: 1240, height: 900 });
  await page.getByTestId('nav-tool:notes/notes').click();
  await page.getByTestId('notes-add').click();
  await page.getByTestId('notes-title').fill('Act 2 plan');

  await body(page).click();
  await page.keyboard.type('Boss room');
  await page.getByTestId('notes-tool-heading').click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Drop the ');
  await page.keyboard.press('Control+B');
  await page.keyboard.type('Uncut Spirit Gem');
  await expect.poll(() => value(page)).toBe('# Boss room\nDrop the **Uncut Spirit Gem**');

  // the color goes around a selection and Ctrl+Z takes a toolbar change back
  await page.keyboard.press('End');
  await page.keyboard.type(' rare');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.getByTestId('notes-tool-color').click();
  await page.getByTestId('notes-color-preset-rare').click();
  await page.getByTestId('notes-color-save').click();
  await expect.poll(() => value(page)).toBe('# Boss room\nDrop the **Uncut Spirit Gem** {#FFFF77}rare{/}');
  await page.keyboard.press('Control+Z');
  await expect.poll(() => value(page)).toBe('# Boss room\nDrop the **Uncut Spirit Gem** rare');
  await page.keyboard.press('Control+Shift+Z');
  await expect.poll(() => value(page)).toBe('# Boss room\nDrop the **Uncut Spirit Gem** {#FFFF77}rare{/}');

  await caretToEnd(page);
  await page.getByTestId('notes-tool-icon').click();
  await page.getByTestId('notes-icons-search').fill('spirit');
  await page.getByTestId('notes-icons-auto_awesome').click();
  await page.getByTestId('notes-tool-divider').click();
  await page.keyboard.type('Get the key');
  await page.getByTestId('notes-tool-check').click();
  await caretToEnd(page);
  await page.getByTestId('notes-tool-table').click();
  await caretToEnd(page);
  await page.getByTestId('notes-tool-chart').click();
  await page.getByTestId('notes-chart-bar').click();
  await caretToEnd(page);
  await page.getByTestId('notes-tool-chart').click();
  await page.getByTestId('notes-chart-line').click();

  const text = await value(page);
  expect(text).toContain(':auto_awesome:\n---\n- [ ] Get the key\n| Item | Count | Note |');
  expect(text).toContain('\n```chart bar\n');
  expect(text).toContain('\n```chart line\n');
  await page.mouse.move(0, 0);
  await expect(page.getByTestId('notes-chart-line')).toBeHidden();
  await page.screenshot({ path: 'test-results/shots/notes-extras-write.png' });

  await page.getByTestId('notes-mode-preview').click();
  const preview = page.getByTestId('notes-preview');
  await expect(preview.getByTestId('note-h1')).toHaveText('Boss room');
  await expect(preview.getByTestId('note-icon-auto_awesome')).toBeVisible();
  await expect(preview.getByTestId('note-table')).toBeVisible();
  await expect(preview.getByTestId('note-bar')).toHaveCount(3);
  await expect(preview.getByTestId('note-line')).toHaveCount(2);
  await page.screenshot({ path: 'test-results/shots/notes-extras-preview.png' });
  await preview.getByTestId('note-chart').last().scrollIntoViewIfNeeded();
  const svg = preview.locator('[data-chart-type="line"] svg');
  const box = (await svg.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height / 2);
  await expect(preview.getByTestId('note-chart-tip')).toContainText('Wed');
  await page.screenshot({ path: 'test-results/shots/notes-extras-preview-chart.png' });
  await page.getByTestId('notes-mode-write').click();

  // the overlay draws the same note
  await focusGame(L.app, game);
  await hook(L.app, 'fireHotkey', 'notes/toggle');
  const panel = L.overlay.getByTestId(PANEL);
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('note-h1')).toHaveText('Boss room');
  await expect(panel.getByTestId('note-table')).toBeVisible();
  await expect(panel.getByTestId('note-bar')).toHaveCount(3);
  await expect(panel.getByTestId('notes-progress')).toHaveText('0/1');
  await L.overlay.waitForTimeout(500);
  await shootOverlay(L.app, 'test-results/shots/notes-extras-overlay.png');
});

const SKULL = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="10" r="8" fill="#e8323a"/><rect x="8" y="16" width="8" height="6" fill="#e8323a"/></svg>',
);

test('an uploaded icon and a lazy Material icon show in the note and the overlay', async () => {
  test.setTimeout(120_000);
  const page = L.appPage;
  await page.getByTestId('notes-mode-write').click();
  await body(page).fill('Boss ');
  await caretToEnd(page);
  await page.getByTestId('notes-tool-icon').click();
  await page.getByTestId('notes-icons-pack-custom').click();
  await expect(page.getByText('No icons yet. Upload your own images.')).toBeVisible();
  await page.getByTestId('notes-icons-file').setInputFiles([
    { name: 'Boss Skull.svg', mimeType: 'image/svg+xml', buffer: SKULL },
    { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') },
  ]);
  await expect(page.getByTestId('notes-icons-upload-message')).toHaveText(
    'Added 1 icon.notes.txt: Use an SVG, PNG or WebP image.',
  );
  await page.mouse.move(0, 0);
  await page.screenshot({ path: 'test-results/shots/notes-icons-custom.png' });
  await page.getByTestId('notes-icons-custom-boss_skull').click();
  await page.keyboard.type(' and ');
  await page.getByTestId('notes-tool-icon').click();
  await page.getByTestId('notes-icons-pack-material').click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/shots/notes-icons-material.png' });
  await page.getByTestId('notes-icons-search').fill('pentagon');
  await page.getByTestId('notes-icons-pentagon').click();
  await expect.poll(() => value(page)).toBe('Boss :custom/boss_skull: and :pentagon:');

  await page.getByTestId('notes-mode-preview').click();
  const preview = page.getByTestId('notes-preview');
  await expect(preview.getByTestId('note-icon-custom-boss_skull')).toHaveAttribute(
    'src',
    /^data:image\/svg\+xml;base64,/,
  );
  await expect(preview.getByTestId('note-icon-pentagon')).toHaveJSProperty('tagName', 'svg');
  await page.screenshot({ path: 'test-results/shots/notes-icons-preview.png' });

  const panel = L.overlay.getByTestId(PANEL);
  await expect(panel.getByTestId('note-icon-custom-boss_skull')).toBeVisible();
  await expect(panel.getByTestId('note-icon-pentagon')).toHaveJSProperty('tagName', 'svg');
  await L.overlay.waitForTimeout(400);
  await shootOverlay(L.app, 'test-results/shots/notes-icons-overlay.png');

  // a deleted icon falls back to its name in the overlay as well
  await page.getByTestId('notes-mode-write').click();
  await page.getByTestId('notes-tool-icon').click();
  await page.getByTestId('notes-icons-pack-custom').click();
  await page.getByTestId('notes-icons-custom-boss_skull').hover();
  await page.getByTestId('notes-icons-custom-boss_skull-delete').click();
  await page.getByTestId('notes-icons-custom-boss_skull-delete').click();
  await expect(page.getByText('No icons yet. Upload your own images.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toContainText(':custom/boss_skull:');
});

test('no window reported an error', () => {
  expect(errors).toEqual([]);
});
