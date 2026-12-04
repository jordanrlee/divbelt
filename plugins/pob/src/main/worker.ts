import type { ChildProcess } from 'node:child_process';
import { createInterface } from 'node:readline';

/** A failure with a sentence the page shows as it is, and program output for the log. */
export class CalcError extends Error {
  constructor(
    message: string,
    readonly detail = '',
  ) {
    super(message);
  }
}

interface Answer {
  id?: number;
  ready?: boolean;
  ok?: boolean;
  result?: unknown;
  error?: string;
  detail?: string;
  rss?: number;
}

interface Pending {
  resolve: (v: unknown) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const TAIL = 40;

/** One long-lived Path of Building process; requests run one at a time in the order sent. */
export class WorkerClient {
  private next = 1;
  private readonly pending = new Map<number, Pending>();
  private readonly tail: string[] = [];
  private exited = false;
  /** Memory of the process in MB after its last answer. */
  rss = 0;
  /** Settles once the process has exited and let go of its files. */
  readonly gone: Promise<void>;

  private constructor(
    private readonly proc: ChildProcess,
    private readonly onExit: (reason: string) => void,
  ) {
    this.gone = new Promise((resolve) => {
      if (proc.exitCode !== null || proc.signalCode !== null) resolve();
      proc.once('exit', () => resolve());
      proc.once('error', () => resolve());
    });
  }

  /** Starts the process and resolves once Path of Building has loaded. */
  static start(
    proc: ChildProcess,
    opts: { readyTimeoutMs: number; onExit: (reason: string) => void },
  ): Promise<WorkerClient> {
    const w = new WorkerClient(proc, opts.onExit);
    for (const s of [proc.stdout, proc.stderr])
      if (s) createInterface({ input: s }).on('line', (l) => w.keep(l));
    return new Promise((resolve, reject) => {
      let settled = false;
      const fail = (message: string) => {
        settled = true;
        clearTimeout(timer);
        w.kill();
        reject(new CalcError(message, w.output()));
      };
      const timer = setTimeout(
        () => fail('Path of Building did not start in time.'),
        Math.max(1000, opts.readyTimeoutMs),
      );
      proc.once('error', (e) => fail(`Path of Building could not start: ${e.message}`));
      proc.once('exit', (code) => {
        w.exited = true;
        if (!settled) fail(`Path of Building stopped while starting (exit code ${code ?? 'none'}).`);
        else w.closeAll(`Path of Building stopped (exit code ${code ?? 'none'}).`);
      });
      proc.on('message', (m: Answer) => {
        if (!settled && m && typeof m.ready === 'boolean') {
          settled = true;
          clearTimeout(timer);
          w.rss = m.rss ?? 0;
          if (m.ready) {
            w.started = true;
            resolve(w);
          } else {
            w.kill();
            reject(new CalcError(cleanError(m.error) || 'Path of Building could not start.', w.output()));
          }
          return;
        }
        w.answer(m);
      });
    });
  }

  get alive(): boolean {
    return !this.exited;
  }

  /** Sends one request; a request that runs past the time limit stops the process. */
  request<T>(op: string, args: unknown, timeoutMs: number): Promise<T> {
    if (this.exited) return Promise.reject(new CalcError('Path of Building is not running.'));
    const id = this.next++;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(
          new CalcError(
            `Path of Building did not finish within ${Math.round(timeoutMs / 1000)} seconds.`,
            this.output(),
          ),
        );
        this.kill();
      }, timeoutMs);
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
      this.proc.send({ id, op, args });
    });
  }

  /** The last lines Path of Building printed, for the log. */
  output(): string {
    return this.tail.join('\n');
  }

  kill(): void {
    if (this.exited) return;
    this.exited = true;
    this.proc.kill();
    this.closeAll('Path of Building stopped.');
  }

  private keep(line: string) {
    if (!line.trim() || /^Image '.*' not found/.test(line)) return;
    this.tail.push(line);
    if (this.tail.length > TAIL) this.tail.shift();
  }

  private answer(m: Answer) {
    if (!m || typeof m.id !== 'number') return;
    const p = this.pending.get(m.id);
    if (!p) return;
    this.pending.delete(m.id);
    clearTimeout(p.timer);
    this.rss = m.rss ?? this.rss;
    if (m.ok) p.resolve(m.result);
    else p.reject(new CalcError(cleanError(m.error) || 'Path of Building failed.', m.detail ?? ''));
  }

  private closed = false;
  private started = false;

  private closeAll(reason: string) {
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(new CalcError(reason, this.output()));
    }
    this.pending.clear();
    if (this.closed || !this.started) return;
    this.closed = true;
    this.onExit(reason);
  }
}

/** One line from a Lua error, without file names and color codes. */
export const cleanError = (e: unknown): string =>
  String(e ?? '')
    .replace(/\^x[0-9a-fA-F]{6}|\^\d/g, '')
    .split('\n')[0]!
    .trim();
