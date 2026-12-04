import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { unzipSync } from 'fflate';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { ToolListChangedNotificationSchema } from '@modelcontextprotocol/sdk/types.js';
import {
  allowClaudeChanges,
  callJson,
  connectLikeClaude,
  desktopConfig,
  textOf,
  type DesktopConfig,
} from './claude-client';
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

let game: FakeGame;
let L: Launched;
const errors: string[] = [];
const clients: Client[] = [];
const connect = async (config: DesktopConfig, env?: Record<string, string>) => {
  const c = await connectLikeClaude(config, env);
  clients.push(c.client);
  return c;
};

test.beforeAll(async () => {
  L = await launchApp();
  L.appPage.on('pageerror', (e) => errors.push(`app: ${e.message}`));
  game = await FakeGame.start();
  await focusGame(L.app, game);
});

test.afterAll(async () => {
  for (const c of clients) await c.close().catch(() => undefined);
  await L?.app.close();
  await game?.stop();
});

test('Claude connects through the bridge, sees tools only when allowed, and writes a note the page shows', async () => {
  test.setTimeout(120_000);
  const page = L.appPage;
  await page.setViewportSize({ width: 1240, height: 900 });
  await page.getByTestId('nav-tool:claude/claude').click();
  await expect(page.getByTestId('claude-connection')).toHaveText('Not connected');
  await expect(page.getByTestId('claude-enabled')).not.toBeChecked();
  await page.screenshot({ path: 'test-results/shots/claude-off.png' });

  const config = JSON.parse(await page.getByTestId('claude-setup-desktop').innerText()) as DesktopConfig;
  expect(config.mcpServers.divbelt.args).toEqual([
    expect.stringMatching(/out[\\/]main[\\/]bridge\.cjs$/),
    '--user-data',
    L.userData,
    '--launch-exe',
    config.mcpServers.divbelt.command,
    '--launch-arg',
    expect.stringMatching(/apps[\\/]desktop$/),
  ]);
  expect(await page.getByTestId('claude-setup-code').innerText()).toContain(
    'claude mcp add --scope user divbelt --env ELECTRON_RUN_AS_NODE=1 -- ',
  );

  const { client } = await connect(config);
  expect(client.getInstructions()).toMatch(/No tool can press a key, click, copy or paste in the game/);
  await expect(page.getByTestId('claude-connection')).toHaveText('e2e-claude');
  // access is off by default, so Claude sees nothing
  expect((await client.listTools()).tools).toEqual([]);

  let listChanged = 0;
  client.setNotificationHandler(ToolListChangedNotificationSchema, () => void listChanged++);
  await page.getByTestId('claude-enabled').click();
  await expect.poll(() => listChanged).toBeGreaterThan(0);
  const readOnly = (await client.listTools()).tools.map((t) => t.name);
  expect(readOnly).toEqual(
    expect.arrayContaining(['app_status', 'pob_live_stats', 'notes_read', 'economy_prices']),
  );
  expect(readOnly).not.toContain('notes_write');
  expect(readOnly.some((n) => /capture|paste|clipboard|key/i.test(n))).toBe(false);

  await page.getByTestId('claude-access-level').locator('..').getByRole('combobox').click();
  await page.getByRole('option', { name: 'Read and change' }).click();
  await expect.poll(async () => (await client.listTools()).tools.map((t) => t.name)).toContain('notes_write');

  const status = async () =>
    JSON.parse(textOf(await client.callTool({ name: 'app_status', arguments: {} }))) as {
      game: { found: boolean };
      tools: Array<{ id: string }>;
    };
  // the app finds the fake game window a moment after it opens
  await expect.poll(async () => (await status()).game.found).toBe(true);
  expect((await status()).tools.map((t) => t.id)).toContain('notes');

  const wrote = await client.callTool({
    name: 'notes_write',
    arguments: { title: 'Plan from Claude', body: '# Breach\n- [ ] Clear 3 breaches' },
  });
  expect(wrote.isError).toBeFalsy();
  const { id } = JSON.parse(textOf(wrote)) as { id: number };

  // the zone change from Client.txt arrives as an event Claude can read
  const since = (
    JSON.parse(textOf(await client.callTool({ name: 'events_recent', arguments: {} }))) as { cursor: number }
  ).cursor;
  await hook(L.app, 'feedLog', [
    '2026/11/29 12:00:00 1 a [DEBUG Client 1] Generating level 12 area "G1_13_1" with seed 1',
    '2026/11/29 12:00:01 1 a [INFO Client 1] [SCENE] Set Source [Ogham Farmlands]',
  ]);
  const waited = JSON.parse(
    textOf(
      await client.callTool({
        name: 'events_wait',
        arguments: { since, kinds: ['zone'], timeoutSeconds: 10 },
      }),
    ),
  ) as { event: { kind: string; data: { name: string; areaLevel: number } } };
  expect(waited.event).toMatchObject({ kind: 'zone', data: { name: 'Ogham Farmlands', areaLevel: 12 } });

  // the activity list shows each call, newest first
  const rows = page.getByTestId('claude-activity-row');
  await expect(rows.first()).toContainText('events_wait');
  await expect(rows.nth(1)).toContainText('events_recent');
  await expect(rows.nth(2)).toContainText('notes_write');
  await page.screenshot({ path: 'test-results/shots/claude-on.png' });
  await page.getByTestId('claude-tools').screenshot({ path: 'test-results/shots/claude-tools.png' });
  await page.getByTestId('claude-activity').screenshot({ path: 'test-results/shots/claude-activity.png' });

  // the player turns one tool off; Claude's next call is refused
  await page.getByTestId('claude-tools-search').fill('write a note');
  await page.getByTestId('claude-tool-notes_write-toggle').click();
  const refused = await client.callTool({ name: 'notes_write', arguments: { body: 'x' } });
  expect(refused.isError).toBe(true);
  expect(textOf(refused)).toMatch(/not available/);

  await page.getByTestId('nav-tool:notes/notes').click();
  await expect(page.getByText('Plan from Claude').first()).toBeVisible();
  const read = JSON.parse(textOf(await client.callTool({ name: 'notes_read', arguments: { id } }))) as {
    body: string;
  };
  expect(read.body).toBe('# Breach\n- [ ] Clear 3 breaches');

  // a chat reply reaches the clipboard only after the player allows it
  await hook(L.app, 'feedLog', [
    '2026/11/29 12:00:02 1 a [INFO Client 1] @From Buyer_One: still selling the Divine Orb?',
  ]);
  const whisper = await callJson<Array<{ key: string }>>(client, 'chat_log_recent', { channel: 'whisper' });
  expect(whisper[0]!.key).toMatch(/^whisper:/);
  const names = async () => (await client.listTools()).tools.map((t) => t.name);
  expect(await names()).not.toContain('chat_log_copy_reply');
  await page.getByTestId('nav-tool:claude/claude').click();
  await page.getByTestId('claude-clipboard').click();
  await expect.poll(names).toContain('chat_log_copy_reply');
  const copied = await client.callTool({
    name: 'chat_log_copy_reply',
    arguments: { key: whisper[0]!.key, text: 'yes, sending invite' },
  });
  expect(textOf(copied)).toBe(
    'Copied "@Buyer_One yes, sending invite". The player sends it with Enter, Ctrl+V, Enter.',
  );
  await expect.poll(() => hook<string>(L.app, 'clipboard')).toBe('@Buyer_One yes, sending invite');

  // nothing went to the game
  expect(await hook<string[]>(L.app, 'pasted')).toEqual([]);

  // Claude's message shows over the game and every click still goes to the game
  await page.getByTestId('nav-tool:claude/claude').click();
  await page.getByTestId('claude-tools-search').fill('message');
  const said = await client.callTool({
    name: 'claude_say',
    arguments: { text: 'Ogham Farmlands: the Crowbell is to the north.', tone: 'good', seconds: 30 },
  });
  expect(textOf(said)).toBe('Shown over the game for 30 seconds.');
  const panel = L.overlay.getByTestId('panel-claude/message');
  await expect(panel).toBeVisible();
  await expect(L.overlay.getByTestId('claude-panel-text')).toHaveText(
    'Ogham Farmlands: the Crowbell is to the north.',
  );
  expect(await hook<string | null>(L.app, 'interactivePanel')).toBeNull();
  await shootOverlay(L.app, 'test-results/shots/claude-panel.png');

  // a new token closes the connection
  await page.getByTestId('nav-tool:claude/claude').click();
  await page.getByTestId('claude-new-token').click();
  await expect(page.getByTestId('claude-connection')).toHaveText('Not connected');
  expect(errors).toEqual([]);
});

