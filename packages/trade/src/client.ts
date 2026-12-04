import { HttpClient, HttpError, type FetchLike } from '@divbelt/net';

export const TRADE_SITE = 'https://www.pathofexile.com';

export interface SearchResponse {
  id: string;
  total: number;
  result: string[];
}

export interface Listing {
  id: string;
  price: { amount: number; currency: string } | null;
  indexed: string | null;
  itemLevel: number | null;
  name: string;
  typeLine: string;
}

interface RawFetch {
  result: Array<{
    id: string;
    listing?: { price?: { amount: number; currency: string }; indexed?: string };
    item?: { name?: string; typeLine?: string; ilvl?: number };
  } | null>;
}

export class TradeError extends Error {
  constructor(
    message: string,
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(message);
  }
}

const limits = [{ rules: 'x-rate-limit-ip', state: 'x-rate-limit-ip-state' }];

/** The public trade2 API: search and fetch, each with its own server-driven rate limiter. */
export class TradeClient {
  private readonly searchHttp: HttpClient;
  private readonly fetchHttp: HttpClient;

  constructor(opts: { fetch?: FetchLike; sleep?: (ms: number) => Promise<void> } = {}) {
    this.searchHttp = new HttpClient({ ...opts, limitHeaders: limits, retries: 1 });
    this.fetchHttp = new HttpClient({ ...opts, limitHeaders: limits, retries: 1 });
  }

  async search(league: string, body: Record<string, unknown>): Promise<SearchResponse> {
    try {
      const r = await this.searchHttp.postJson<SearchResponse>(
        `${TRADE_SITE}/api/trade2/search/poe2/${encodeURIComponent(league)}`,
        body,
      );
      return r.data ?? { id: '', total: 0, result: [] };
    } catch (err) {
      throw toTradeError(err);
    }
  }

  /** Fetches listings, at most 10 per request as the API allows. */
  async fetch(ids: string[], queryId: string): Promise<Listing[]> {
    const out: Listing[] = [];
    for (let i = 0; i < ids.length; i += 10) {
      const chunk = ids.slice(i, i + 10);
      try {
        const r = await this.fetchHttp.getJson<RawFetch>(
          `${TRADE_SITE}/api/trade2/fetch/${chunk.join(',')}?query=${encodeURIComponent(queryId)}`,
        );
        for (const x of r.data?.result ?? []) {
          if (!x) continue;
          out.push({
            id: x.id,
            price: x.listing?.price
              ? { amount: x.listing.price.amount, currency: x.listing.price.currency }
              : null,
            indexed: x.listing?.indexed ?? null,
            itemLevel: x.item?.ilvl ?? null,
            name: x.item?.name ?? '',
            typeLine: x.item?.typeLine ?? '',
          });
        }
      } catch (err) {
        throw toTradeError(err);
      }
    }
    return out;
  }
}

export const searchUrl = (league: string, queryId: string): string =>
  `${TRADE_SITE}/trade2/search/poe2/${encodeURIComponent(league)}/${queryId}`;

function toTradeError(err: unknown): TradeError {
  if (err instanceof HttpError) {
    if (err.status === 429)
      return new TradeError('The trade site asks us to wait. Try again in a minute.', 60);
    if (err.status === 400)
      return new TradeError(`The trade site refused the search: ${err.message.slice(0, 160)}`);
    return new TradeError(`The trade site answered with an error (${err.status}).`);
  }
  return new TradeError('Could not reach the trade site. Check your connection.');
}
