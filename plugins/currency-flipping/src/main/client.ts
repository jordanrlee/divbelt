import type { HttpClient } from '@divbelt/net';
import {
  coreRates,
  detailsUrl,
  overviewUrl,
  readOverview,
  readPairs,
  type MarketItem,
  type NinjaDetails,
  type NinjaOverview,
  type PairDetailRaw,
} from '../shared/ninja';
import type { Rates } from '../shared/types';

/** The least time between two requests to poe.ninja. */
export const REQUEST_GAP_MS = 1500;
/** A forced refresh within this time of the last fetch returns the cache. */
export const MIN_REFRESH_MS = 5 * 60_000;

interface Entry<T> {
  at: number;
  data: T;
}

export interface Market {
  league: string;
  fetchedAt: number;
  rates: Rates;
  items: MarketItem[];
  failed: string[];
}

export interface Markets {
  pairs: PairDetailRaw[];
  fetchedAt: number;
}

export interface ClientOptions {
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  gapMs?: number;
}

/** Reads poe.ninja's public exchange data with a cache per address and a gap between requests. */
export class FlipClient {
  private readonly cache = new Map<string, Entry<unknown>>();
  private readonly running = new Map<string, Promise<Entry<unknown>>>();
  private last = Number.NEGATIVE_INFINITY;
  private gate: Promise<void> = Promise.resolve();
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly gapMs: number;

  constructor(
    private readonly http: HttpClient,
    opts: ClientOptions = {},
  ) {
    this.now = opts.now ?? Date.now;
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.gapMs = opts.gapMs ?? REQUEST_GAP_MS;
  }

  /** Number of requests sent, for tests and logs. */
  sent = 0;

  /** The cached answer while younger than `maxAgeMs`, else a fresh one; a failed fetch falls back to the cache. */
  private async get<T>(url: string, maxAgeMs: number): Promise<Entry<T>> {
    const hit = this.cache.get(url) as Entry<T> | undefined;
    if (hit && this.now() - hit.at < maxAgeMs) return hit;
    const run = this.running.get(url);
    if (run) return run as Promise<Entry<T>>;
    const job = this.fetch<T>(url)
      .then((data) => {
        const e = { at: this.now(), data };
        this.cache.set(url, e);
        return e;
      })
      .catch((err: unknown) => {
        if (hit) return hit;
        throw err;
      })
      .finally(() => this.running.delete(url));
    this.running.set(url, job);
    return job;
  }

  /** Sends one request after the gap since the previous one. */
  private fetch<T>(url: string): Promise<T> {
    const turn = this.gate.then(async () => {
      const wait = this.last + this.gapMs - this.now();
      if (wait > 0) await this.sleep(wait);
      this.last = this.now();
      this.sent++;
      const r = await this.http.getJson<T>(url);
      if (!r.data) throw new Error(`No data from ${url}`);
      return r.data;
    });
    this.gate = turn.then(
      () => undefined,
      () => undefined,
    );
    return turn;
  }

  /** Age in milliseconds of the oldest overview of these categories; Infinity when one is missing. */
  age(league: string, categories: readonly string[]): number {
    let oldest = 0;
    for (const c of categories) {
      const hit = this.cache.get(overviewUrl(league, c));
      if (!hit) return Number.POSITIVE_INFINITY;
      oldest = Math.max(oldest, this.now() - hit.at);
    }
    return oldest;
  }

  /** Every item of the categories; a category that fails is listed in `failed`. */
  async market(league: string, categories: readonly string[], maxAgeMs: number): Promise<Market> {
    const items: MarketItem[] = [];
    const failed: string[] = [];
    let rates: Rates = { exalted: 0, chaos: 0 };
    let fetchedAt = Number.POSITIVE_INFINITY;
    // Currency always loads first: its core block holds the rates every other category converts through
    for (const c of ['Currency', ...categories.filter((x) => x !== 'Currency')]) {
      try {
        const e = await this.get<NinjaOverview>(overviewUrl(league, c), maxAgeMs);
        if (c === 'Currency' || !(rates.exalted > 0)) rates = coreRates(e.data.core);
        if (categories.includes(c)) items.push(...readOverview(e.data, c));
        fetchedAt = Math.min(fetchedAt, e.at);
      } catch {
        if (categories.includes(c)) failed.push(c);
      }
    }
    if (!Number.isFinite(fetchedAt)) throw new Error(`No exchange data for league "${league}".`);
    return { league, fetchedAt, rates, items, failed };
  }

  /** The markets of one item, or the cached ones when present and young enough. */
  async markets(league: string, category: string, detailsId: string, maxAgeMs: number): Promise<Markets> {
    return this.parsed(await this.get<NinjaDetails>(detailsUrl(league, category, detailsId), maxAgeMs));
  }

  /** The cached markets of one item without any request; null when not loaded. */
  cachedMarkets(league: string, category: string, detailsId: string): Markets | null {
    const e = this.cache.get(detailsUrl(league, category, detailsId)) as Entry<NinjaDetails> | undefined;
    return e ? this.parsed(e) : null;
  }

  private readonly read = new WeakMap<Entry<NinjaDetails>, Markets>();

  /** Reads a details answer once per fetch. */
  private parsed(e: Entry<NinjaDetails>): Markets {
    let m = this.read.get(e);
    if (!m) this.read.set(e, (m = { pairs: readPairs(e.data), fetchedAt: e.at }));
    return m;
  }
}