test('Claude saves a search preset, changes the loot filter profile only, and reads campaign progress', async () => {
  test.setTimeout(120_000);
  const page = L.appPage;
  await page.setViewportSize({ width: 1240, height: 900 });
  await allowClaudeChanges(page);
  const { client } = await connect(await desktopConfig(page));

  // a search preset slot the player pastes with its hotkey; no tool pastes it
  const saved = await callJson<{ message: string }>(client, 'regex_save', {
    slot: 3,
    label: 'Fast boots',
    search: '"\\d\\d% inc.*spee" "!y: n"',
  });
  expect(saved.message).toBe('Saved slot 3 of "General" (25 of 250 characters).');
  const tooLong = await client.callTool({
    name: 'regex_save',
    arguments: { slot: 4, label: 'x', search: 'a'.repeat(251) },
  });
  expect(tooLong.isError).toBe(true);
  expect(textOf(tooLong)).toMatch(/251 characters; the game takes 250/);
  await page.getByTestId('nav-tool:regex/builder').click();
  await expect(page.getByTestId('regex-slot-text-3')).toHaveValue('"\\d\\d% inc.*spee" "!y: n"');
  await expect(page.getByTestId('regex-page-slot-3')).toContainText('25 / 250');
  await page
    .getByTestId('regex-page-slot-3')
    .screenshot({ path: 'test-results/shots/claude-regex-slot.png' });

  // loot filter: the player picks the base filter, Claude changes the profile, the file stays as it was
  await page.getByTestId('nav-tool:loot-filter/editor').click();
  await page.getByRole('combobox').first().click();
  await page.getByRole('option', { name: /Sample\.filter/ }).click();
  const found = await callJson<{
    rules: Array<{ index: number; hash: string; style: Record<string, string[]> }>;
  }>(client, 'loot_filter_rules', { search: 'Divine Orb' });
  expect(found.rules).toHaveLength(1);
  expect(found.rules[0]!.style.SetFontSize).toEqual(['45']);
  await callJson(client, 'loot_filter_edit_rule', {
    index: found.rules[0]!.index,
    hash: found.rules[0]!.hash,
    style: { fontSize: 42, minimapIcon: { size: 'Large', color: 'Purple', shape: 'Moon' } },
  });
  await callJson(client, 'loot_filter_set_base', { baseType: 'Chaos Orb', visibility: 'Hide' });
  const filterDir = join(L.userData, 'Documents', 'My Games', 'Path of Exile 2');
  expect(readdirSync(filterDir)).toEqual(['Sample.filter']);
  await page.getByTestId('loot-filter-review-open').click();
  const review = page.getByTestId('loot-filter-review');
  await expect(
    review.getByTestId('loot-filter-diff-added').filter({ hasText: 'SetFontSize 42' }),
  ).toHaveCount(1);
  await expect(
    review.getByTestId('loot-filter-diff-added').filter({ hasText: 'MinimapIcon 0 Purple Moon' }),
  ).toHaveCount(1);
  await expect(
    review.getByTestId('loot-filter-diff-added').filter({ hasText: '"Chaos Orb"' }),
  ).not.toHaveCount(0);
  // the dialog fades in; shoot it once it is fully shown
  await expect(page.locator('.MuiDialog-container')).toHaveCSS('opacity', '1');
  await review.screenshot({ path: 'test-results/shots/claude-loot-filter-review.png' });
  await page.keyboard.press('Escape');
  expect(readdirSync(filterDir)).toEqual(['Sample.filter']);

  // campaign progress follows the game log
  await hook(L.app, 'feedLog', [
    '2026/11/29 12:10:00 1 a [DEBUG Client 1] Generating level 2 area "G1_2" with seed 1',
    '2026/11/29 12:10:01 1 a [INFO Client 1] [SCENE] Set Source [Clearfell]',
  ]);
  await expect
    .poll(
      async () => (await callJson<{ zone: { name: string } | null }>(client, 'campaign_progress')).zone?.name,
    )
    .toBe('Clearfell');
  const progress = await callJson<{
    acts: Array<{ title: string; visited: number }>;
    notDone: Array<{ zone: string; kind: string }>;
  }>(client, 'campaign_progress');
  expect(progress.acts[0]!.title).toBe('Act 1');
  expect(progress.notDone).toEqual(expect.arrayContaining([expect.objectContaining({ zone: 'Clearfell' })]));

  // nothing went to the game
  expect(await hook<string[]>(L.app, 'pasted')).toEqual([]);
  expect(errors).toEqual([]);
});

