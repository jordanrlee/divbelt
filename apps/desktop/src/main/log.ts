import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Logger } from '@divbelt/plugin-api';
import type { LogEntry } from '@divbelt/plugin-api';

const MAX_ENTRIES = 1000;
const MAX_FILE_BYTES = 2 * 1024 * 1024;

/** Keeps recent log entries in memory for the log viewer and appends them to a rotating file. */
export class LogHub {
  private readonly entries: LogEntry[] = [];
  private readonly listeners = new Set<(e: LogEntry) => void>();
  private file: string | null = null;

  constructor(private readonly now: () => number = Date.now) {}

  /** Starts writing to <dir>/divbelt.log, keeping one previous file. */
  toFile(dir: string): void {
    mkdirSync(dir, { recursive: true });
    this.file = join(dir, 'divbelt.log');
  }

  scope(scope: string): Logger {
    const put = (level: LogEntry['level']) => (message: string, extra?: unknown) =>
      this.push({
        at: this.now(),
        level,
        scope,
        message: extra === undefined ? message : `${message} ${describe(extra)}`,
      });
    return { debug: put('debug'), info: put('info'), warn: put('warn'), error: put('error') };
  }

  recent(): LogEntry[] {
    return [...this.entries];
  }

  onEntry(fn: (e: LogEntry) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private push(e: LogEntry): void {
    this.entries.push(e);
    if (this.entries.length > MAX_ENTRIES) this.entries.splice(0, this.entries.length - MAX_ENTRIES);
    for (const fn of this.listeners) fn(e);
    if (e.level === 'error') console.error(`[${e.scope}] ${e.message}`);
    if (!this.file) return;
    try {
      const size = statSync(this.file, { throwIfNoEntry: false })?.size ?? 0;
      if (size > MAX_FILE_BYTES) renameSync(this.file, `${this.file}.1`);
      appendFileSync(
        this.file,
        `${new Date(e.at).toISOString()} ${e.level.toUpperCase()} [${e.scope}] ${e.message}\n`,
      );
    } catch {
      // logging must never break the app
    }
  }
}

function describe(x: unknown): string {
  if (x instanceof Error) return x.stack ?? x.message;
  if (typeof x === 'string') return x;
  try {
    return JSON.stringify(x);
  } catch {
    return String(x);
  }
}
