/** A question the player asked over the game. */
export interface Question {
  id: number;
  text: string;
  at: number;
}

/** How long after its last wait a Claude session still counts as listening. */
export const LISTEN_GRACE_MS = 90_000;
/** How long an unanswered question waits for a Claude session. */
export const QUESTION_TTL_MS = 5 * 60_000;

interface Waiter {
  resolve: (q: Question | null) => void;
  timer: ReturnType<typeof setTimeout>;
}

/** The player's questions, for a Claude session that waits on them. */
export class QuestionQueue {
  private queue: Question[] = [];
  private readonly waiters = new Set<Waiter>();
  private lastSeen = Number.NEGATIVE_INFINITY;
  private counter = 0;
  private graceTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly onChange: () => void,
    private readonly now: () => number = Date.now,
  ) {}

  /** Hands the question to a waiting session, or keeps it for the next wait. */
  ask(text: string): Question {
    const q: Question = { id: ++this.counter, text, at: this.now() };
    const w = this.waiters.values().next().value;
    if (w) this.settle(w, q);
    else this.queue.push(q);
    this.onChange();
    return q;
  }

  /** The oldest question that is not too old; waits up to `timeoutMs` for one, else null. */
  next(timeoutMs: number): Promise<Question | null> {
    this.seen();
    const cutoff = this.now() - QUESTION_TTL_MS;
    this.queue = this.queue.filter((q) => q.at >= cutoff);
    const ready = this.queue.shift();
    if (ready) {
      this.onChange();
      return Promise.resolve(ready);
    }
    return new Promise((resolve) => {
      const w: Waiter = { resolve, timer: setTimeout(() => this.settle(w, null), timeoutMs) };
      this.waiters.add(w);
      this.onChange();
    });
  }

  /** True while a session waits, or waited a short time ago and is still answering. */
  listening(): boolean {
    return this.waiters.size > 0 || this.now() - this.lastSeen < LISTEN_GRACE_MS;
  }

  /** Questions no session took yet. */
  pending(): number {
    return this.queue.length;
  }

  /** Ends every wait with null. */
  close(): void {
    for (const w of [...this.waiters]) this.settle(w, null);
    if (this.graceTimer) clearTimeout(this.graceTimer);
    this.graceTimer = null;
  }

  private settle(w: Waiter, q: Question | null): void {
    if (!this.waiters.delete(w)) return;
    clearTimeout(w.timer);
    this.seen();
    w.resolve(q);
    this.onChange();
  }

  // the listening state ends on its own when no session waits again
  private seen(): void {
    this.lastSeen = this.now();
    if (this.graceTimer) clearTimeout(this.graceTimer);
    this.graceTimer = setTimeout(() => {
      this.graceTimer = null;
      this.onChange();
    }, LISTEN_GRACE_MS);
  }
}