test('the player asks over the game with a dictation app; a listening Claude session answers over the game', async () => {
  test.setTimeout(120_000);
  const page = L.appPage;
  await page.setViewportSize({ width: 1240, height: 900 });
  await allowClaudeChanges(page);
  const { client } = await connect(await desktopConfig(page));

  // Claude Code offers the listen prompt as /mcp__divbelt__listen
  expect((await client.listPrompts()).prompts.map((p) => p.name)).toEqual(['listen']);
  const listen = await client.getPrompt({ name: 'listen' });
  expect(JSON.stringify(listen.messages)).toMatch(/claude_next_question.*claude_say/);

  const card = page.getByTestId('claude-ask-card');
  await expect(card.getByTestId('claude-ask-hotkey')).toHaveText('Alt+Q');
  await expect(card.getByTestId('claude-ask-command')).toHaveText('/mcp__divbelt__listen');
  // this test takes the listening session path, so the app starts no Claude Code of its own
  await page.getByTestId('claude-ask-run').click();
  await expect(page.getByTestId('claude-ask-run')).not.toBeChecked();
  await expect(card.getByTestId('claude-ask-listening')).toHaveText('No Claude');

  // the session waits for a question, and the page shows it listens
  const waiting = callJson<{ question: string; askedSecondsAgo: number }>(client, 'claude_next_question', {
    timeoutSeconds: 55,
  });
  await expect(card.getByTestId('claude-ask-listening')).toHaveText('Session listening');
  await card.screenshot({ path: 'test-results/shots/claude-ask-card.png' });
  await bindHotkey(page, 'claude/ask', 'Control+Alt+Shift+J', ASK_HOTKEY.label);

  // the hotkey opens the question box over the game, and the box takes the keyboard from the game
  await focusGame(L.app, game);
  await game.press(ASK_HOTKEY.key, ASK_HOTKEY.mods);
  const box = L.overlay.getByTestId('claude-ask');
  await expect(box).toBeVisible();
  await expect(L.overlay.getByTestId('claude-ask-status')).toHaveText('Listening');
  await expect(L.overlay.getByTestId('claude-ask-input')).toBeFocused();
  // the game window no longer has the keyboard
  await expect.poll(async () => (await game.send({}), game.focused)).toBe(false);
  await shootOverlay(L.app, 'test-results/shots/claude-ask-box.png');
  // the game sees the Alt of the hotkey, as in the real game; the test checks it gets nothing more
  const gameKeys = await game.keys();

  // a dictation app presses OS keys into the box, then Enter sends the question
  await game.type('chaos to exalt price\n');
  expect(await waiting).toMatchObject({ question: 'chaos to exalt price' });
  await expect(box).toBeHidden();
  // the keyboard goes back to the game, and the game got none of the typed keys
  await expect.poll(async () => (await hook<{ focused: boolean }>(L.app, 'gameState')).focused).toBe(true);
  expect(await game.keys()).toBe(gameKeys);

  // the question shows over the game while Claude answers
  await expect(L.overlay.getByTestId('claude-panel-asked')).toHaveText('You: chaos to exalt price');
  await expect(L.overlay.getByTestId('claude-panel-text')).toHaveText('Claude is answering.');
  await shootOverlay(L.app, 'test-results/shots/claude-ask-answering.png');

  // the answer replaces the status line, under the question
  const said = await client.callTool({
    name: 'claude_say',
    arguments: {
      text: '1 Chaos Orb is about 31.7 Exalted Orbs. 1 Divine Orb is 13.07 Chaos Orbs.',
      tone: 'good',
    },
  });
  expect(textOf(said)).toBe('Shown over the game for 20 seconds.');
  await expect(L.overlay.getByTestId('claude-panel-text')).toHaveText(
    '1 Chaos Orb is about 31.7 Exalted Orbs. 1 Divine Orb is 13.07 Chaos Orbs.',
  );
  await expect(L.overlay.getByTestId('claude-panel-asked')).toHaveText('You: chaos to exalt price');
  expect(await hook<string | null>(L.app, 'interactivePanel')).toBeNull();
  await shootOverlay(L.app, 'test-results/shots/claude-ask-answer.png');

  // nothing went to the game
  expect(await hook<string[]>(L.app, 'pasted')).toEqual([]);
  expect(errors).toEqual([]);
});

