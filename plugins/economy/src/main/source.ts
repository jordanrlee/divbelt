import type { CurrencyUnit, EconomySnapshot, EconomyStatus, PriceEntry } from '@divbelt/economy';
import type { EconomyApi } from '@divbelt/plugin-api';
import { seriesFromSparkline } from '../shared/history';
import type { HistoryPoint } from '../shared/types';

/** Everything the tool reads about prices; the one seam to the host economy service. */
export interface EconomySource {
  league(): string;
  baseCurrency(): CurrencyUnit | 'auto';
  /** Prices for the league: cached, refreshed by the host when old, forced with `refresh`. */
  snapshot(opts?: { refresh?: boolean }): Promise<EconomySnapshot>;
  status(): EconomyStatus;
  /** Daily prices for one entry from the price source, oldest first. */
  history(entry: PriceEntry, snapshot: EconomySnapshot): Promise<HistoryPoint[]>;
}

/** Adapts the host service; history comes from poe.ninja, else from the seven-day trend in the snapshot. */
export function fromServices(api: EconomyApi): EconomySource {
  return {
    league: () => api.league(),
    baseCurrency: () => api.baseCurrency(),
    snapshot: async (opts) => (await api.prices(opts)).snapshot,
    status: () => api.status(),
    history: async (entry, snap) => {
      const remote = await api.history(entry).catch(() => []);
      return remote.length ? remote : seriesFromSparkline(entry.value, entry.sparkline, snap.fetchedAt);
    },
  };
}
