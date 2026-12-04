import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { claudeCodeArgs, findClaudeCode, runClaudeCode } from '../src/main/mcp/claude-code';
import { McpHost } from '../src/main/mcp/host';
import { ToolRegistry } from '../src/main/mcp/registry';

const dir = mkdtempSync(join(tmpdir(), 'ek-claude-code-'));
/** Stands in for Claude Code: answers JSON as `claude -p --output-format json` does. */
const fake = join(dir, 'fake-claude.cjs');
writeFileSync(
  fake,
  `let input = '';
process.stdin.on('data', (d) => (input += d));
process.stdin.on('end', () => {
  const mode = process.argv[2];
  if (mode === 'hang') return setInterval(() => undefined, 1000);
  if (mode === 'crash') { process.stderr.write('Error: not logged in\\n'); process.exit(1); }
  if (mode === 'lost') { process.stderr.write('No conversation found with session ID: 1\\n'); process.exit(1); }
  require('node:fs').writeFileSync(process.argv[3], JSON.stringify({ input, args: process.argv.slice(4), cwd: process.cwd() }));
  process.stdout.write(JSON.stringify({ type: 'result', is_error: mode === 'error', result: mode === 'error' ? 'Credit balance too low' : 'Shown over the game.' }));
});
`,
);

describe('finding Claude Code', () => {
  it('looks on PATH first, then in the install folders of its installer and npm, .exe before .cmd', () => {
    const env = {
      PATH: 'C:\\bin;C:\\tools',
      USERPROFILE: 'C:\\Users\\p',
      APPDATA: 'C:\\Users\\p\\AppData\\Roaming',
    };
    const has =
      (...found: string[]) =>
      (p: string) =>
        found.includes(p);
    expect(findClaudeCode(env, has('C:\\tools\\claude.exe', 'C:\\Users\\p\\.local\\bin\\claude.exe'))).toBe(
      'C:\\tools\\claude.exe',
    );
    expect(findClaudeCode(env, has('C:\\Users\\p\\.local\\bin\\claude.exe'))).toBe(
      'C:\\Users\\p\\.local\\bin\\claude.exe',
    );
    expect(findClaudeCode(env, has('C:\\Users\\p\\AppData\\Roaming\\npm\\claude.cmd'))).toBe(
      'C:\\Users\\p\\AppData\\Roaming\\npm\\claude.cmd',
    );
    expect(findClaudeCode(env, has())).toBeNull();
  });

  it('runs with only the DivBelt server and its tools, no built-in tools, and nothing saved', () => {
    expect(claudeCodeArgs('C:\\data\\mcp.json', 'divbelt')).toEqual([
      '-p',
      '--output-format',
      'json',
      '--strict-mcp-config',
      '--mcp-config',
      'C:\\data\\mcp.json',
      '--allowedTools',
      'mcp__divbelt',
      '--tools',
      '',
      '--no-session-persistence',
    ]);
  });

  it('starts or continues a saved conversation by its UUID, and drops an id that is not one', () => {
    const id = '0b6f2c1e-4d5a-4f7b-9c3e-2a1d8e7f6b5c';
    const tail = (o: Parameters<typeof claudeCodeArgs>[2]) =>
      claudeCodeArgs('m.json', 'divbelt', o).slice(-2);
    expect(tail({ session: { id, resume: false } })).toEqual(['--session-id', id]);
    expect(tail({ session: { id, resume: true }, model: 'haiku' })).toEqual(['--model', 'haiku']);
    expect(claudeCodeArgs('m.json', 'divbelt', { session: { id, resume: true } })).toContain('--resume');
    expect(claudeCodeArgs('m.json', 'divbelt', { session: { id, resume: true } })).not.toContain(
      '--no-session-persistence',
    );
    expect(claudeCodeArgs('m.json', 'divbelt', { session: { id: '--help', resume: true } })).toEqual(
      claudeCodeArgs('m.json', 'divbelt'),
    );
  });
});