test('the Claude Desktop extension connects Claude the way Claude Desktop runs it', async () => {
  const page = L.appPage;
  await page.setViewportSize({ width: 1240, height: 900 });
  await allowClaudeChanges(page);
  await page.getByTestId('claude-add-desktop').click();
  await expect(page.getByTestId('claude-add-desktop-result')).toHaveText(
    'Claude Desktop shows the install window. Press Install there.',
  );
  await page
    .getByTestId('claude-setup')
    .screenshot({ path: 'test-results/shots/claude-desktop-extension.png' });

  // Claude Desktop unpacks the extension into a folder of its own and runs it with Node
  const dir = mkdtempSync(join(tmpdir(), 'divbelt-e2e-mcpb-'));
  const files = unzipSync(readFileSync(join(L.userData, 'claude-desktop', 'DivBelt.mcpb')));
  for (const [name, data] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), data);
  }
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as {
    server: { mcp_config: { command: string; args: string[] } };
  };
  expect(manifest.server.mcp_config.command).toBe('node');
  const args = manifest.server.mcp_config.args.map((a) => a.replace('${__dirname}', dir));
  const { client } = await connect({ mcpServers: { divbelt: { command: process.execPath, args, env: {} } } });
  expect(client.getServerVersion()?.name).toBe('divbelt');
  const names = (await client.listTools()).tools.map((t) => t.name);
  expect(names).toContain('claude_say');
  expect(names).toContain('app_status');
});

