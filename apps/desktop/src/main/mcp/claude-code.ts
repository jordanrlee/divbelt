import { spawn as nodeSpawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CLAUDE_MODELS, type ClaudeCodeRun, type ClaudeCodeRunOptions } from '@divbelt/plugin-api';

/** Where Claude Code's own installer and npm put the command; PATH comes first. */
export function findClaudeCode(
  env: NodeJS.ProcessEnv = process.env,
  exists: (p: string) => boolean = existsSync,
): string | null {
  const dirs = (env.PATH ?? env.Path ?? '').split(';').filter(Boolean);
  if (env.USERPROFILE) dirs.push(join(env.USERPROFILE, '.local', 'bin'));
  if (env.APPDATA) dirs.push(join(env.APPDATA, 'npm'));
  for (const name of ['claude.exe', 'claude.cmd'])
    for (const dir of dirs) {
      const p = join(dir, name);
      if (exists(p)) return p;
    }
  return null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION_MISSING = /^No conversation found with session ID/;

/** The arguments of a run: only the given MCP config, only its tools, no built-in tools; saved only with a session. */
export function claudeCodeArgs(
  mcpConfig: string,
  server: string,
  options: ClaudeCodeRunOptions = {},
): string[] {
  const { model, session } = options;
  // only a known alias and a UUID reach the command line
  const m = model && (CLAUDE_MODELS as readonly string[]).includes(model) ? ['--model', model] : [];
  const s =
    session && UUID.test(session.id)
      ? [session.resume ? '--resume' : '--session-id', session.id]
      : ['--no-session-persistence'];
  return [
    '-p',
    '--output-format',
    'json',
    '--strict-mcp-config',
    '--mcp-config',
    mcpConfig,
    '--allowedTools',
    `mcp__${server}`,
    '--tools',
    '',
    ...s,
    ...m,
  ];
}

export interface RunOptions {
  exe: string;
  args: string[];
  prompt: string;
  cwd: string;
  timeoutMs: number;
  spawn?: typeof nodeSpawn;
  /** Ends the process and its children. */
  kill?: (child: ChildProcess) => void;
}

const killTree = (child: ChildProcess) => {
  if (child.pid === undefined) return;
  nodeSpawn('taskkill.exe', ['/T', '/F', '/PID', String(child.pid)], { stdio: 'ignore', windowsHide: true });
};

/** Runs Claude Code once; the prompt goes on stdin, so no shell ever reads it. */
export function runClaudeCode(o: RunOptions): Promise<ClaudeCodeRun> {
  const spawn = o.spawn ?? nodeSpawn;
  // a .cmd needs cmd.exe; the arguments are fixed, and the player's text stays on stdin
  const [cmd, args] = o.exe.toLowerCase().endsWith('.cmd')
    ? ['cmd.exe', ['/d', '/s', '/c', o.exe, ...o.args.map((a) => (a === '' ? '""' : a))]]
    : [o.exe, o.args];
  return new Promise((resolve) => {
    let out = '';
    let err = '';
    let done = false;
    const finish = (r: ClaudeCodeRun) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(r);
    };
    let child: ChildProcess;
    try {
      child = spawn(cmd, args, { cwd: o.cwd, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) {
      return resolve({ ok: false, text: `Claude Code did not start: ${(e as Error).message}` });
    }
    const timer = setTimeout(() => {
      (o.kill ?? killTree)(child);
      finish({ ok: false, text: `Claude Code took longer than ${Math.round(o.timeoutMs / 1000)} seconds.` });
    }, o.timeoutMs);
    child.stdout?.on('data', (d: Buffer) => (out += d.toString()));
    child.stderr?.on('data', (d: Buffer) => (err += d.toString()));
    child.on('error', (e) => finish({ ok: false, text: `Claude Code did not start: ${e.message}` }));
    child.on('close', (code) => {
      try {
        const r = JSON.parse(out) as { is_error?: boolean; result?: string };
        finish({ ok: code === 0 && !r.is_error, text: String(r.result ?? '').trim() });
      } catch {
        const why = (err || out).trim().split(/\r?\n/).pop() ?? '';
        finish({
          ok: false,
          text: why || `Claude Code ended with code ${code}.`,
          ...(SESSION_MISSING.test(why) ? { sessionMissing: true } : {}),
        });
      }
    });
    child.stdin?.on('error', () => undefined);
    child.stdin?.end(o.prompt);
  });
}
