import type { HttpClient } from '@divbelt/net';
import type { NinjaDetails, NinjaOverview } from '../src/shared/ninja';
import alchemy from './fixtures/details-currency-orb-of-alchemy.json';
import perfectChaos from './fixtures/details-currency-perfect-chaos-orb.json';
import aldursLegacy from './fixtures/details-runes-aldurs-legacy.json';
import currency from './fixtures/overview-currency.json';
import runes from './fixtures/overview-runes.json';

/** Real poe.ninja answers recorded for the league "Runes of Aldur". */
export const OVERVIEW: Record<string, NinjaOverview> = {
  Currency: currency as NinjaOverview,
  Runes: runes as NinjaOverview,
};

export const DETAILS: Record<string, NinjaDetails> = {
  'perfect-chaos-orb': perfectChaos as NinjaDetails,
  'orb-of-alchemy': alchemy as NinjaDetails,
  'aldurs-legacy': aldursLegacy as NinjaDetails,
};

export const LEAGUE = 'Runes of Aldur';

/** A fake http client answering from the fixtures; records each address and fails on demand. */
export function fakeHttp(opts: { fail?: (url: string) => boolean } = {}) {
  const urls: string[] = [];
  const http = {
    getJson: async (url: string) => {
      urls.push(url);
      if (opts.fail?.(url)) throw new Error('offline');
      const u = new URL(url);
      const type = u.searchParams.get('type') ?? '';
      const data = url.includes('/overview?')
        ? (OVERVIEW[type] ?? { core: OVERVIEW.Currency!.core, lines: [], items: [] })
        : (DETAILS[u.searchParams.get('id') ?? ''] ?? null);
      if (!data) throw new Error('HTTP 404');
      return {
        status: 200,
        data: structuredClone(data),
        etag: null,
        notModified: false,
        headers: new Headers(),
      };
    },
  };
  return { http: http as unknown as HttpClient, urls };
}