test('the bridge starts the app in the tray when it is not running', async () => {
  test.setTimeout(90_000);
  const userData = mkdtempSync(join(tmpdir(), 'divbelt-e2e-bridge-'));
  // keep the started app off the real game log, documents and Path of Building
  const clientLog = join(userData, 'Client.txt');
  writeFileSync(clientLog, '');
  const documents = join(userData, 'Documents');
  mkdirSync(documents, { recursive: true });
  await L.appPage.getByTestId('nav-tool:claude/claude').click();
  const config = JSON.parse(await L.appPage.getByTestId('claude-setup-desktop').innerText()) as DesktopConfig;
  const args = config.mcpServers.divbelt.args.map((a) => (a === L.userData ? userData : a));
  let bridgePid: number | null = null;
  try {
    const c = await connect(
      { mcpServers: { divbelt: { ...config.mcpServers.divbelt, args } } },
      {
        DIVBELT_GAME_TITLE: `DivBelt no game ${process.pid}`,
        DIVBELT_CLIENT_LOG: clientLog,
        DIVBELT_DOCUMENTS: documents,
        DIVBELT_GAME_FOLDER: join(userData, 'Game'),
        DIVBELT_POB_DIR: join(userData, 'Path of Building'),
        DIVBELT_FAKE_KEYS: join(userData, 'fake-keys'),
      },
    );
    bridgePid = c.bridgePid;
    expect(c.client.getServerVersion()?.name).toBe('divbelt');
    expect(existsSync(join(userData, 'mcp-token'))).toBe(true);
    // a fresh profile has Claude access off
    expect((await c.client.listTools()).tools).toEqual([]);
    await c.client.close();
  } finally {
    // the bridge started the app outside Playwright; stop that process tree only
    if (bridgePid) {
      const out = execFileSync('powershell.exe', [
        '-NoProfile',
        '-Command',
        `(Get-CimInstance Win32_Process -Filter "ParentProcessId=${bridgePid}").ProcessId`,
      ])
        .toString()
        .trim();
      for (const pid of out.split(/\s+/).filter(Boolean))
        execFileSync('taskkill.exe', ['/T', '/F', '/PID', pid], { stdio: 'ignore' });
    }
  }
});
