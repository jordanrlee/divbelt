import { mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { LogEntry } from '@divbelt/plugin-api';

export type CrashKind = 'main' | 'promise' | 'renderer' | 'process';

export interface CrashInfo {
  version: string;
  electron: string;
  platform: string;
}

const KEEP = 20;
const LOG_LINES = 100;

const describe = (err: unknown): string =>
  err instanceof Error
    ? (err.stack ?? `${err.name}: ${err.message}`)
    : typeof err === 'string'
      ? err
      : JSON.stringify(err);

/** The text of one crash report: when, what, the app's versions and the last log lines. */
export function crashReport(
  kind: CrashKind,
  err: unknown,
  info: CrashInfo,
  recent: LogEntry[],
  at: number,
): string {
  const lines = recent
    .slice(-LOG_LINES)
    .map((e) => `${new Date(e.at).toISOString()} ${e.level.toUpperCase()} [${e.scope}] ${e.message}`);
  return [
    `DivBelt crash report`,
    `Time: ${new Date(at).toISOString()}`,
    `Kind: ${kind}`,
    `Version: ${info.version} (Electron ${info.electron}, ${info.platform})`,
    '',
    'Error:',
    describe(err),
    '',
    `Last ${lines.length} log lines:`,
    ...lines,
    '',
  ].join('\n');
}

/** Writes crash reports to a folder on this computer and keeps the newest twenty; nothing leaves the machine. */
export class CrashLog {
  constructor(
    readonly dir: string,
    private readonly info: CrashInfo,
    private readonly recent: () => LogEntry[],
    private readonly now: () => number = Date.now,
  ) {}

  /** Writes one report and returns its path, or null when the folder cannot be written. */
  record(kind: CrashKind, err: unknown): string | null {
    const at = this.now();
    const file = join(this.dir, `crash-${new Date(at).toISOString().replace(/[:.]/g, '-')}-${kind}.log`);
    try {
      mkdirSync(this.dir, { recursive: true });
      writeFileSync(file, crashReport(kind, err, this.info, this.recent(), at));
      this.prune();
      return file;
    } catch {
      return null;
    }
  }

  /** The reports on disk, newest first. */
  list(): Array<{ file: string; at: number }> {
    try {
      return readdirSync(this.dir)
        .filter((f) => /^crash-.*\.log$/.test(f))
        .map((f) => ({ file: join(this.dir, f), at: statSync(join(this.dir, f)).mtimeMs }))
        .sort((a, b) => b.at - a.at || b.file.localeCompare(a.file));
    } catch {
      return [];
    }
  }

  private prune(): void {
    for (const old of this.list().slice(KEEP)) {
      try {
        unlinkSync(old.file);
      } catch {
        // a report that cannot be removed stays
      }
    }
  }
}

/** Records crashes of the main process, its promises, renderers and helper processes. */
export function installCrashHandlers(deps: {
  crashes: CrashLog;
  log: { error(msg: string, extra?: unknown): void };
  onFatal: (report: string | null) => void;
  on: (event: 'uncaughtException' | 'unhandledRejection', fn: (err: unknown) => void) => void;
  onGone: (fn: (kind: 'renderer' | 'process', what: string, reason: string) => void) => void;
}): void {
  deps.on('uncaughtException', (err) => {
    deps.log.error('the app hit an error it cannot recover from', err);
    deps.onFatal(deps.crashes.record('main', err));
  });
  deps.on('unhandledRejection', (err) => {
    deps.log.error('a task failed without a handler', err);
    deps.crashes.record('promise', err);
  });
  deps.onGone((kind, what, reason) => {
    if (reason === 'clean-exit') return;
    deps.log.error(`${what} stopped: ${reason}`);
    deps.crashes.record(kind, `${what} stopped: ${reason}`);
  });
}
