import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HttpClient } from '@divbelt/net';
import {
  compact,
  defaultLeague,
  EconomyService,
  fetchHistory,
  fetchLeagues,
  fetchSnapshot,
  formatPrice,
  normalizeSnapshot,
  PriceIndex,
  readExchange,
  readStash,
  readUniques,
  type EconomySnapshot,
  type SnapshotCache,
} from '../src';

const fx = (n: string) => JSON.parse(readFileSync(join(__dirname, 'fixtures', n), 'utf8'));
const currency = fx('exchange-currency.json');
const uniques = fx('stash-unique-armours.json');
const details = fx('stash-unique-details.json');
const empty = { core: { items: [], rates: {}, primary: 'chaos', secondary: 'divine' }, lines: [], items: [] };

function ninja(opts: { failUniques?: boolean; down?: boolean } = {}) {
  const hits: string[] = [];
  const fetch = async (url: string) => {
    hits.push(url);
    if (opts.down) throw new Error('offline');
    if (url.includes('trade2/data/leagues'))
      return Response.json({
        result: [
          { id: 'Standard', realm: 'poe2', text: 'Standard' },
          { id: 'HC Runes of Aldur', realm: 'poe2', text: 'HC Runes of Aldur' },
          { id: 'Runes of Aldur', realm: 'poe2', text: 'Runes of Aldur' },
          { id: 'Old', realm: 'pc', text: 'Old' },
        ],
      });
    if (url.includes('type=Currency')) return Response.json(currency);
    if (url.includes('type=UniqueArmours'))
      return opts.failUniques ? new Response('x', { status: 404 }) : Response.json(uniques);
    if (url.includes('/stash/')) return Response.json({ core: currency.core, lines: [] });
    return Response.json(empty);
  };
  return { http: new HttpClient({ fetch, retries: 0, sleep: async () => {} }), hits };
}

function memoryCache(): SnapshotCache & { map: Map<string, EconomySnapshot> } {
  const map = new Map<string, EconomySnapshot>();
  return { map, read: async (l) => map.get(l) ?? null, write: async (s) => void map.set(s.league, s) };
}

