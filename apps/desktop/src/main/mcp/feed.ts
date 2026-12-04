export interface FeedEvent {
  /** Increases by one per event; pass the last one seen as `since`. */
  seq: number;
  at: number;
  kind: string;
  data: unknown;
}

interface Waiter {
  kinds: Set<string> | null;
  resolve: (e: FeedEvent | null) => void;
  timer: ReturnType<typeof setTimeout>;
}

/** The last game and app events, for Claude to read or wait on. */
export class EventFeed {
  private readonly events: FeedEvent[] = [];
  private readonly waiters = new Set<Waiter>();
  private seq = 0;

  constructor(
    private readonly size = 500,
    private readonly now: () => number = Date.now,
  ) {}

  push(kind: string, data: unknown): void {
    const e: FeedEvent = { seq: ++this.seq, at: this.now(), kind, data };
    this.events.push(e);
    if (this.events.length > this.size) this.events.shift();
    for (const w of [...this.waiters])
      if (!w.kinds || w.kinds.has(kind)) {
        clearTimeout(w.timer);
        this.waiters.delete(w);
        w.resolve(e);
      }
  }

  /** The newest sequence number; 0 before any event. */
  cursor(): number {
    return this.seq;
  }

  /** Events after `since`, oldest first, at most `limit` of the newest. */
  recent(since = 0, kinds: string[] = [], limit = 50): FeedEvent[] {
    const set = kinds.length ? new Set(kinds) : null;
    const hits = this.events.filter((e) => e.seq > since && (!set || set.has(e.kind)));
    return hits.slice(-Math.max(1, limit));
  }

  /** The first matching event after `since`; waits up to `timeoutMs` for one, else null. */
  wait(kinds: string[], since: number, timeoutMs: number): Promise<FeedEvent | null> {
    const ready = this.recent(since, kinds, 1)[0];
    if (ready) {
      const first = this.recent(since, kinds, this.size)[0];
      return Promise.resolve(first ?? ready);
    }
    return new Promise((resolve) => {
      const w: Waiter = {
        kinds: kinds.length ? new Set(kinds) : null,
        resolve,
        timer: setTimeout(() => {
          this.waiters.delete(w);
          resolve(null);
        }, timeoutMs),
      };
      this.waiters.add(w);
    });
  }

  /** Ends every wait with null, such as when the app quits. */
  close(): void {
    for (const w of this.waiters) {
      clearTimeout(w.timer);
      w.resolve(null);
    }
    this.waiters.clear();
  }
}
