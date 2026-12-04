import { readFileSync, writeFileSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { GameData } from '@divbelt/data';
import type { RepoeStore } from '@divbelt/data/store';
import type { EconomyService } from '@divbelt/economy';
import { defaultLeague, type CurrencyUnit, type EconomySnapshot, type SnapshotCache } from '@divbelt/economy';
import { HttpClient, recordingFetch, replayFetch, type FetchLike, type Recording } from '@divbelt/net';
import type { EconomyApi, Logger } from '@divbelt/plugin-api';
import type { SettingsService } from './settings';
import { APP_ID } from './settings';

/** One HTTP client per remote service, so each follows its own rate limits. */
export function createHttpClients(fetch?: FetchLike) {
  return {
    repoe: new HttpClient({ fetch }),
    ninja: new HttpClient({ fetch }),
    trade: new HttpClient({
      fetch,
      limitHeaders: [
        { rules: 'x-rate-limit-ip', state: 'x-rate-limit-ip-state' },
        { rules: 'x-rate-limit-account', state: 'x-rate-limit-account-state' },
      ],
    }),
  };
}

/** Hosts whose answers a test recording holds: the trade site (league list) and poe.ninja. */
export const RECORDED_HOSTS = ['www.pathofexile.com', 'poe.ninja'] as const;

/**
 * The fetch for tests: DIVBELT_HTTP_REPLAY serves a recording file, DIVBELT_HTTP_RECORD writes one.
 * Undefined when neither is set.
 */
export function testFetch(log: Logger): FetchLike | undefined {
  const live: FetchLike = (input, init) => fetch(input, init);
  const replay = process.env.DIVBELT_HTTP_REPLAY;
  if (replay) {
    const recording = JSON.parse(readFileSync(replay, 'utf8')) as Recording;
    return replayFetch(recording, live, (url) => log.warn(`not in the recording: ${url}`));
  }
  const record = process.env.DIVBELT_HTTP_RECORD;
  if (!record) return undefined;
  const saved: Recording = {};
  return recordingFetch(live, RECORDED_HOSTS, (url, answer) => {
    saved[url] = answer;
    const sorted = Object.fromEntries(Object.entries(saved).sort(([a], [b]) => a.localeCompare(b)));
    writeFileSync(record, JSON.stringify(sorted, null, 1));
  });
}

export function fileSnapshotCache(dir: string): SnapshotCache {
  const file = (league: string) => join(dir, `economy-${league.replace(/[^a-z0-9-]+/gi, '_')}.json`);
  return {
    async read(league) {
      try {
        return JSON.parse(await readFile(file(league), 'utf8')) as EconomySnapshot;
      } catch {
        return null;
      }
    },
    async write(s) {
      await mkdir(dir, { recursive: true });
      await writeFile(`${file(s.league)}.tmp`, JSON.stringify(s));
      await rename(`${file(s.league)}.tmp`, file(s.league));
    },
  };
}

/** Loads RePoE data once per session; a refresh replaces it. */
export class DataService {
  private current: Promise<GameData> | null = null;
  loading = false;

  constructor(
    readonly store: RepoeStore,
    private readonly log: Logger,
  ) {}

  get(): Promise<GameData> {
    this.current ??= this.load(false);
    return this.current;
  }

  refresh(): Promise<GameData> {
    this.current = this.load(true);
    return this.current;
  }

  private async load(refresh: boolean): Promise<GameData> {
    this.loading = true;
    try {
      const data = await this.store.load({ refresh });
      this.log.info(`game data ${data.version ?? 'unknown'} from ${this.store.status.source}`);
      return data;
    } catch (err) {
      this.current = null;
      this.log.error('game data failed to load', err);
      throw err;
    } finally {
      this.loading = false;
    }
  }
}

export function createEconomyApi(
  economy: EconomyService,
  settings: SettingsService,
  log: Logger,
  waitMs = 5000,
): EconomyApi {
  let resolvedLeague: string | null = null;
  const chosen = () => (settings.get(APP_ID).league as string) || '';
  const league = () => chosen() || resolvedLeague || 'Standard';
  const ready = economy
    .leagues()
    .then((l) => {
      resolvedLeague = defaultLeague(l);
    })
    .catch((err) => log.warn('league list failed', err));
  // without a league in the settings, prices wait briefly for the current league instead of using Standard
  const settled = () =>
    chosen() || resolvedLeague
      ? Promise.resolve()
      : Promise.race([ready, new Promise<void>((r) => setTimeout(r, waitMs))]);
  return {
    league,
    baseCurrency: () => settings.get(APP_ID).baseCurrency as CurrencyUnit | 'auto',
    prices: async (opts) => {
      await settled();
      return economy.prices(league(), opts);
    },
    status: () => economy.status(),
    history: async (entry) => {
      await settled();
      return economy.priceHistory(league(), entry);
    },
  };
}
