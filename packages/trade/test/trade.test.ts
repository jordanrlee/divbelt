import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BaseIndex,
  resolveItem,
  StatMatcher,
  type RawBaseItem,
  type RawStatDescription,
} from '@divbelt/data';
import { parseItem } from '@divbelt/item-parser';
import {
  buildSearchSpec,
  estimate,
  isExchangeItem,
  priceListings,
  searchUrl,
  toTradeQuery,
  TradeClient,
  TradeError,
  type Listing,
} from '../src';

const dataFx = (n: string) =>
  JSON.parse(readFileSync(join(__dirname, '../../data/test/fixtures', n), 'utf8'));
const bases = new BaseIndex(dataFx('base_items.json') as Record<string, RawBaseItem>);
const stats = new StatMatcher(dataFx('stat_descriptions.json') as RawStatDescription[]);
const resolved = (name: string) =>
  resolveItem(
    parseItem(readFileSync(join(__dirname, '../../item-parser/test/fixtures', `${name}.txt`), 'utf8')),
    { bases, stats },
  );

describe('search spec', () => {
  it('turns a rare into base type and enabled stat minimums', () => {
    const s = buildSearchSpec(resolved('rare-body-armour'));
    expect(s).toMatchObject({ name: null, type: "Falconer's Jacket", rarity: 'nonunique', corrupted: null });
    expect(s.stats.map((f) => [f.id, f.min, f.enabled])).toEqual([
      ['explicit.stat_3299347043', 109, true],
      ['explicit.stat_3372524247', 34, true],
      ['explicit.stat_4220027924', 36, true],
      ['explicit.stat_1671376347', 26, true],
    ]);
  });

  it('turns on valuable mods only, keeps runes off, and averages range lines', () => {
    const s = buildSearchSpec(resolved('rare-quarterstaff-runes'));
    const rune = s.stats.find((f) => f.text.startsWith('Adds 4 to 7 Fire'));
    expect(rune?.enabled).toBe(false);
    const adds = s.stats.find((f) => f.text === 'Adds 9 to 15 Physical Damage')!;
    expect(adds.value).toBe(12);
    expect(adds.min).toBe(10);
    const acc = s.stats.find((f) => f.text === '+82 to Accuracy Rating')!;
    expect(acc.enabled).toBe(true);
    const ring = buildSearchSpec(resolved('magic-ring'), {
      minRatio: 1,
      includeImplicits: true,
      onlineOnly: true,
      itemLevelSlack: 5,
    });
    expect(ring.stats[0]).toMatchObject({ enabled: true, min: 20 });
    expect(ring.type).toBe('Ruby Ring');
    expect(ring.itemLevelMin).toBe(26);
  });

  it('searches uniques by name with stats off and corruption fixed', () => {
    const s = buildSearchSpec(resolved('unique-charm'));
    expect(s).toMatchObject({
      name: 'The Fall of the Axe',
      type: 'Silver Charm',
      rarity: 'unique',
      corrupted: false,
    });
    expect(s.stats.every((f) => !f.enabled)).toBe(true);
  });

  it('writes the trade2 query body', () => {
    const q = toTradeQuery(buildSearchSpec(resolved('enchant-corrupted')));
    expect(q).toMatchObject({
      query: {
        status: { option: 'online' },
        type: 'Vaal Gloves',
        filters: {
          type_filters: { filters: { rarity: { option: 'nonunique' } } },
          misc_filters: { filters: { corrupted: { option: 'true' } } },
        },
      },
      sort: { price: 'asc' },
    });
    const filters = (q.query as { stats: Array<{ filters: Array<{ id: string }> }> }).stats[0]!.filters.map(
      (f) => f.id,
    );
    expect(filters).toEqual(['enchant.stat_9187492', 'explicit.stat_3299347043', 'explicit.stat_1671376347']);
  });

  it('tells exchange items apart from listed items', () => {
    expect(isExchangeItem({ rarity: 'currency', kind: 'currency' })).toBe(true);
    expect(isExchangeItem({ rarity: 'normal', kind: 'fragment' })).toBe(true);
    expect(isExchangeItem({ rarity: 'rare', kind: 'armour' })).toBe(false);
  });
});

describe('estimate', () => {
  const listing = (amount: number, currency = 'divine'): Listing => ({
    id: String(amount),
    price: { amount, currency },
    indexed: null,
    itemLevel: null,
    name: '',
    typeLine: '',
  });
  const rate = (c: string) => ({ divine: 1, exalted: 0.002, chaos: 0.13 })[c] ?? null;

  it('converts listing currencies and ignores unknown ones', () => {
    const p = priceListings([listing(500, 'exalted'), listing(1, 'mystery')], rate);
    expect(p[0]!.divine).toBeCloseTo(1);
    expect(p[1]!.divine).toBeNull();
  });

  it('drops outliers and takes the median of the cheapest third', () => {
    const p = priceListings(
      [2, 2.1, 2.2, 2.4, 2.5, 2.6, 2.8, 3, 3.1, 40].map((a) => listing(a)),
      rate,
    );
    const e = estimate(p)!;
    expect(e.high).toBe(3.1);
    expect(e.basis).toBe(9);
    expect(e.divine).toBeCloseTo(2.15);
    expect(e.confidence).toBe('medium');
    const steady = priceListings(
      [2, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3].map((a) => listing(a)),
      rate,
    );
    expect(estimate(steady)!.confidence).toBe('high');
    expect(
      estimate(
        priceListings(
          [5, 1].map((a) => listing(a)),
          rate,
        ),
      )!.divine,
    ).toBe(1);
  });

  it('returns null without priced listings', () => {
    expect(estimate([])).toBeNull();
  });
});

describe('TradeClient', () => {
  it('searches, fetches in chunks of ten and builds the site link', async () => {
    const calls: string[] = [];
    const ids = Array.from({ length: 12 }, (_, i) => `id${i}`);
    const fetch = async (url: string) => {
      calls.push(url);
      if (url.includes('/search/')) return Response.json({ id: 'Q1', total: 12, result: ids });
      const asked = url.split('/fetch/')[1]!.split('?')[0]!.split(',');
      return Response.json({
        result: asked.map((id) => ({
          id,
          listing: { price: { amount: 2, currency: 'exalted' }, indexed: '2026-11-29T00:00:00Z' },
          item: { ilvl: 80, name: '', typeLine: 'Ruby Ring' },
        })),
      });
    };
    const c = new TradeClient({ fetch, sleep: async () => {} });
    const s = await c.search('Runes of Aldur', { query: {} });
    expect(s.total).toBe(12);
    expect(calls[0]).toContain('/api/trade2/search/poe2/Runes%20of%20Aldur');
    const listings = await c.fetch(s.result, s.id);
    expect(listings).toHaveLength(12);
    expect(calls.filter((u) => u.includes('/fetch/'))).toHaveLength(2);
    expect(searchUrl('Runes of Aldur', 'Q1')).toBe(
      'https://www.pathofexile.com/trade2/search/poe2/Runes%20of%20Aldur/Q1',
    );
  });

  it('turns rate limits and refusals into readable errors', async () => {
    const limited = new TradeClient({
      fetch: async () => new Response('', { status: 429 }),
      sleep: async () => {},
    });
    await expect(limited.search('L', {})).rejects.toThrow(TradeError);
    await expect(limited.search('L', {})).rejects.toThrow('asks us to wait');
    const down = new TradeClient({
      fetch: async () => {
        throw new Error('offline');
      },
      sleep: async () => {},
    });
    await expect(down.search('L', {})).rejects.toThrow('Could not reach');
  });
});
