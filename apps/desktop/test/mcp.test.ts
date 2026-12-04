import { mkdtempSync, readFileSync } from 'node:fs';
import { connect, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { strFromU8, unzipSync } from 'fflate';
import { ReadBuffer, serializeMessage } from '@modelcontextprotocol/sdk/shared/stdio.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import type { JSONRPCMessage } from '@modelcontextprotocol/sdk/types.js';
import {
  PromptListChangedNotificationSchema,
  ToolListChangedNotificationSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { ToolError, z, type MainServices, type ToolAccess } from '@divbelt/plugin-api';
import type { KvStore } from '@divbelt/storage';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addCoreTools } from '../src/main/mcp/core-tools';
import { EventFeed } from '../src/main/mcp/feed';
import { GUARDED, guardServices, guardTool, runInTool } from '../src/main/mcp/guard';
import { McpHost, RESULT_MAX } from '../src/main/mcp/host';
import { pipeName, READY_LINE, tokenPath } from '../src/main/mcp/pipe';
import { ToolRegistry } from '../src/main/mcp/registry';

function memoryStore(): KvStore {
  const m = new Map<string, string>();
  return {
    get: <T>(key: string, fallback: T): T => (m.has(key) ? (JSON.parse(m.get(key)!) as T) : fallback),
    set: (key, value) => void m.set(key, JSON.stringify(value)),
    delete: (key) => void m.delete(key),
    keys: () => [...m.keys()].sort(),
    entries: () => [...m.entries()].map(([k, v]) => [k, JSON.parse(v)] as [string, unknown]),
    clear: () => m.clear(),
  };
}

const log = () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() });

function setup(opts: { on?: boolean; access?: ToolAccess; open?: (file: string) => Promise<string> } = {}) {
  const registry = new ToolRegistry();
  const settings = { on: opts.on ?? true, access: opts.access ?? 'change', clipboard: false };
  const userData = mkdtempSync(join(tmpdir(), 'ek-mcp-'));
  const l = log();
  let t = 1_000;
  const host = new McpHost({
    registry,
    userData,
    settings: () => settings,
    store: memoryStore(),
    log: l,
    launch: {
      exe: 'C:\\DivBelt\\DivBelt.exe',
      args: ['C:\\DivBelt\\bridge.cjs', '--user-data', userData],
    },
    version: '1.2.3',
    now: () => (t += 5),
    desktop: { icon: () => new Uint8Array([1, 2, 3]), open: opts.open ?? (async () => '') },
  });
  return { registry, settings, host, userData, log: l };
}

const text = (r: { content: unknown[] }) => (r.content[0] as { text: string }).text;

describe('tool registry', () => {
  it('prefixes names with the plugin id, lists in name order and removes on cleanup', () => {
    const reg = new ToolRegistry();
    const changed = vi.fn();
    reg.onChange(changed);
    const off = reg.add(
      'price-check',
      { name: 'item', title: 'T', description: 'D', input: z.object({ text: z.string() }), access: 'read' },
      () => 1,
    );
    reg.add(
      'app',
      { name: 'status', title: 'T', description: 'D', input: z.object({}), access: 'read' },
      () => 1,
    );
    expect(reg.list().map((x) => x.name)).toEqual(['app_status', 'price_check_item']);
    expect(reg.get('price_check_item')!.schema).toMatchObject({
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
    });
    off();
    expect(reg.list().map((x) => x.name)).toEqual(['app_status']);
    expect(changed).toHaveBeenCalledTimes(3);
  });

  it('refuses a bad or a taken name', () => {
    const reg = new ToolRegistry();
    const def = { name: 'x_y', title: 'T', description: 'D', input: z.object({}), access: 'read' as const };
    reg.add('a', def, () => 1);
    expect(() => reg.add('a', def, () => 2)).toThrow(/already registered/);
    expect(() => reg.add('a', { ...def, name: 'Bad-Name' }, () => 1)).toThrow(/bad tool name/);
  });
});

