import { expect, test } from '@playwright/test';
import { findClaudeCode } from '../apps/desktop/src/main/mcp/claude-code';
import { allowClaudeChanges, callJson, connectLikeClaude, desktopConfig } from './claude-client';
import {
  ASK_HOTKEY,
  bindHotkey,
  FakeGame,
  focusGame,
  hook,
  launchApp,
  shootOverlay,
  type Launched,
} from './harness';

// a real Claude Code run, with the player's own Claude Code sign-in
const claudeCode = findClaudeCode();

test.describe('DivBelt starts Claude Code for a question', () => {
  test.skip(!claudeCode, 'Claude Code is not installed on this computer');
  let L: Launched;
  let game: FakeGame;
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

  test('a spoken question with no listening session gets an answer from a background Claude Code run', async () => {
    test.setTimeout(180_000);
    const page = L.appPage;
    await page.setViewportSize({ width: 1240, height: 900 });
    await allowClaudeChanges(page);
    const card = page.getByTestId('claude-ask-card');
    await expect(page.getByTestId('claude-ask-run')).toBeChecked();
    await expect(card.getByTestId('claude-ask-listening')).toHaveText('Ready');
    // Haiku, so the run does not depend on the account's default model and its usage limits
    await page.getByTestId('claude-ask-model').locator('..').getByRole('combobox').click();
    await page.getByRole('option', { name: 'Haiku' }).click();
    await expect(page.locator('.MuiPopover-root')).toHaveCount(0);
    await card.screenshot({ path: 'test-results/shots/claude-ask-card-ready.png' });
    await bindHotkey(page, 'claude/ask', 'Control+Alt+Shift+J', ASK_HOTKEY.label);

    await hook(L.app, 'feedLog', [
      '2026/12/03 16:00:00 1 a [DEBUG Client 1] Generating level 2 area "G1_2" with seed 1',
      '2026/12/03 16:00:01 1 a [INFO Client 1] [SCENE] Set Source [Clearfell]',
    ]);

    await focusGame(L.app, game);
    await game.press(ASK_HOTKEY.key, ASK_HOTKEY.mods);
    await expect(L.overlay.getByTestId('claude-ask-status')).toHaveText('Ready');
    await expect(L.overlay.getByTestId('claude-ask-input')).toBeFocused();
    await game.type('what zone am i in\n');
    await expect(L.overlay.getByTestId('claude-ask')).toBeHidden();

    await expect(L.overlay.getByTestId('claude-panel-asked')).toHaveText('You: what zone am i in');
    await expect(L.overlay.getByTestId('claude-panel-text')).toHaveText('Claude is answering.');
    const started = Date.now();
    // Claude reads the zone with the app's tools and shows the answer with claude_say
    await expect(L.overlay.getByTestId('claude-panel-text')).toContainText('Clearfell', { timeout: 120_000 });
    test
      .info()
      .annotations.push({ type: 'answer seconds', description: String((Date.now() - started) / 1000) });
    await expect(L.overlay.getByTestId('claude-panel-asked')).toHaveText('You: what zone am i in');
    await shootOverlay(L.app, 'test-results/shots/claude-code-run-answer.png');

    // the player moves on, then asks a follow-up that only the same conversation can answer
    await hook(L.app, 'feedLog', [
      '2026/12/03 16:05:00 1 a [DEBUG Client 1] Generating level 3 area "G1_3" with seed 1',
      '2026/12/03 16:05:01 1 a [INFO Client 1] [SCENE] Set Source [The Grelwood]',
    ]);
    await focusGame(L.app, game);
    await game.press(ASK_HOTKEY.key, ASK_HOTKEY.mods);
    await expect(L.overlay.getByTestId('claude-ask-conversation')).toContainText(
      'Continues: what zone am i in',
    );
    await expect(L.overlay.getByTestId('claude-ask-new')).toHaveText('New conversation (Ctrl+N)');
    await expect(L.overlay.getByTestId('claude-ask-input')).toBeFocused();
    await shootOverlay(L.app, 'test-results/shots/claude-ask-follow-up.png');
    await game.type('which zone did you name in your last answer\n');
    await expect(L.overlay.getByTestId('claude-panel-asked')).toHaveText(
      'You: which zone did you name in your last answer',
      { timeout: 120_000 },
    );
    // only the earlier conversation holds Clearfell; the answer may also name the current zone
    await expect(L.overlay.getByTestId('claude-panel-text')).toContainText('Clearfell');
    await shootOverlay(L.app, 'test-results/shots/claude-code-run-follow-up-answer.png');

    // the Claude page lists the run's calls; each answer came through claude_say
    await page.getByTestId('nav-tool:claude/claude').click();
    await expect(page.getByTestId('claude-activity-row').filter({ hasText: 'claude_say' })).toHaveCount(2);

    expect(await hook<string[]>(L.app, 'pasted')).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('with the switch on, a Haiku run answers even while a session listens', async () => {
    test.setTimeout(180_000);
    const page = L.appPage;
    const { client } = await connectLikeClaude(await desktopConfig(page));
    try {
      // a listening session waits for questions
      const waiting = callJson<{ question: string | null }>(client, 'claude_next_question', {
        timeoutSeconds: 55,
      });
      const card = page.getByTestId('claude-ask-card');
      await expect(card.getByTestId('claude-ask-listening')).toHaveText('Session listening');

      await page.getByTestId('claude-ask-run-always').click();
      await page.getByTestId('claude-ask-model').locator('..').getByRole('combobox').click();
      await page.getByRole('option', { name: 'Haiku' }).click();
      await expect(page.locator('.MuiPopover-root')).toHaveCount(0);
      await expect(card.getByTestId('claude-ask-listening')).toHaveText('Ready');
      await card.screenshot({ path: 'test-results/shots/claude-ask-card-haiku.png' });

      await hook(L.app, 'feedLog', [
        '2026/12/03 16:10:00 1 a [DEBUG Client 1] Generating level 3 area "G1_3" with seed 1',
        '2026/12/03 16:10:01 1 a [INFO Client 1] [SCENE] Set Source [The Grelwood]',
      ]);
      await focusGame(L.app, game);
      await game.press(ASK_HOTKEY.key, ASK_HOTKEY.mods);
      await expect(L.overlay.getByTestId('claude-ask-input')).toBeFocused();
      // Ctrl+N leaves the last conversation, so this question starts a new one
      await expect(L.overlay.getByTestId('claude-ask-conversation')).toBeVisible();
      await game.press('N', ['Ctrl']);
      await expect(L.overlay.getByTestId('claude-ask-conversation')).toBeHidden();
      await expect(L.overlay.getByTestId('claude-ask-hint')).toHaveText('Enter sends. Esc closes.');
      await expect(L.overlay.getByTestId('claude-ask-input')).toBeFocused();
      await shootOverlay(L.app, 'test-results/shots/claude-ask-new-conversation.png');
      await game.type('what zone am i in now\n');
      await expect(L.overlay.getByTestId('claude-panel-asked')).toHaveText('You: what zone am i in now');
      const started = Date.now();
      await expect(L.overlay.getByTestId('claude-panel-text')).toContainText('Grelwood', {
        timeout: 120_000,
      });
      test.info().annotations.push({
        type: 'haiku answer seconds',
        description: String((Date.now() - started) / 1000),
      });
      await shootOverlay(L.app, 'test-results/shots/claude-code-run-haiku-answer.png');

      // the run answered; the listening session never got the question
      await expect(waiting).resolves.toMatchObject({ question: null });
      await page.getByTestId('nav-tool:claude/claude').click();
      await expect(page.getByTestId('claude-activity-row').filter({ hasText: 'claude_say' })).toHaveCount(3);
    } finally {
      await client.close();
    }
    expect(errors).toEqual([]);
  });
});
