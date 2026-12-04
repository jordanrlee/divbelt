import type { HttpClient } from '@divbelt/net';
import { fetchHistory, fetchLeagues, fetchSnapshot } from './ninja';
import { PriceIndex } from './prices';
import type { EconomySnapshot, League, PriceEntry, PricePoint } from './types';

export interface SnapshotCache {
  read(league: string): Promise<EconomySnapshot | null>;
  write(snapshot: EconomySnapshot): Promise<void>;
}

export const STALE_AFTER_MS = 30 * 60 * 1000;
const HISTORY_TTL_MS = 60 * 60 * 1000;

/** Fills fields that snapshots cached by older versions lack. */
export function normalizeSnapshot(s: EconomySnapshot): EconomySnapshot {
  return {
    ...s,
    entries: s.entries.map((e) => ({ ...e, group: e.group ?? e.category, detailsId: e.detailsId ?? null })),
  };
}

export interface EconomyStatus {
  league: string | null;
  fetchedAt: number | null;
  stale: boolean;
  loading: boolean;
  error: string | null;
  failed: string[];
}

/** Keeps one league's prices: cached on disk, refreshed when stale, never blocking on the network twice. */
export class EconomyService {
  private index: PriceIndex | null = null;
  /** Running fetches by league, so a request never gets another league's prices. */
  private readonly inflight = new Map<string, Promise<PriceIndex>>();
  /** The league asked for last; only its prices become the current ones. */
  private wanted: string | null = null;
  private error: string | null = null;
  private leagueList: League[] = [];
  private readonly history = new Map<string, { at: number; points: Promise<PricePoint[]> }>();
  private readonly listeners = new Set<(s: EconomySnapshot) => void>();

  constructor(
    private readonly http: HttpClient,
    private readonly cache: SnapshotCache,
    private readonly now: () => number = Date.now,
  ) {}

  async leagues(): Promise<League[]> {
    if (!this.leagueList.length) this.leagueList = await fetchLeagues(this.http);
    return this.leagueList;
  }

  /** Prices for the league: memory, then disk, then network; a stale copy is returned while it refreshes. */
  async prices(league: string, opts: { refresh?: boolean } = {}): Promise<PriceIndex> {
    this.wanted = league;
    if (this.index?.snapshot.league !== league) {
      this.index = null;
      const cached = await this.cache.read(league);
      if (cached) this.index = new PriceIndex(normalizeSnapshot(cached));
    }
    // a snapshot from an older version has no unique details, so it counts as stale
    const fresh =
      this.index &&
      this.index.snapshot.uniques &&
      this.now() - this.index.snapshot.fetchedAt < STALE_AFTER_MS;
    if (this.index && fresh && !opts.refresh) return this.index;
    const job = this.refresh(league);
    if (this.index && !opts.refresh) {
      job.catch(() => undefined);
      return this.index;
    }
    return job;
  }

  /** Calls `fn` after each refresh that brings new prices; returns the unsubscribe. */
  onUpdated(fn: (s: EconomySnapshot) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Daily prices of one entry in divine orbs, cached for an hour; a failed fetch is not cached. */
  priceHistory(league: string, entry: PriceEntry): Promise<PricePoint[]> {
    const key = `${league}|${entry.group}|${entry.detailsId ?? entry.id}`;
    const hit = this.history.get(key);
    if (hit && this.now() - hit.at < HISTORY_TTL_MS) return hit.points;
    const snap = this.index?.snapshot;
    const factor = snap?.league === league ? (snap.factors?.[entry.group] ?? 1) : 1;
    const points = fetchHistory(this.http, league, entry, factor, this.now);
    this.history.set(key, { at: this.now(), points });
    points.catch(() => this.history.delete(key));
    return points;
  }

  status(): EconomyStatus {
    const s = this.index?.snapshot;
    return {
      league: s?.league ?? null,
      fetchedAt: s?.fetchedAt ?? null,
      stale: !s || this.now() - s.fetchedAt >= STALE_AFTER_MS,
      loading: this.inflight.size > 0,
      error: this.error,
      failed: s?.failed ?? [],
    };
  }

  private refresh(league: string): Promise<PriceIndex> {
    const running = this.inflight.get(league);
    if (running) return running;
    const job = (async () => {
      try {
        const snap = await fetchSnapshot(this.http, league, this.now);
        await this.cache.write(snap);
        const index = new PriceIndex(snap);
        if (this.wanted === league) {
          this.error = null;
          this.index = index;
          for (const fn of this.listeners) fn(snap);
        }
        return index;
      } catch (err) {
        if (this.wanted === league) this.error = String(err instanceof Error ? err.message : err);
        if (this.index?.snapshot.league === league) return this.index;
        throw err;
      } finally {
        this.inflight.delete(league);
      }
    })();
    this.inflight.set(league, job);
    return job;
  }
}