describe('event feed', () => {
  it('keeps the newest events with a cursor and filters by kind', () => {
    const f = new EventFeed(3, () => 7);
    for (const k of ['zone', 'level', 'zone', 'build']) f.push(k, { k });
    expect(f.cursor()).toBe(4);
    expect(f.recent().map((e) => e.seq)).toEqual([2, 3, 4]);
    expect(f.recent(2, ['zone']).map((e) => e.seq)).toEqual([3]);
    expect(f.recent(0, [], 1).map((e) => e.seq)).toEqual([4]);
  });

  it('answers a wait with the first matching event after the cursor, or null at the time limit', async () => {
    const f = new EventFeed();
    f.push('zone', 1);
    await expect(f.wait([], 0, 10)).resolves.toMatchObject({ seq: 1 });
    const waiting = f.wait(['level'], f.cursor(), 1000);
    f.push('zone', 2);
    f.push('level', 3);
    await expect(waiting).resolves.toMatchObject({ seq: 3, kind: 'level', data: 3 });
    await expect(f.wait(['build'], f.cursor(), 20)).resolves.toBeNull();
    const open = f.wait([], f.cursor(), 10_000);
    f.close();
    await expect(open).resolves.toBeNull();
  });
});

describe('fair play guard', () => {
  it('lets the app call a guarded service but refuses it inside a tool call', async () => {
    const fn = vi.fn(() => 'ok');
    const guarded = guardTool('paste into the game', fn);
    expect(guarded()).toBe('ok');
    await expect(runInTool({ tool: 't', client: 'c', needs: [] }, async () => guarded())).rejects.toThrow(
      new ToolError('Claude cannot paste into the game.'),
    );
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('blocks every game input, the clipboard, the screen, dialogs and the account in a tool call', async () => {
    const spy = () => vi.fn(async () => null);
    const raw = {
      captureItem: spy(),
      pasteToGame: spy(),
      openExternal: spy(),
      pickFolder: spy(),
      captureGame: spy(),
      ocr: spy(),
      clipboard: { readText: spy(), writeText: spy() },
      ggg: { status: vi.fn(() => ({ signedIn: false })), signIn: spy(), signOut: spy(), get: spy() },
      currentZone: vi.fn(() => null),
    };
    const spies = { ...raw, clipboard: { ...raw.clipboard }, ggg: { ...raw.ggg } };
    const s = guardServices(raw as unknown as MainServices);
    const calls: Array<() => unknown> = [
      ...Object.keys(GUARDED).map((k) => () => (s as unknown as Record<string, () => unknown>)[k]!()),
      () => s.clipboard.readText(),
      () => s.clipboard.writeText('x'),
      () => s.ggg.signIn(),
      () => s.ggg.signOut(),
      () => s.ggg.get('/character/poe2'),
    ];
    expect(Object.keys(GUARDED).sort()).toEqual([
      'captureGame',
      'captureItem',
      'ocr',
      'openExternal',
      'pasteToGame',
      'pickFolder',
    ]);
    for (const c of calls)
      await expect(runInTool({ tool: 't', client: 'c', needs: [] }, async () => c())).rejects.toThrow(
        /^Claude cannot /,
      );
    for (const f of [
      spies.captureItem,
      spies.pasteToGame,
      spies.openExternal,
      spies.pickFolder,
      spies.captureGame,
      spies.ocr,
    ])
      expect(f).not.toHaveBeenCalled();
    expect(spies.clipboard.readText).not.toHaveBeenCalled();
    expect(spies.ggg.get).not.toHaveBeenCalled();
    // reading the zone and the sign-in state stays allowed, and the app itself still reaches everything
    await runInTool({ tool: 't', client: 'c', needs: [] }, async () => [s.currentZone(), s.ggg.status()]);
    await s.captureItem();
    await s.clipboard.writeText('y');
    expect(spies.captureItem).toHaveBeenCalledTimes(1);
    expect(spies.clipboard.writeText).toHaveBeenCalledWith('y');
  });
});

describe('the clipboard need', () => {
  it('lets only a tool that declared the clipboard write to it, while the player allows it, and never read it', async () => {
    const writeText = vi.fn(async () => undefined);
    const readText = vi.fn(async () => 'secret');
    let allowed = false;
    const s = guardServices(
      {
        ...Object.fromEntries(Object.keys(GUARDED).map((k) => [k, vi.fn()])),
        clipboard: { readText, writeText },
        ggg: { status: vi.fn() },
      } as unknown as MainServices,
      { clipboardWrite: () => allowed },
    );
    const asTool = (needs: string[], fn: () => unknown) =>
      runInTool({ tool: 't', client: 'c', needs }, async () => fn());
    await expect(asTool(['clipboard'], () => s.clipboard.writeText('a'))).rejects.toThrow(
      'Claude cannot write to the clipboard.',
    );
    allowed = true;
    await asTool(['clipboard'], () => s.clipboard.writeText('@Ana thanks'));
    expect(writeText).toHaveBeenCalledWith('@Ana thanks');
    await expect(asTool([], () => s.clipboard.writeText('b'))).rejects.toThrow(
      /cannot write to the clipboard/,
    );
    await expect(asTool(['clipboard'], () => s.clipboard.readText())).rejects.toThrow(
      /cannot read the clipboard/,
    );
    expect(readText).not.toHaveBeenCalled();
  });

  it('shows a tool that needs the clipboard only while the player allows it', () => {
    const w = setup();
    w.registry.add(
      'chat',
      {
        name: 'reply',
        title: 'R',
        description: 'D',
        input: z.object({}),
        access: 'change',
        needs: ['clipboard'],
      },
      () => 1,
    );
    expect(w.host.visible()).toEqual([]);
    expect(w.host.state().tools[0]!.needs).toEqual(['clipboard']);
    w.settings.clipboard = true;
    expect(w.host.visible().map((t) => t.name)).toEqual(['chat_reply']);
    expect(w.host.state().clipboard).toBe(true);
  });
});

describe('mcp host calls', () => {
  const add = (reg: ToolRegistry, access: ToolAccess, fn: (i: { n: number }) => unknown, name = 'thing') =>
    reg.add(
      'demo',
      { name, title: 'Demo', description: 'D', input: z.object({ n: z.number().int().max(9) }), access },
      fn,
    );

  it('shows tools only while Claude is on, and only read tools at read only access', async () => {
    const w = setup({ on: false });
    add(w.registry, 'read', () => 'r', 'look');
    add(w.registry, 'change', () => 'c', 'edit');
    expect(w.host.visible()).toEqual([]);
    expect(text(await w.host.call('demo_look', { n: 1 }))).toMatch(/is not available/);
    w.settings.on = true;
    expect(w.host.visible().map((t) => t.name)).toEqual(['demo_edit', 'demo_look']);
    w.settings.access = 'read';
    expect(w.host.visible().map((t) => t.name)).toEqual(['demo_look']);
    const r = await w.host.call('demo_edit', { n: 1 });
    expect(r.isError).toBe(true);
    w.settings.access = 'change';
    w.host.setToolEnabled('demo_edit', false);
    expect(w.host.visible().map((t) => t.name)).toEqual(['demo_look']);
    expect(w.host.state().tools.find((t) => t.name === 'demo_edit')!.enabled).toBe(false);
    w.host.setToolEnabled('demo_edit', true);
    expect(w.host.visible()).toHaveLength(2);
  });

  it('offers the listen prompt only while Claude can both take a question and show the answer', () => {
    const w = setup();
    const claude = (name: string, access: ToolAccess) =>
      w.registry.add(
        'claude',
        { name, title: name, description: 'D', input: z.object({}), access },
        () => null,
      );
    expect(w.host.prompts()).toEqual([]);
    claude('next_question', 'read');
    claude('say', 'change');
    expect(w.host.prompts().map((p) => p.name)).toEqual(['listen']);
    w.settings.access = 'read';
    expect(w.host.prompts()).toEqual([]);
    w.settings.access = 'change';
    w.host.setToolEnabled('claude_next_question', false);
    expect(w.host.prompts()).toEqual([]);
  });

  it('answers data as JSON, a ToolError as its sentence, and hides other errors behind the log', async () => {
    const w = setup();
    add(w.registry, 'read', ({ n }) => ({ twice: n * 2 }), 'ok');
    add(
      w.registry,
      'read',
      () => {
        throw new ToolError('This build is no longer saved.');
      },
      'known',
    );
    add(
      w.registry,
      'read',
      () => {
        throw new Error('secret stack');
      },
      'broken',
    );
    expect(JSON.parse(text(await w.host.call('demo_ok', { n: 4 })))).toEqual({ twice: 8 });
    expect(await w.host.call('demo_known', { n: 1 })).toEqual({
      content: [{ type: 'text', text: 'This build is no longer saved.' }],
      isError: true,
    });
    const broken = await w.host.call('demo_broken', { n: 1 });
    expect(text(broken)).toBe('The tool failed. See Logs in DivBelt for details.');
    expect(w.log.error).toHaveBeenCalledWith('mcp tool demo_broken failed', expect.any(Error));
    const bad = await w.host.call('demo_ok', { n: 'x' });
    expect(bad.isError).toBe(true);
    expect(text(bad)).toMatch(/^The arguments are not valid: n: /);
  });

  it('cuts a long answer and says how to get less', async () => {
    const w = setup();
    add(w.registry, 'read', () => 'x'.repeat(RESULT_MAX + 50), 'big');
    const t = text(await w.host.call('demo_big', { n: 1 }));
    expect(t.length).toBeLessThan(RESULT_MAX + 200);
    expect(t).toMatch(/The answer was cut at 25000 characters/);
  });

  it('keeps an activity line per call, newest first, with short arguments and results', async () => {
    const w = setup();
    add(w.registry, 'read', ({ n }) => `got ${n}`, 'ok');
    await w.host.call('demo_ok', { n: 1 }, 'Claude Code');
    await w.host.call('demo_ok', { n: 2 }, 'Claude Code');
    await w.host.call('demo_missing', {}, 'Claude Code');
    const a = w.host.state().activity;
    expect(a.map((x) => [x.tool, x.args, x.ok, x.result])).toEqual([
      ['demo_missing', '{}', false, expect.stringMatching(/not available/)],
      ['demo_ok', '{"n":2}', true, 'got 2'],
      ['demo_ok', '{"n":1}', true, 'got 1'],
    ]);
    expect(a[0]!.client).toBe('Claude Code');
  });

  it('gives exact setup lines for Claude Code and Claude Desktop', () => {
    const w = setup();
    const s = w.host.state().setup;
    expect(s.claudeCode).toBe(
      `claude mcp add --scope user divbelt --env ELECTRON_RUN_AS_NODE=1 -- "C:\\DivBelt\\DivBelt.exe" "C:\\DivBelt\\bridge.cjs" "--user-data" "${w.userData}"`,
    );
    expect(JSON.parse(s.desktopConfig)).toEqual({
      mcpServers: {
        divbelt: {
          command: 'C:\\DivBelt\\DivBelt.exe',
          args: ['C:\\DivBelt\\bridge.cjs', '--user-data', w.userData],
          env: { ELECTRON_RUN_AS_NODE: '1' },
        },
      },
    });
  });
});

describe('core tools', () => {
  it('shows a known page, refuses an unknown one, and opens panels by id', async () => {
    const w = setup();
    const feed = new EventFeed();
    const shown: string[] = [];
    const opened: string[] = [];
    addCoreTools(w.registry, {
      status: () =>
        ({
          game: { found: true, focused: false, fullscreen: false, bounds: null },
          clientLog: { status: 'ok', path: null, zone: 'Clearfell', areaLevel: 2 },
          economy: { league: 'Dawn', fetchedAt: 1, stale: false, loading: false, error: null },
          data: { version: 'v1', fetchedAt: 1, source: 'cache', error: null, loading: false },
        }) as never,
      plugins: () =>
        [
          {
            manifest: { id: 'notes', name: 'Notes', pages: [{ id: 'notes' }], panels: [{ id: 'panel' }] },
            enabled: true,
            error: null,
          },
        ] as never,
      showAppPage: (p) => void shown.push(p),
      panels: () => [{ id: 'notes/panel', title: 'Notes', pluginId: 'notes', open: false }],
      openPanel: (id) => void opened.push(id),
      closePanel: vi.fn(),
      feed,
    });
    const status = JSON.parse(text(await w.host.call('app_status', {})));
    expect(status).toMatchObject({ zone: 'Clearfell', areaLevel: 2, league: 'Dawn' });
    expect(status.tools).toEqual([
      { id: 'notes', name: 'Notes', pages: ['tool:notes/notes'], panels: ['notes/panel'] },
    ]);
    expect(text(await w.host.call('app_show_page', { page: 'tool:notes/notes' }))).toBe(
      'Showing tool:notes/notes.',
    );
    expect(text(await w.host.call('app_show_page', { page: 'tool:pob/pob' }))).toMatch(/There is no page/);
    expect(shown).toEqual(['tool:notes/notes']);
    expect(text(await w.host.call('overlay_open_panel', { panel: 'notes/panel' }))).toBe('Opened Notes.');
    expect(opened).toEqual(['notes/panel']);
    feed.push('zone', { name: 'Clearfell' });
    const recent = JSON.parse(text(await w.host.call('events_recent', {})));
    expect(recent).toEqual({ cursor: 1, events: [expect.objectContaining({ seq: 1, kind: 'zone' })] });
    const wait = w.host.call('events_wait', { kinds: ['level'], timeoutSeconds: 5 });
    setTimeout(() => feed.push('level', { level: 3 }), 10);
    expect(JSON.parse(text(await wait))).toMatchObject({
      cursor: 2,
      event: { kind: 'level', data: { level: 3 } },
    });
  });
});

/** An MCP client transport over the app's pipe, after the token line, as the bridge relays it. */
class PipeTransport implements Transport {
  private readonly buf = new ReadBuffer();
  onclose?: () => void;
  onerror?: (e: Error) => void;
  onmessage?: (m: JSONRPCMessage) => void;
  constructor(private readonly socket: Socket) {}
  async start() {
    this.socket.on('data', (c: Buffer) => {
      this.buf.append(c);
      for (let m = this.buf.readMessage(); m; m = this.buf.readMessage()) this.onmessage?.(m);
    });
    this.socket.on('close', () => this.onclose?.());
  }
  async send(m: JSONRPCMessage) {
    this.socket.write(serializeMessage(m));
  }
  async close() {
    this.socket.end();
  }
}

/** Connects, sends the token and resolves with the socket after the ready line, or with the refusal. */
function handshake(userData: string, token: string): Promise<{ socket: Socket; line: string; rest: Buffer }> {
  return new Promise((resolve, reject) => {
    const socket = connect(pipeName(userData));
    let buf = Buffer.alloc(0);
    const onData = (c: Buffer) => {
      buf = Buffer.concat([buf, c]);
      const nl = buf.indexOf(0x0a);
      if (nl < 0) return;
      socket.off('data', onData);
      resolve({ socket, line: buf.subarray(0, nl).toString(), rest: buf.subarray(nl + 1) });
    };
    socket.on('data', onData);
    socket.once('error', reject);
    socket.once('connect', () => socket.write(`${token}\n`));
  });
}

describe('mcp host over the pipe', () => {
  it('names one pipe per data folder, in any letter case', () => {
    const a = String.raw`C:\Users\A\DivBelt`;
    expect(pipeName(a)).toMatch(/^\\\\\.\\pipe\\divbelt-mcp-[0-9a-f]{16}$/);
    expect(pipeName(a)).toBe(pipeName(String.raw`c:\users\a\DIVBELT`));
    expect(pipeName(a)).not.toBe(pipeName(String.raw`C:\Users\B\DivBelt`));
  });

  const hosts: McpHost[] = [];
  afterEach(async () => {
    for (const h of hosts.splice(0)) await h.stop();
  });

  it('refuses a wrong token, then serves tools to a real MCP client and tells it when they change', async () => {
    const w = setup({ access: 'read' });
    hosts.push(w.host);
    w.registry.add(
      'demo',
      {
        name: 'echo',
        title: 'Echo',
        description: 'Echoes',
        input: z.object({ say: z.string() }),
        access: 'read',
      },
      ({ say }) => say,
    );
    await w.host.start();
    const token = readFileSync(tokenPath(w.userData), 'utf8');
    expect(token).toMatch(/^[0-9a-f]{64}$/);

    const refused = await handshake(w.userData, 'wrong');
    expect(refused.line).toBe('divbelt-mcp-refused');

    const ok = await handshake(w.userData, token);
    expect(ok.line).toBe(READY_LINE);
    const client = new Client({ name: 'vitest', version: '0.0.1' });
    await client.connect(new PipeTransport(ok.socket));
    expect(client.getInstructions()).toMatch(/No tool can press a key/);
    const { tools } = await client.listTools();
    expect(tools).toEqual([
      expect.objectContaining({
        name: 'demo_echo',
        title: 'Echo',
        annotations: expect.objectContaining({ readOnlyHint: true, destructiveHint: false }),
      }),
    ]);
    await vi.waitFor(() =>
      expect(w.host.state().clients).toEqual([expect.objectContaining({ name: 'vitest' })]),
    );
    const r = await client.callTool({ name: 'demo_echo', arguments: { say: 'hi' } });
    expect(r.content).toEqual([{ type: 'text', text: 'hi' }]);

    // the listen prompt shows once Claude can take questions and show answers
    expect((await client.listPrompts()).prompts).toEqual([]);
    await expect(client.getPrompt({ name: 'listen' })).rejects.toThrow(/no prompt "listen"/);
    const prompts = new Promise<void>((resolve) =>
      client.setNotificationHandler(PromptListChangedNotificationSchema, () => resolve()),
    );
    for (const [name, access] of [
      ['next_question', 'read'],
      ['say', 'change'],
    ] as const)
      w.registry.add(
        'claude',
        { name, title: name, description: 'D', input: z.object({}), access },
        () => null,
      );
    w.settings.access = 'change';
    w.host.settingsChanged();
    await prompts;
    expect((await client.listPrompts()).prompts).toEqual([
      expect.objectContaining({ name: 'listen', title: 'Listen for questions' }),
    ]);
    const listen = await client.getPrompt({ name: 'listen' });
    expect(listen.messages[0]!.content).toEqual({
      type: 'text',
      text: expect.stringMatching(/^Listen for my questions.*claude_next_question.*claude_say/),
    });

    const changed = new Promise<void>((resolve) =>
      client.setNotificationHandler(ToolListChangedNotificationSchema, () => resolve()),
    );
    w.settings.on = false;
    w.host.settingsChanged();
    await changed;
    expect((await client.listTools()).tools).toEqual([]);

    w.host.newToken();
    await vi.waitFor(() => expect(w.host.state().clients).toEqual([]));
    expect(readFileSync(tokenPath(w.userData), 'utf8')).not.toBe(token);
  });
});

describe('the Claude Desktop extension', () => {
  it('writes an extension that runs the installed bridge with the same arguments, then opens it', async () => {
    const open = vi.fn(async (_file: string) => '');
    const { host, userData } = setup({ open });
    const r = await host.addToClaudeDesktop();
    expect(r).toEqual({
      ok: true,
      path: join(userData, 'claude-desktop', 'DivBelt.mcpb'),
      text: 'Claude Desktop shows the install window. Press Install there.',
    });
    expect(open).toHaveBeenCalledWith(r.path);
    const files = unzipSync(readFileSync(r.path));
    expect(Object.keys(files).sort()).toEqual(['icon.png', 'manifest.json', 'server/index.cjs']);
    const manifest = JSON.parse(strFromU8(files['manifest.json']!));
    expect(manifest).toMatchObject({
      manifest_version: '0.3',
      name: 'divbelt',
      display_name: 'DivBelt',
      version: '1.2.3',
      icon: 'icon.png',
      server: {
        type: 'node',
        entry_point: 'server/index.cjs',
        mcp_config: { command: 'node', args: ['${__dirname}/server/index.cjs', '--user-data', userData] },
      },
      compatibility: { platforms: ['win32'] },
    });
    expect(strFromU8(files['server/index.cjs']!)).toContain(
      `require(${JSON.stringify('C:\\DivBelt\\bridge.cjs')});`,
    );
  });

  it('says so when Claude Desktop does not open the file', async () => {
    const { host, log: l } = setup({ open: async () => 'No application is associated with the file.' });
    const r = await host.addToClaudeDesktop();
    expect(r.ok).toBe(false);
    expect(r.text).toBe(
      'It did not open: No application is associated with the file. Is Claude Desktop installed?',
    );
    expect(l.warn).toHaveBeenCalled();
  });
});
