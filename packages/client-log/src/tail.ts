import { open, stat } from 'node:fs/promises';
import { StringDecoder } from 'node:string_decoder';

const CHUNK = 1 << 20;

export type TailStatus = 'idle' | 'ok' | 'not-found' | 'unreadable';

export interface TailOptions {
  pollMs?: number;
  /** Bytes read back from the end on start, to learn the last zone. */
  backfillBytes?: number;
  onLines(lines: string[], backfill: boolean): void;
  onStatus?(status: TailStatus, error?: string): void;
  /** Called when the file shrank or was replaced; the reader restarts at the top. */
  onReset?(): void;
}

/** Follows a growing text file by polling; survives truncation, replacement and a missing file. */
export class FileTail {
  private pos = 0;
  private partial = '';
  private decoder = new StringDecoder('utf8');
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private busy = false;
  private started = false;
  private identity: string | null = null;
  status: TailStatus = 'idle';
  lastError: string | null = null;

  constructor(
    readonly path: string,
    private readonly opts: TailOptions,
  ) {}

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    await this.tick();
  }

  stop(): void {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.setStatus('idle');
  }

  /** Reads whatever is new now; the poll loop calls this too. */
  async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.read();
    } finally {
      this.busy = false;
      if (this.running) this.timer = setTimeout(() => void this.tick(), this.opts.pollMs ?? 250);
    }
  }

  private setStatus(s: TailStatus, error?: string): void {
    this.lastError = error ?? null;
    if (s === this.status) return;
    this.status = s;
    this.opts.onStatus?.(s, error);
  }

  private async read(): Promise<void> {
    let size: number;
    let identity: string;
    try {
      const st = await stat(this.path);
      size = st.size;
      identity = `${st.ino}:${st.birthtimeMs}`;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      this.setStatus(code === 'ENOENT' || code === 'ENOTDIR' ? 'not-found' : 'unreadable', String(err));
      return;
    }
    let backfill = false;
    if (!this.started) {
      this.started = true;
      this.identity = identity;
      this.pos = Math.max(0, size - (this.opts.backfillBytes ?? 80_000));
      backfill = true;
    } else if (size < this.pos || (this.identity !== null && identity !== this.identity)) {
      this.identity = identity;
      const back = this.opts.backfillBytes ?? 80_000;
      backfill = size > back;
      this.pos = backfill ? size - back : 0;
      this.partial = '';
      this.decoder = new StringDecoder('utf8');
      this.opts.onReset?.();
    }
    if (size === this.pos) {
      this.setStatus('ok');
      return;
    }
    let dropFirst = backfill && this.pos > 0;
    try {
      const fh = await open(this.path, 'r');
      try {
        const buf = Buffer.alloc(Math.min(size - this.pos, CHUNK));
        while (this.pos < size) {
          const want = Math.min(size - this.pos, CHUNK);
          const { bytesRead } = await fh.read(buf, 0, want, this.pos);
          if (bytesRead === 0) break;
          this.pos += bytesRead;
          this.emit(this.decoder.write(buf.subarray(0, bytesRead)), backfill, dropFirst);
          dropFirst = false;
        }
      } finally {
        await fh.close();
      }
    } catch (err) {
      this.setStatus('unreadable', String(err));
      return;
    }
    this.setStatus('ok');
  }

  private emit(text: string, backfill: boolean, dropFirst: boolean): void {
    const parts = (this.partial + text).split('\n');
    this.partial = parts.pop() ?? '';
    // A backfill starts mid-file, so its first piece is a cut line.
    if (dropFirst) parts.shift();
    const lines = parts.map((l) => l.replace(/\r$/, '')).filter((l) => l.length > 0);
    if (lines.length) this.opts.onLines(lines, backfill);
  }
}