describe('poe.ninja readers', () => {
  it('reads exchange lines in divine orbs with icons and change', () => {
    const e = readExchange(currency, 'Currency');
    const ex = e.find((x) => x.id === 'exalted')!;
    expect(ex).toMatchObject({ name: 'Exalted Orb', category: 'Currency', baseType: null });
    expect(ex.value).toBeCloseTo(0.001849);
    expect(ex.icon).toMatch(/^https:\/\/web\.poecdn\.com\/gen\/image\//);
    expect(ex.sparkline).toHaveLength(7);
    expect(e.find((x) => x.id === 'divine')!.value).toBe(1);
  });

  it('reads unique lines with base, listings and corruption', () => {
    const e = readStash(uniques, 'UniqueArmours');
    expect(e.filter((x) => x.name === 'Tabula Rasa').map((x) => [x.baseType, x.value])).toEqual([
      ['Runeforged Garment', 41.2],
      ['Garment', 3],
    ]);
  });
});

describe('readUniques', () => {
  const read = readUniques(details);
  const byName = (n: string) => read.find((u) => u.name === n)!;

  it('keeps one unique per name: the uncorrupted, most listed copy, with its other bases', () => {
    expect(read.filter((u) => u.name === 'Sine Aequo')).toHaveLength(1);
    expect(byName('Sine Aequo')).toMatchObject({
      baseType: 'Grand Manchettes',
      otherBases: ['Runemastered Grand Manchettes'],
      levelRequired: 65,
      flavourText: 'The greatest warrior of his era fought with honour.',
      requirements: ['Level: 65', '[Strength|Str]: 32', '[Dexterity|Dex]: 32', '[Intelligence|Int]: 32'],
      limitedTo: null,
      radius: null,
    });
    expect(byName('Sine Aequo').explicits[0]).toEqual({
      text: '(10-15)% increased [SkillSpeed|Skill Speed]',
      optional: false,
    });
    expect(byName('Grand Spectrum').otherBases).toHaveLength(2);
  });

  it('reads optional lines, granted skills, charm effects, limits and radius', () => {
    expect(byName('From Nothing')).toMatchObject({ limitedTo: 1, radius: 'Small' });
    expect(byName('From Nothing').explicits.every((m) => m.optional)).toBe(true);
    expect(byName('Svalinn').skills[0]!.text).toMatch(/Cast on Block/);
    expect(byName('For Utopia').utility).toEqual([{ text: 'Cannot be [Stun|Stunned]', optional: false }]);
  });

  it('skips lines without a name or base', () => {
    const lines = [{ id: 1, name: '', category: 'x', primaryValue: 1 }];
    expect(readUniques({ core: currency.core, lines })).toEqual([]);
  });
});

describe('fetchSnapshot', () => {
  it('keeps the unique details of the stash overviews', async () => {
    const s = await fetchSnapshot(ninja().http, 'Runes of Aldur');
    expect(s.uniques?.map((u) => u.name).sort()).toEqual(['Goldrim', "Kaom's Heart", 'Tabula Rasa']);
    const idx = new PriceIndex(s);
    expect(idx.uniqueDetail("kaom's heart")?.implicits.length).toBeGreaterThan(0);
    expect(idx.uniqueDetail('Nope')).toBeUndefined();
  });

  it('collects all categories and rates, reporting failures', async () => {
    const { http } = ninja({ failUniques: true });
    const s = await fetchSnapshot(http, 'Runes of Aldur', () => 42);
    expect(s.rates).toEqual({ exalted: 540.8, chaos: 7.58 });
    expect(s.failed).toEqual(['UniqueArmours']);
    expect(s.fetchedAt).toBe(42);
    expect(s.entries.some((e) => e.name === 'Divine Orb')).toBe(true);
  });

  it('encodes the league name', async () => {
    const n = ninja();
    await fetchSnapshot(n.http, 'Runes of Aldur');
    expect(n.hits[0]).toContain('league=Runes%20of%20Aldur');
  });

  it('throws when nothing loads', async () => {
    await expect(fetchSnapshot(ninja({ down: true }).http, 'X')).rejects.toThrow('No prices');
  });
});

describe('PriceIndex', () => {
  const idx = new PriceIndex({
    league: 'L',
    fetchedAt: 0,
    rates: { exalted: 540.8, chaos: 7.58 },
    entries: [...readExchange(currency, 'Currency'), ...readStash(uniques, 'UniqueArmours')],
    failed: [],
  });

  it('matches uniques by base, and falls back to the most listed', () => {
    expect(idx.find('Tabula Rasa', { baseType: 'Runeforged Garment' })?.value).toBe(41.2);
    expect(idx.find('Tabula Rasa', { baseType: 'Garment' })?.value).toBe(3);
    expect(idx.find('tabula rasa')?.baseType).toBe('Garment');
    expect(idx.find('Goldrim', { baseType: 'Unknown Cap' })?.listings).toBe(2466);
    expect(idx.find('Nope')).toBeUndefined();
  });

  it('gives divine values of trade currency ids', () => {
    expect(idx.divineValueOf('divine')).toBe(1);
    expect(idx.divineValueOf('exalted')).toBeCloseTo(0.001849);
    expect(idx.divineValueOf('unknown-orb')).toBeNull();
  });
});

describe('formatting', () => {
  const rates = { exalted: 540.8, chaos: 7.58 };
  it('shows divine from one up and exalted below, unless forced', () => {
    expect(formatPrice(3, rates)).toMatchObject({ amount: '3', unit: 'divine' });
    expect(formatPrice(0.01, rates)).toMatchObject({ amount: '5.4', unit: 'exalted' });
    expect(formatPrice(2, rates, 'chaos')).toMatchObject({ amount: '15', unit: 'chaos' });
  });

  it.each([
    [0, '0'],
    [0.0123, '0.012'],
    [0.5, '0.5'],
    [1.25, '1.3'],
    [12.4, '12'],
    [999, '999'],
    [15_300, '15.3k'],
    [250_000, '250k'],
  ])('compacts %d as %s', (n, s) => expect(compact(n)).toBe(s));
});

describe('leagues', () => {
  it('keeps poe2 leagues and picks the softcore challenge league', async () => {
    const leagues = await fetchLeagues(ninja().http);
    expect(leagues.map((l) => l.id)).toEqual(['Standard', 'HC Runes of Aldur', 'Runes of Aldur']);
    expect(defaultLeague(leagues)).toBe('Runes of Aldur');
    expect(defaultLeague([])).toBe('Standard');
  });
});

describe('EconomyService', () => {
  it('serves from cache while fresh and refreshes when stale', async () => {
    let t = 1_000_000;
    const n = ninja();
    const cache = memoryCache();
    const svc = new EconomyService(n.http, cache, () => t);
    const first = await svc.prices('Runes of Aldur');
    expect(first.size).toBeGreaterThan(0);
    const calls = n.hits.length;
    await svc.prices('Runes of Aldur');
    expect(n.hits.length).toBe(calls);
    expect(svc.status()).toMatchObject({ league: 'Runes of Aldur', stale: false, error: null });

    t += 31 * 60 * 1000;
    expect(svc.status().stale).toBe(true);
    await svc.prices('Runes of Aldur');
    await new Promise((r) => setTimeout(r, 0));
    expect(n.hits.length).toBeGreaterThan(calls);
  });

  it('refreshes a snapshot cached without unique details, even when it is fresh', async () => {
    const n = ninja();
    const cache = memoryCache();
    const old = {
      league: 'L',
      fetchedAt: 1_000_000,
      rates: { exalted: 1, chaos: 1 },
      entries: [],
      failed: [],
    };
    cache.map.set('L', old);
    const svc = new EconomyService(n.http, cache, () => 1_000_000);
    const first = await svc.prices('L');
    expect(first.snapshot.uniques).toBeUndefined();
    await new Promise((r) => setTimeout(r, 0));
    expect(n.hits.length).toBeGreaterThan(0);
    expect((await svc.prices('L')).snapshot.uniques?.length).toBeGreaterThan(0);
  });

  it('never answers one league with the prices of another that is still loading', async () => {
    const n = ninja();
    const svc = new EconomyService(n.http, memoryCache(), () => 1_000_000);
    const standard = svc.prices('Standard');
    const runes = svc.prices('Runes of Aldur');
    const [a, b] = await Promise.all([standard, runes]);
    expect(a.snapshot.league).toBe('Standard');
    expect(b.snapshot.league).toBe('Runes of Aldur');
    expect(
      n.hits.some((u) => u.includes('league=Runes%20of%20Aldur') || u.includes('league=Runes+of+Aldur')),
    ).toBe(true);
    // the league asked for last stays the current one, whichever fetch ends first
    expect(svc.status().league).toBe('Runes of Aldur');
    expect((await svc.prices('Runes of Aldur')).snapshot.league).toBe('Runes of Aldur');
  });

  it('keeps the old prices and records the error when a refresh fails', async () => {
    const cache = memoryCache();
    cache.map.set('L', {
      league: 'L',
      fetchedAt: 0,
      rates: { exalted: 1, chaos: 1 },
      entries: [],
      failed: [],
    });
    const svc = new EconomyService(ninja({ down: true }).http, cache, () => 10 ** 12);
    const idx = await svc.prices('L', { refresh: true });
    expect(idx.snapshot.fetchedAt).toBe(0);
    expect(svc.status()).toMatchObject({ stale: true, error: expect.stringContaining('No prices') });
  });
});

describe('price history', () => {
  const DAY = 86_400_000;
  const now = () => 20_000 * DAY + 5_000;
  function historyHttp() {
    const hits: string[] = [];
    const fetch = async (url: string) => {
      hits.push(url);
      if (url.includes('/exchange/current/details'))
        return Response.json({
          pairs: [
            { id: 'chaos', history: [{ timestamp: '2024-10-04T00:00:00Z', rate: 9 }] },
            {
              id: 'divine',
              history: [
                { timestamp: new Date(20_000 * DAY).toISOString(), rate: 0.003 },
                { timestamp: new Date(19_999 * DAY).toISOString(), rate: 0.004 },
              ],
            },
          ],
        });
      if (url.includes('/stash/current/item/history'))
        return Response.json([
          { daysAgo: 1, value: 200, count: 4 },
          { daysAgo: 0, value: 100, count: 5 },
        ]);
      return new Response('x', { status: 404 });
    };
    return { http: new HttpClient({ fetch, retries: 0, sleep: async () => {} }), hits };
  }

  it('reads the divine pair of an exchange item by its details id, oldest first', async () => {
    const { http, hits } = historyHttp();
    const entry = { id: 'exalted', group: 'Currency', detailsId: 'exalted-orb' };
    expect(await fetchHistory(http, 'Runes of Aldur', entry, 1, now)).toEqual([
      { day: 19_999, value: 0.004 },
      { day: 20_000, value: 0.003 },
    ]);
    expect(hits[0]).toContain('type=Currency&id=exalted-orb');
    expect(hits[0]).toContain('league=Runes%20of%20Aldur');
  });

  it('reads unique history by id and converts it with the group factor', async () => {
    const { http, hits } = historyHttp();
    const entry = { id: '232', group: 'UniqueArmours', detailsId: null };
    expect(await fetchHistory(http, 'L', entry, 0.5, now)).toEqual([
      { day: 19_999, value: 100 },
      { day: 20_000, value: 50 },
    ]);
    expect(hits[0]).toContain('/stash/current/item/history?league=L&type=UniqueArmours&id=232');
  });

  it('has no history for a listed item outside the unique overviews', async () => {
    const { http, hits } = historyHttp();
    expect(await fetchHistory(http, 'L', { id: '1', group: 'Other', detailsId: null }, 1, now)).toEqual([]);
    expect(hits).toEqual([]);
  });

  it('caches history per entry and tells listeners about new prices', async () => {
    const n = ninja();
    const svc = new EconomyService(n.http, memoryCache(), now);
    const seen: string[] = [];
    const off = svc.onUpdated((s) => seen.push(s.league));
    const idx = await svc.prices('Runes of Aldur');
    expect(seen).toEqual(['Runes of Aldur']);
    off();
    await svc.prices('Runes of Aldur', { refresh: true });
    expect(seen).toHaveLength(1);
    const ex = idx.snapshot.entries.find((e) => e.id === 'exalted')!;
    expect(ex.group).toBe('Currency');
    await svc.priceHistory('Runes of Aldur', ex);
    const calls = n.hits.length;
    await svc.priceHistory('Runes of Aldur', ex);
    expect(n.hits.length).toBe(calls);
  });

  it('fills group and details id on snapshots cached by older versions', () => {
    const old = {
      league: 'L',
      fetchedAt: 0,
      rates: { exalted: 1, chaos: 1 },
      failed: [],
      entries: [{ id: 'x', name: 'X', baseType: null, category: 'Runes' }],
    } as unknown as EconomySnapshot;
    expect(normalizeSnapshot(old).entries[0]).toMatchObject({ group: 'Runes', detailsId: null });
  });
});
