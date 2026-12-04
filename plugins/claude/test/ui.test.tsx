// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { McpState } from '@divbelt/plugin-api/ui';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { describe, expect, it, vi } from 'vitest';
import plugin, { wire } from '../src/main/index';
import { toolSink } from '@divbelt/plugin-api/testing';
import { MessagePanel } from '../src/ui/MessagePanel';
import { CONVERSATION_IDLE_MS, CONVERSATION_MAX, IDLE_HINT, manifest } from '../src/shared/manifest';
import { ClaudePage } from '../src/ui/ClaudePage';
import { AskPanel } from '../src/ui/AskPanel';
import { LISTEN_GRACE_MS, QUESTION_TTL_MS } from '../src/main/ask';
import type { MainContext, McpApi } from '@divbelt/plugin-api';

const state = (over: Partial<McpState> = {}): McpState => ({
  on: true,
  access: 'read',
  clipboard: false,
  clients: [],
  tools: [
    {
      name: 'pob_live_stats',
      title: 'Live stats',
      description: 'PoB numbers',
      pluginId: 'pob',
      access: 'read',
      needs: [],
      enabled: true,
    },
    {
      name: 'notes_write',
      title: 'Write a note',
      description: 'Makes a note',
      pluginId: 'notes',
      access: 'change',
      needs: [],
      enabled: true,
    },
  ],
  activity: [],
  setup: {
    claudeCode: 'claude mcp add --scope user divbelt -- "x.exe"',
    desktopConfig: '{ "mcpServers": {} }',
  },
  error: null,
  ...over,
});

function bridge(s: McpState, settings = { enabled: false, access: 'read' }) {
  const values = { ...settings };
  return installFakeBridge(
    {
      'settings:get': () => values,
      'hotkeys:get': () => ({
        bindings: [
          { id: 'claude/ask', label: 'Ask Claude over the game', hotkey: 'Alt+Q', pluginId: 'claude' },
        ],
      }),
      'settings:set': (_id: never, key: never, value: never) => {
        (values as Record<string, unknown>)[key] = value;
        return values;
      },
    },
    {
      state: () => s,
      'set-tool': vi.fn((name: string, enabled: boolean) => {
        s.tools = s.tools.map((t) => (t.name === name ? { ...t, enabled } : t));
        return s;
      }),
      'new-token': vi.fn(() => s),
      copy: vi.fn(),
      'add-to-desktop': vi.fn(() => ({
        ok: false,
        path: 'x',
        text: 'It did not open: no app. Is Claude Desktop installed?',
      })),
      'ask-state': () => ({ status: 'listening', pending: 0, claudeCode: true }),
    },
  );
}

/** The hotkey and settings parts of a plugin context; `fire` presses a hotkey. */
function askParts(values: Record<string, unknown> = { enabled: true, access: 'change' }) {
  const keys = new Map<string, () => void>();
  const changed = new Set<(v: Record<string, unknown>) => void>();
  return {
    hotkeys: { on: (id: string, fn: () => void) => (keys.set(id, fn), () => keys.delete(id)) },
    settings: {
      get: () => values,
      onChange: (fn: (v: Record<string, unknown>) => void) => (changed.add(fn), () => changed.delete(fn)),
    },
    fire: (id: string) => keys.get(id)!(),
    set: (key: string, v: unknown) => {
      values[key] = v;
      for (const fn of changed) fn(values);
    },
  };
}

