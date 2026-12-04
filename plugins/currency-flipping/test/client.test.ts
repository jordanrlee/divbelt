import { describe, expect, it } from 'vitest';
import { FlipClient } from '../src/main/client';
import { fakeHttp, LEAGUE } from './fixtures';

const HOUR = 3_600_000;

function setup(fail?: (url: string) => boolean) {
  let t = 1_000_000;
  const waits: number[] = [];
  const { http, urls } = fakeHttp({ fail });
  const client = new FlipClient(http, {
    now: () => t,
    sleep: async (ms) => {
      waits.push(ms);
      t += ms;
    },
    gapMs: 1500,
  });
  return { client, urls, waits, advance: (ms: number) => (t += ms) };
}

describe('fetch and cache', () => {
  it('loads the currency overview first for the rates, then each category', async () => {
    const { client, urls } = setup();
    const m = await client.market(LEAGUE, ['Runes', 'Currency'], HOUR);
    expect(urls.map((u) => new URL(u).searchParams.get('type'))).toEqual(['Currency', 'Runes']);
    expect(urls[0]).toBe(
      'https://poe.ninja/poe2/api/economy/exchange/current/overview?league=Runes%20of%20Aldur&type=Currency',
    );
    expect(m.rates).toEqual({ exalted: 468.5, chaos: 7.64 });
    expect(m.items.filter((i) => i.category === 'Currency')).toHaveLength(46);
    expect(m.failed).toEqual([]);
  });

  it('keeps a gap between requests', async () => {
    const { client, waits } = setup();
    await client.market(LEAGUE, ['Currency', 'Runes'], HOUR);
    await client.markets(LEAGUE, 'Currency', 'orb-of-alchemy', HOUR);
    expect(waits).toEqual([1500, 1500]);
  });

  it('serves the cache until it is older than the max age', async () => {
    const { client, urls, advance } = setup();
    await client.market(LEAGUE, ['Currency'], HOUR);
    await client.markets(LEAGUE, 'Currency', 'perfect-chaos-orb', HOUR);
    advance(30 * 60_000);
    await client.market(LEAGUE, ['Currency'], HOUR);
    await client.markets(LEAGUE, 'Currency', 'perfect-chaos-orb', HOUR);
    expect(urls).toHaveLength(2);
    expect(client.age(LEAGUE, ['Currency'])).toBeGreaterThanOrEqual(30 * 60_000);
    expect(client.age(LEAGUE, ['Runes'])).toBe(Number.POSITIVE_INFINITY);
    advance(31 * 60_000);
    await client.market(LEAGUE, ['Currency'], HOUR);
    expect(urls).toHaveLength(3);
  });

  it('shares one request between callers that ask at once', async () => {
    const { client, urls } = setup();
    const [a, b] = await Promise.all([
      client.markets(LEAGUE, 'Currency', 'orb-of-alchemy', HOUR),
      client.markets(LEAGUE, 'Currency', 'orb-of-alchemy', HOUR),
    ]);
    expect(urls).toHaveLength(1);
    expect(a).toBe(b);
    expect(client.cachedMarkets(LEAGUE, 'Currency', 'orb-of-alchemy')).toBe(a);
    expect(client.cachedMarkets(LEAGUE, 'Currency', 'perfect-chaos-orb')).toBeNull();
  });

  it('lists a failed category and keeps the cache when a refresh fails', async () => {
    let offline = false;
    const { client, advance } = setup((u) => u.includes('type=Runes') || offline);
    const m = await client.market(LEAGUE, ['Currency', 'Runes'], HOUR);
    expect(m.failed).toEqual(['Runes']);
    advance(2 * HOUR);
    offline = true;
    const again = await client.market(LEAGUE, ['Currency'], HOUR);
    expect(again.items).toHaveLength(46);
    await expect(client.markets(LEAGUE, 'Currency', 'orb-of-alchemy', HOUR)).rejects.toThrow('offline');
  });

  it('throws when nothing loads', async () => {
    const { client } = setup(() => true);
    await expect(client.market(LEAGUE, ['Currency'], HOUR)).rejects.toThrow('No exchange data');
  });
});
