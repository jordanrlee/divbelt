export interface LimitRule {
  hits: number;
  periodSeconds: number;
  penaltySeconds: number;
}

/** Parses a GGG rate-limit header such as "8:10:60,15:60:300" (hits:period:penalty). */
export function parseLimitHeader(value: string | null | undefined): LimitRule[] {
  if (!value) return [];
  return value
    .split(',')
    .map((part) => part.trim().split(':').map(Number))
    .filter((p): p is [number, number, number] => p.length === 3 && p.every((n) => Number.isFinite(n)))
    .map(([hits, periodSeconds, penaltySeconds]) => ({ hits, periodSeconds, penaltySeconds }));
}

/** Parses the matching state header "1:10:0,..." (current hits:period:active penalty). */
export function parseStateHeader(
  value: string | null | undefined,
): Array<{ hits: number; periodSeconds: number; restricted: number }> {
  return parseLimitHeader(value).map((r) => ({
    hits: r.hits,
    periodSeconds: r.periodSeconds,
    restricted: r.penaltySeconds,
  }));
}

/** Spaces requests so no window rule is exceeded; rules come from the server's headers. */
export class RateLimiter {
  private stamps: number[] = [];
  private rules: LimitRule[];
  private blockedUntil = 0;

  constructor(
    initial: LimitRule[] = [],
    private readonly now: () => number = Date.now,
  ) {
    this.rules = initial;
  }

  /** Milliseconds to wait before the next request may go out. */
  delay(): number {
    const t = this.now();
    let wait = Math.max(0, this.blockedUntil - t);
    for (const r of this.rules) {
      const windowMs = r.periodSeconds * 1000;
      const recent = this.stamps.filter((s) => s > t - windowMs);
      // keep one hit of headroom so another client on the same IP does not push us over
      const cap = Math.max(1, r.hits - 1);
      if (recent.length >= cap) wait = Math.max(wait, recent[recent.length - cap]! + windowMs - t);
    }
    return wait;
  }

  record(): void {
    const t = this.now();
    this.stamps.push(t);
    const longest = Math.max(60, ...this.rules.map((r) => r.periodSeconds)) * 1000;
    this.stamps = this.stamps.filter((s) => s > t - longest);
  }

  /** Applies the rules and any active restriction the server reported. */
  update(limitHeader: string | null, stateHeader: string | null, retryAfterSeconds?: number | null): void {
    const rules = parseLimitHeader(limitHeader);
    if (rules.length) this.rules = rules;
    for (const s of parseStateHeader(stateHeader))
      if (s.restricted > 0) this.blockedUntil = Math.max(this.blockedUntil, this.now() + s.restricted * 1000);
    if (retryAfterSeconds && retryAfterSeconds > 0)
      this.blockedUntil = Math.max(this.blockedUntil, this.now() + retryAfterSeconds * 1000);
  }
}