describe('Claude tool', () => {
  it('is off by default, with read only access', () => {
    const fields = manifest.settings!.sections[0]!.fields;
    expect(fields.map((f) => [f.key, f.default])).toEqual([
      ['enabled', false],
      ['access', 'read'],
      ['runClaudeCode', true],
      ['runWhileListening', false],
      ['runModel', 'default'],
      ['clipboard', false],
    ]);
  });

  it('serves the MCP state to the page and tells it when the state changes', async () => {
    const handlers = new Map<string, (...a: unknown[]) => unknown>();
    let notify: () => void = () => undefined;
    const mcp: McpApi = {
      state: vi.fn(() => state()),
      setToolEnabled: vi.fn(),
      newToken: vi.fn(),
      onChange: (fn) => ((notify = fn), () => undefined),
      claudeCode: () => null,
      runClaudeCode: vi.fn(),
      addToClaudeDesktop: vi.fn(async () => ({ ok: true, path: 'C:\\x\\DivBelt.mcpb', text: 'Opened.' })),
    };
    const emit = vi.fn();
    const writeText = vi.fn(async () => undefined);
    await plugin.activate({
      services: { mcp, clipboard: { writeText } },
      handle: (m: string, fn: (...a: unknown[]) => unknown) => void handlers.set(m, fn),
      tool: toolSink().tool,
      emit,
      ...askParts(),
    } as unknown as MainContext);
    expect(handlers.get('state')!()).toMatchObject({ on: true });
    handlers.get('set-tool')!('notes_write', false);
    expect(mcp.setToolEnabled).toHaveBeenCalledWith('notes_write', false);
    handlers.get('new-token')!();
    expect(mcp.newToken).toHaveBeenCalled();
    await handlers.get('copy')!('claude mcp add');
    expect(writeText).toHaveBeenCalledWith('claude mcp add');
    expect(await handlers.get('add-to-desktop')!()).toMatchObject({ ok: true, text: 'Opened.' });
    notify();
    notify();
    await waitFor(() => expect(emit).toHaveBeenCalledTimes(1));
    expect(emit).toHaveBeenCalledWith('state');
    plugin.deactivate!();
  });

  it('turns access on, lists the tools, turns one off and copies the setup line', async () => {
    const s = state();
    const fake = bridge(s);
    renderWithTheme(<ClaudePage pluginId="claude" pageId="claude" />);
    expect((await screen.findByTestId('claude-connection')).textContent).toContain('Not connected');
    const toggle = screen.getByTestId('claude-enabled');
    expect((toggle as HTMLInputElement).checked).toBe(false);
    fireEvent.click(toggle);
    await waitFor(() => expect(fake.calls).toContainEqual(['settings:set', ['claude', 'enabled', true]]));

    const tools = screen.getByTestId('claude-tools');
    expect(within(tools).getByText('Live stats')).toBeTruthy();
    expect(within(tools).getByText('Change')).toBeTruthy();
    fireEvent.click(screen.getByTestId('claude-tool-notes_write-toggle'));
    await waitFor(() => expect(fake.methods['set-tool']).toHaveBeenCalledWith('notes_write', false));

    fireEvent.change(screen.getByTestId('claude-tools-search'), { target: { value: 'note' } });
    expect(within(tools).queryByText('Live stats')).toBeNull();

    expect(screen.getByTestId('claude-setup-code').textContent).toContain(
      'claude mcp add --scope user divbelt',
    );
    fireEvent.click(screen.getByTestId('claude-setup-code-copy'));
    await waitFor(() => expect(fake.methods.copy).toHaveBeenCalledWith(s.setup.claudeCode));
    fireEvent.click(screen.getByTestId('claude-add-desktop'));
    expect((await screen.findByTestId('claude-add-desktop-result')).textContent).toBe(
      'It did not open: no app. Is Claude Desktop installed?',
    );
    expect(screen.getByText('No calls yet.')).toBeTruthy();

    const ask = screen.getByTestId('claude-ask-card');
    await waitFor(() => expect(within(ask).getByTestId('claude-ask-hotkey').textContent).toBe('Alt+Q'));
    expect(within(ask).getByTestId('claude-ask-listening').textContent).toBe('Session listening');
    expect(within(ask).getByTestId('claude-ask-command').textContent).toBe('/mcp__divbelt__listen');
  });

  it('shows the connected client, every call and a failed call in red', async () => {
    bridge(
      state({
        clients: [{ name: 'claude-code', version: '2.1', since: 1 }],
        activity: [
          {
            at: 2,
            tool: 'notes_write',
            args: '{"title":"x"}',
            ok: false,
            result: 'The tool "notes_write" is not available.',
            ms: 1,
            client: 'claude-code',
          },
          {
            at: 1,
            tool: 'pob_live_stats',
            args: '{}',
            ok: true,
            result: '{"level":95}',
            ms: 30,
            client: 'claude-code',
          },
        ],
      }),
      { enabled: true, access: 'read' },
    );
    renderWithTheme(<ClaudePage pluginId="claude" pageId="claude" />);
    expect((await screen.findByTestId('claude-connection')).textContent).toContain('claude-code');
    const rows = screen.getAllByTestId('claude-activity-row');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('Failed')).toBeTruthy();
    expect(within(rows[1]!).getByText('Done')).toBeTruthy();
    fireEvent.change(screen.getByTestId('claude-activity-search'), { target: { value: 'pob' } });
    expect(screen.getAllByTestId('claude-activity-row')).toHaveLength(1);
  });

  it('shows a message over the game, replaces it with a newer one, and closes the panel after its time', async () => {
    vi.useFakeTimers();
    try {
      const tools = toolSink();
      const emit = vi.fn();
      const overlay = { open: vi.fn(), close: vi.fn() };
      const handlers = new Map<string, (...a: unknown[]) => unknown>();
      const mcp = {
        state: vi.fn(),
        setToolEnabled: vi.fn(),
        newToken: vi.fn(),
        onChange: () => () => undefined,
        claudeCode: () => null,
        runClaudeCode: vi.fn(),
      };
      const stop = wire(
        {
          services: { mcp },
          handle: (m: string, fn: (...a: unknown[]) => unknown) => void handlers.set(m, fn),
          tool: tools.tool,
          emit,
          ...askParts(),
          overlay,
        } as unknown as MainContext,
        () => 1_000,
      );
      expect(tools.def('say').access).toBe('change');
      await expect(tools.call('say', { text: 'Ritual here, check the shrine', seconds: 10 })).resolves.toBe(
        'Shown over the game for 10 seconds.',
      );
      expect(handlers.get('message')!()).toEqual({
        id: 1,
        text: 'Ritual here, check the shrine',
        tone: 'info',
        at: 1_000,
        until: 11_000,
      });
      expect(overlay.open).toHaveBeenCalledWith('message', { id: 1 });
      vi.advanceTimersByTime(5_000);
      await tools.call('say', { text: 'Low life, flask', tone: 'crit', seconds: 10 });
      vi.advanceTimersByTime(6_000);
      // the first message's timer does not close the newer one
      expect(overlay.close).not.toHaveBeenCalled();
      vi.advanceTimersByTime(4_000);
      expect(overlay.close).toHaveBeenCalledWith('message');
      await expect(tools.call('say', { text: '' })).rejects.toThrow();
      await expect(tools.call('say', { text: 'x'.repeat(601) })).rejects.toThrow();
      stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('draws the message as plain text in its tone', async () => {
    installFakeBridge(
      {},
      { message: () => ({ id: 1, text: '<b>Boss</b> next\nUse the flask', tone: 'warn', at: 1, until: 2 }) },
    );
    renderWithTheme(
      <MessagePanel
        pluginId="claude"
        panelId="message"
        props={{ id: 1 }}
        openCount={1}
        close={() => undefined}
        focusGame={() => undefined}
      />,
    );
    await waitFor(() =>
      expect(screen.getByTestId('claude-panel-text').textContent).toBe('<b>Boss</b> next\nUse the flask'),
    );
    // the text is never read as markup
    expect(screen.getByTestId('claude-panel-text').querySelector('b')).toBeNull();
  });

  it('hands the question the player asks to a waiting Claude session and shows it with the answer', async () => {
    vi.useFakeTimers();
    try {
      let t = 1_000;
      const tools = toolSink();
      const emit = vi.fn();
      const overlay = { open: vi.fn(), close: vi.fn(), toggle: vi.fn() };
      const handlers = new Map<string, (...a: unknown[]) => unknown>();
      const parts = askParts({ enabled: true, access: 'read' });
      const stop = wire(
        {
          services: {
            mcp: {
              state: vi.fn(),
              setToolEnabled: vi.fn(),
              newToken: vi.fn(),
              onChange: () => () => undefined,
              claudeCode: () => null,
              runClaudeCode: vi.fn(),
            },
          },
          handle: (m: string, fn: (...a: unknown[]) => unknown) => void handlers.set(m, fn),
          tool: tools.tool,
          emit,
          overlay,
          ...parts,
        } as unknown as MainContext,
        () => t,
      );
      const state = () => handlers.get('ask-state')!();
      const ask = (text: string) => handlers.get('ask')!(text);
      const message = () => handlers.get('message')!() as Record<string, unknown>;
      expect(tools.def('next_question').access).toBe('read');

      // the hotkey opens the question box
      parts.fire('ask');
      expect(overlay.toggle).toHaveBeenCalledWith('ask');

      // read only access cannot show an answer, so the box says access is off
      expect(state()).toEqual({
        status: 'off',
        pending: 0,
        listening: false,
        claudeCode: false,
        conversation: null,
      });
      parts.set('access', 'change');
      expect(emit).toHaveBeenCalledWith('ask');
      expect(state()).toEqual({
        status: 'idle',
        pending: 0,
        listening: false,
        claudeCode: false,
        conversation: null,
      });

      // a question asked with no session waits for one and says how to start it
      expect(ask('   ')).toBe(false);
      expect(ask('  chaos to exalt price?  ')).toBe(true);
      expect(state()).toEqual({
        status: 'idle',
        pending: 1,
        listening: false,
        claudeCode: false,
        conversation: null,
      });
      expect(message()).toMatchObject({
        asked: 'chaos to exalt price?',
        pending: true,
        tone: 'warn',
        text: IDLE_HINT,
      });
      t += 3_000;
      await expect(tools.call('next_question', {})).resolves.toEqual({
        question: 'chaos to exalt price?',
        askedSecondsAgo: 3,
        next: 'Answer with claude_say, then call claude_next_question again.',
      });
      expect(message()).toMatchObject({ text: 'Claude is answering.', pending: true, tone: 'info' });
      expect(state()).toEqual({
        status: 'listening',
        pending: 0,
        listening: true,
        claudeCode: false,
        conversation: null,
      });

      // the next message answers the question and shows it above the answer
      await tools.call('say', { text: '1 Chaos Orb = 31.7 Exalted Orbs', tone: 'good' });
      expect(message()).toMatchObject({
        text: '1 Chaos Orb = 31.7 Exalted Orbs',
        asked: 'chaos to exalt price?',
      });
      expect(message().pending).toBeUndefined();
      await tools.call('say', { text: 'Ritual nearby' });
      expect(message().asked).toBeUndefined();

      // a waiting session gets the question at once
      const waiting = tools.call('next_question', { timeoutSeconds: 30 });
      expect(ask('best support for my main skill?')).toBe(true);
      expect(message()).toMatchObject({ text: 'Sent to Claude.', asked: 'best support for my main skill?' });
      await expect(waiting).resolves.toMatchObject({ question: 'best support for my main skill?' });

      // a wait with no question ends at its time limit and says to wait again
      const empty = tools.call('next_question', { timeoutSeconds: 5 });
      await vi.advanceTimersByTimeAsync(5_000);
      await expect(empty).resolves.toEqual({
        question: null,
        next: 'No question yet. Call claude_next_question again to keep listening.',
      });

      // with no wait for a while, the session no longer counts as listening
      emit.mockClear();
      t += LISTEN_GRACE_MS;
      await vi.advanceTimersByTimeAsync(LISTEN_GRACE_MS);
      expect(emit).toHaveBeenCalledWith('ask');
      expect(state()).toMatchObject({ status: 'idle' });

      // a question too old for an answer is dropped
      ask('old question');
      t += QUESTION_TTL_MS + 1;
      const late = tools.call('next_question', { timeoutSeconds: 1 });
      await vi.advanceTimersByTimeAsync(1_000);
      await expect(late).resolves.toMatchObject({ question: null });
      await expect(tools.call('next_question', { timeoutSeconds: 56 })).rejects.toThrow();
      stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('sends the typed question on Enter, then closes and gives the keyboard back to the game', async () => {
    const fake = installFakeBridge(
      {},
      { 'ask-state': () => ({ status: 'idle', pending: 0, claudeCode: false }), ask: vi.fn(() => true) },
    );
    const close = vi.fn();
    const focusGame = vi.fn();
    renderWithTheme(
      <AskPanel
        pluginId="claude"
        panelId="ask"
        props={null}
        openCount={1}
        close={close}
        focusGame={focusGame}
      />,
    );
    await waitFor(() => expect(screen.getByTestId('claude-ask-status').textContent).toBe('No Claude'));
    expect(screen.getByTestId('claude-ask-hint').textContent).toBe(IDLE_HINT);
    const input = screen.getByTestId('claude-ask-input');
    expect(document.activeElement).toBe(input);
    // Enter on an empty box sends nothing
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.change(input, { target: { value: 'chaos to exalt price?' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(focusGame).toHaveBeenCalled());
    expect(fake.methods.ask).toHaveBeenCalledTimes(1);
    expect(fake.methods.ask).toHaveBeenCalledWith('chaos to exalt price?');
    expect(close).toHaveBeenCalled();
  });

  it('shows the conversation a question continues, and Ctrl+N or New starts a new one', async () => {
    const fake = installFakeBridge(
      {},
      {
        'ask-state': () => ({
          status: 'ready',
          pending: 0,
          claudeCode: true,
          conversation: { asked: 'chaos to exalt price?', count: 1 },
        }),
        'new-conversation': vi.fn(),
      },
    );
    renderWithTheme(
      <AskPanel
        pluginId="claude"
        panelId="ask"
        props={null}
        openCount={1}
        close={vi.fn()}
        focusGame={vi.fn()}
      />,
    );
    await waitFor(() =>
      expect(screen.getByTestId('claude-ask-conversation').textContent).toContain(
        'Continues: chaos to exalt price?',
      ),
    );
    expect(screen.getByTestId('claude-ask-new').textContent).toBe('New conversation (Ctrl+N)');
    expect(screen.queryByTestId('claude-ask-hint')).toBeNull();
    const input = screen.getByTestId('claude-ask-input');
    fireEvent.keyDown(input, { key: 'n', ctrlKey: true });
    expect(fake.methods['new-conversation']).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('claude-ask-new'));
    expect(fake.methods['new-conversation']).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(input);
  });

  it('shows no conversation while a session listens', async () => {
    installFakeBridge(
      {},
      {
        'ask-state': () => ({
          status: 'listening',
          pending: 0,
          claudeCode: true,
          conversation: { asked: 'chaos to exalt price?', count: 1 },
        }),
      },
    );
    renderWithTheme(
      <AskPanel
        pluginId="claude"
        panelId="ask"
        props={null}
        openCount={1}
        close={vi.fn()}
        focusGame={vi.fn()}
      />,
    );
    await waitFor(() => expect(screen.getByTestId('claude-ask-status').textContent).toBe('Listening'));
    expect(screen.queryByTestId('claude-ask-conversation')).toBeNull();
  });

  it('shows the question above the answer', async () => {
    installFakeBridge(
      {},
      {
        message: () => ({
          id: 1,
          text: 'Claude is answering.',
          tone: 'info',
          at: 1,
          until: 2,
          asked: 'chaos price?',
          pending: true,
        }),
      },
    );
    renderWithTheme(
      <MessagePanel
        pluginId="claude"
        panelId="message"
        props={{ id: 1 }}
        openCount={1}
        close={() => undefined}
        focusGame={() => undefined}
      />,
    );
    await waitFor(() =>
      expect(screen.getByTestId('claude-panel-asked').textContent).toBe('You: chaos price?'),
    );
    expect(screen.getByTestId('claude-panel-text').textContent).toBe('Claude is answering.');
  });

  it('starts Claude Code for each question when no session listens, one run at a time, in one conversation', async () => {
    const runs: Array<{ prompt: string; done: (r: { ok: boolean; text: string }) => void }> = [];
    const runClaudeCode = vi.fn(
      (prompt: string, _timeoutMs: number, _options?: unknown) =>
        new Promise<{ ok: boolean; text: string }>((done) => runs.push({ prompt, done })),
    );
    const tools = toolSink();
    const handlers = new Map<string, (...a: unknown[]) => unknown>();
    const parts = askParts();
    const stop = wire({
      services: {
        mcp: {
          state: vi.fn(),
          setToolEnabled: vi.fn(),
          newToken: vi.fn(),
          onChange: () => () => undefined,
          claudeCode: () => 'C:/Users/x/.local/bin/claude.exe',
          runClaudeCode,
        },
      },
      handle: (m: string, fn: (...a: unknown[]) => unknown) => void handlers.set(m, fn),
      tool: tools.tool,
      emit: vi.fn(),
      overlay: { open: vi.fn(), close: vi.fn(), toggle: vi.fn() },
      ...parts,
    } as unknown as MainContext);
    const state = () => handlers.get('ask-state')!();
    const ask = (text: string) => handlers.get('ask')!(text);
    const message = () => handlers.get('message')!() as Record<string, unknown>;
    const settle = () => new Promise((r) => setTimeout(r, 0));
    expect(state()).toEqual({
      status: 'ready',
      pending: 0,
      listening: false,
      claudeCode: true,
      conversation: null,
    });

    // the question starts a run, and the panel shows it while Claude answers
    ask('chaos to exalt price?');
    await settle();
    expect(runs).toHaveLength(1);
    expect(runs[0]!.prompt).toContain('"chaos to exalt price?"');
    expect(runs[0]!.prompt).not.toContain('follow-up');
    expect(runClaudeCode.mock.calls[0]![1]).toBe(120_000);
    const first = runClaudeCode.mock.calls[0]![2] as { session: { id: string; resume: boolean } };
    expect(first).toEqual({ session: { id: expect.stringMatching(/^[0-9a-f-]{36}$/), resume: false } });
    expect(message()).toMatchObject({
      text: 'Claude is answering.',
      asked: 'chaos to exalt price?',
      pending: true,
    });

    // a second question waits for the first run to end
    ask('and in divines?');
    await settle();
    expect(runs).toHaveLength(1);

    // the run's claude_say answers the question
    await tools.call('say', { text: '1 Chaos Orb is about 31 Exalted Orbs.', tone: 'good' });
    expect(message()).toMatchObject({
      text: '1 Chaos Orb is about 31 Exalted Orbs.',
      asked: 'chaos to exalt price?',
    });
    runs[0]!.done({ ok: true, text: 'Shown.' });
    await settle();
    expect(message().text).toBe('1 Chaos Orb is about 31 Exalted Orbs.');

    // the next run continues the conversation, so the follow-up makes sense
    expect(state()).toMatchObject({ conversation: { asked: 'chaos to exalt price?', count: 1 } });
    expect(runs).toHaveLength(2);
    expect(runs[1]!.prompt).toContain('"and in divines?"');
    expect(runs[1]!.prompt).toContain('follow-up question');
    expect(runClaudeCode.mock.calls[1]![2]).toEqual({ session: { id: first.session.id, resume: true } });

    // a run that fails, or ends without an answer, says so under the question
    runs[1]!.done({ ok: false, text: 'Not logged in. Run claude and log in.' });
    await settle();
    expect(message()).toMatchObject({
      text: 'Claude Code could not answer. Not logged in. Run claude and log in.',
      tone: 'warn',
      asked: 'and in divines?',
    });
    ask('best support gem?');
    await settle();
    runs[2]!.done({ ok: true, text: 'Done.' });
    await settle();
    expect(message()).toMatchObject({ text: 'Claude Code ended without an answer.', tone: 'warn' });

    // a listening session answers instead, and no run starts
    const waiting = tools.call('next_question', { timeoutSeconds: 30 });
    expect(state()).toMatchObject({ status: 'listening' });
    ask('where is the next trial?');
    await expect(waiting).resolves.toMatchObject({ question: 'where is the next trial?' });
    expect(runs).toHaveLength(3);

    // with the switch on, a run answers even while a session listens, with the chosen model
    parts.set('runWhileListening', true);
    parts.set('runModel', 'haiku');
    const idle = tools.call('next_question', { timeoutSeconds: 1 });
    expect(state()).toMatchObject({ status: 'ready', listening: true });
    ask('is this ring good?');
    await settle();
    expect(runs).toHaveLength(4);
    expect(runs[3]!.prompt).toContain('"is this ring good?"');
    expect(runClaudeCode.mock.calls[3]![2]).toMatchObject({ model: 'haiku' });
    await expect(idle).resolves.toMatchObject({ question: null });

    // an unknown model falls back to Claude Code's default
    runs[3]!.done({ ok: true, text: 'Done.' });
    parts.set('runModel', 'gpt');
    ask('and this amulet?');
    await settle();
    expect(runClaudeCode.mock.calls[4]![2]).not.toHaveProperty('model');
    stop();
  });

  it('ends a run conversation when it sits idle, reaches its limit, fails, or the player starts a new one', async () => {
    let t = 1_000_000;
    const runClaudeCode = vi.fn(
      async (
        _prompt: string,
        _timeoutMs: number,
        _options?: { session: { id: string; resume: boolean } },
      ): Promise<{ ok: boolean; text: string; sessionMissing?: boolean }> => ({ ok: true, text: 'Done.' }),
    );
    const handlers = new Map<string, (...a: unknown[]) => unknown>();
    const emit = vi.fn();
    const stop = wire(
      {
        services: {
          mcp: {
            state: vi.fn(),
            setToolEnabled: vi.fn(),
            newToken: vi.fn(),
            onChange: () => () => undefined,
            claudeCode: () => 'claude.exe',
            runClaudeCode,
          },
        },
        handle: (m: string, fn: (...a: unknown[]) => unknown) => void handlers.set(m, fn),
        tool: toolSink().tool,
        emit,
        overlay: { open: vi.fn(), close: vi.fn(), toggle: vi.fn() },
        ...askParts(),
      } as unknown as MainContext,
      () => t,
    );
    const settle = () => new Promise((r) => setTimeout(r, 0));
    const ask = async (text: string) => {
      handlers.get('ask')!(text);
      await settle();
      return runClaudeCode.mock.calls.at(-1)![2]!.session;
    };
    const conversation = () => (handlers.get('ask-state')!() as { conversation: unknown }).conversation;

    const a = await ask('q1');
    expect(a.resume).toBe(false);
    expect(await ask('q2')).toEqual({ id: a.id, resume: true });
    expect(conversation()).toEqual({ asked: 'q2', count: 2 });

    // five minutes without a question end it
    t += CONVERSATION_IDLE_MS;
    expect(conversation()).toBeNull();
    const b = await ask('q3');
    expect(b.resume).toBe(false);
    expect(b.id).not.toBe(a.id);

    // the question limit ends it
    for (let i = 1; i < CONVERSATION_MAX; i++) expect((await ask(`b${i}`)).id).toBe(b.id);
    expect(conversation()).toBeNull();
    const c = await ask('q4');
    expect(c.id).not.toBe(b.id);

    // New conversation ends it, and tells the question box
    emit.mockClear();
    handlers.get('new-conversation')!();
    expect(emit).toHaveBeenCalledWith('ask');
    expect(conversation()).toBeNull();
    const d = await ask('q5');
    expect(d.resume).toBe(false);

    // a lost conversation starts a new one with the same question
    runClaudeCode.mockResolvedValueOnce({ ok: false, text: 'No conversation found', sessionMissing: true });
    handlers.get('ask')!('q6');
    await settle();
    const [lost, fresh] = runClaudeCode.mock.calls.slice(-2).map((call) => call[2]!.session);
    expect(lost).toEqual({ id: d.id, resume: true });
    expect(fresh!.resume).toBe(false);
    expect(runClaudeCode.mock.calls.at(-1)![0]).toContain('"q6"');
    expect(conversation()).toEqual({ asked: 'q6', count: 1 });

    // a failed run ends it
    runClaudeCode.mockResolvedValueOnce({ ok: false, text: 'Not logged in.' });
    await ask('q7');
    expect(conversation()).toBeNull();
    stop();
  });

  it('gives questions to a listening session when the run switch is off, even with the listening switch on', async () => {
    const handlers = new Map<string, (...a: unknown[]) => unknown>();
    const tools = toolSink();
    const runClaudeCode = vi.fn();
    const stop = wire({
      services: {
        mcp: {
          state: vi.fn(),
          setToolEnabled: vi.fn(),
          newToken: vi.fn(),
          onChange: () => () => undefined,
          claudeCode: () => 'claude.exe',
          runClaudeCode,
        },
      },
      handle: (m: string, fn: (...a: unknown[]) => unknown) => void handlers.set(m, fn),
      tool: tools.tool,
      emit: vi.fn(),
      overlay: { open: vi.fn(), close: vi.fn(), toggle: vi.fn() },
      ...askParts({ enabled: true, access: 'change', runClaudeCode: false, runWhileListening: true }),
    } as unknown as MainContext);
    const waiting = tools.call('next_question', { timeoutSeconds: 30 });
    expect(handlers.get('ask-state')!()).toMatchObject({ status: 'listening', listening: true });
    handlers.get('ask')!('where is the next trial?');
    await expect(waiting).resolves.toMatchObject({ question: 'where is the next trial?' });
    expect(runClaudeCode).not.toHaveBeenCalled();
    stop();
  });

  it('does not start Claude Code with the switch off', () => {
    const handlers = new Map<string, (...a: unknown[]) => unknown>();
    const stop = wire({
      services: {
        mcp: {
          state: vi.fn(),
          setToolEnabled: vi.fn(),
          newToken: vi.fn(),
          onChange: () => () => undefined,
          claudeCode: () => 'claude.exe',
          runClaudeCode: vi.fn(),
        },
      },
      handle: (m: string, fn: (...a: unknown[]) => unknown) => void handlers.set(m, fn),
      tool: toolSink().tool,
      emit: vi.fn(),
      overlay: { open: vi.fn(), close: vi.fn(), toggle: vi.fn() },
      ...askParts({ enabled: true, access: 'change', runClaudeCode: false }),
    } as unknown as MainContext);
    expect(handlers.get('ask-state')!()).toMatchObject({ status: 'idle', claudeCode: true });
    handlers.get('ask')!('hello');
    expect((handlers.get('message')!() as { text: string }).text).toBe(IDLE_HINT);
    stop();
  });
});