describe('a Claude Code run', () => {
  const run = (mode: string, prompt = 'q', timeoutMs = 10_000, kill?: (c: { kill(): void }) => void) => {
    const out = join(dir, `${mode}-${Math.random()}.json`);
    return {
      out,
      result: runClaudeCode({
        exe: process.execPath,
        args: [fake, mode, out, '--tools', ''],
        prompt,
        cwd: dir,
        timeoutMs,
        spawn,
        kill,
      }),
    };
  };

  it('sends the prompt on stdin, never as an argument, and answers the final text', async () => {
    const prompt = 'The player asked: "chaos & exalt | price" %PATH% $(x)';
    const r = run('ok', prompt);
    await expect(r.result).resolves.toEqual({ ok: true, text: 'Shown over the game.' });
    const seen = JSON.parse(readFileSync(r.out, 'utf8')) as { input: string; args: string[]; cwd: string };
    expect(seen.input).toBe(prompt);
    expect(seen.args).toEqual(['--tools', '']);
    expect(seen.cwd).toBe(dir);
  });

  it('answers a failed run with its reason', async () => {
    await expect(run('error').result).resolves.toEqual({ ok: false, text: 'Credit balance too low' });
    await expect(run('crash').result).resolves.toEqual({ ok: false, text: 'Error: not logged in' });
    await expect(run('lost').result).resolves.toEqual({
      ok: false,
      text: 'No conversation found with session ID: 1',
      sessionMissing: true,
    });
    await expect(
      runClaudeCode({
        exe: join(dir, 'missing.exe'),
        args: [],
        prompt: 'q',
        cwd: dir,
        timeoutMs: 5000,
        spawn,
      }),
    ).resolves.toMatchObject({ ok: false, text: expect.stringMatching(/^Claude Code did not start/) });
  });

  it('ends a run that takes too long', async () => {
    const kill = vi.fn((c: { kill(): void }) => c.kill());
    await expect(run('hang', 'q', 2000, kill).result).resolves.toEqual({
      ok: false,
      text: 'Claude Code took longer than 2 seconds.',
    });
    expect(kill).toHaveBeenCalledTimes(1);
  });
});

describe('the MCP host starts Claude Code', () => {
  const host = (find: () => string | null, runFn = vi.fn(async () => ({ ok: true, text: 'done' }))) => {
    const userData = mkdtempSync(join(tmpdir(), 'ek-host-cc-'));
    const h = new McpHost({
      registry: new ToolRegistry(),
      userData,
      settings: () => ({ on: true, access: 'change', clipboard: false }),
      store: { get: (_k: string, f: unknown) => f, set: () => undefined } as never,
      log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      launch: {
        exe: 'C:\\Program Files\\DivBelt\\DivBelt.exe',
        args: ['C:\\DivBelt\\bridge.cjs', '--user-data', userData],
      },
      version: '1',
      claudeCode: { find, run: runFn },
      desktop: { icon: () => null, open: async () => '' },
    });
    return { h, userData, runFn };
  };

  it('adds a known model alias and drops anything else', () => {
    expect(claudeCodeArgs('m.json', 'divbelt', { model: 'haiku' }).slice(-2)).toEqual(['--model', 'haiku']);
    expect(claudeCodeArgs('m.json', 'divbelt', { model: 'opus; rm' as 'opus' })).toEqual(
      claudeCodeArgs('m.json', 'divbelt'),
    );
    expect(claudeCodeArgs('m.json', 'divbelt')).not.toContain('--model');
  });

  it('writes an MCP config with only this app, in a folder of its own, and runs there', async () => {
    const { h, userData, runFn } = host(() => 'C:\\claude.exe');
    expect(h.claudeCode()).toBe('C:\\claude.exe');
    await expect(h.runClaudeCode('chaos price?', 60_000)).resolves.toEqual({ ok: true, text: 'done' });
    const cwd = join(userData, 'claude-code');
    const config = join(cwd, 'mcp.json');
    expect(JSON.parse(readFileSync(config, 'utf8'))).toEqual({
      mcpServers: {
        divbelt: {
          command: 'C:\\Program Files\\DivBelt\\DivBelt.exe',
          args: ['C:\\DivBelt\\bridge.cjs', '--user-data', userData],
          env: { ELECTRON_RUN_AS_NODE: '1' },
        },
      },
    });
    expect(runFn).toHaveBeenCalledWith({
      exe: 'C:\\claude.exe',
      args: claudeCodeArgs(config, 'divbelt'),
      prompt: 'chaos price?',
      cwd,
      timeoutMs: 60_000,
    });
  });

  it('runs with the model and the conversation the plugin asks for', async () => {
    const { h, runFn } = host(() => 'C:\\claude.exe');
    const id = '0b6f2c1e-4d5a-4f7b-9c3e-2a1d8e7f6b5c';
    await h.runClaudeCode('q', 1000, { model: 'sonnet', session: { id, resume: true } });
    expect(runFn).toHaveBeenCalledWith(
      expect.objectContaining({ args: expect.arrayContaining(['--model', 'sonnet', '--resume', id]) }),
    );
  });

  it('says when Claude Code is not installed', async () => {
    const { h, runFn } = host(() => null);
    await expect(h.runClaudeCode('q', 1000)).resolves.toEqual({
      ok: false,
      text: 'Claude Code is not installed on this computer.',
    });
    expect(runFn).not.toHaveBeenCalled();
  });
});
