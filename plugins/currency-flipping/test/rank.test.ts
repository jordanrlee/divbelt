import { describe, expect, it } from 'vitest';
import { coreRates, readOverview, readPairs, type MarketItem } from '../src/shared/ninja';
import { ALL, categoryLabel, holdOrder, rankOpportunities, toOpportunity } from '../src/shared/rank';
import type { ListQuery, Pair } from '../src/shared/types';
import { DETAILS, OVERVIEW } from './fixtures';

const rates = coreRates(OVERVIEW.Currency!.core);
const items: MarketItem[] = [
  ...readOverview(OVERVIEW.Currency!, 'Currency'),
  ...readOverview(OVERVIEW.Runes!, 'Runes'),
];
const known: Record<string, Pair[]> = {
  'Currency:perfect-chaos-orb': readPairs(DETAILS['perfect-chaos-orb']!),
  'Currency:alch': readPairs(DETAILS['orb-of-alchemy']!),
  'Runes:aldurs-legacy': readPairs(DETAILS['aldurs-legacy']!),
};
const rows = items.map((i) => toOpportunity(i, known[i.key], rates, 1, i.key === 'Currency:alch'));
const q = (over: Partial<ListQuery> = {}): ListQuery => ({
  category: ALL,
  search: '',
  minVolume: 0,
  minSpread: null,
  minLiquidity: 'any',
  sort: 'score',
  ...over,
});

describe('overview reading', () => {
  it('reads every item of two recorded categories in divine orbs', () => {
    expect(rates).toEqual({ exalted: 468.5, chaos: 7.64 });
    expect(items.filter((i) => i.category === 'Currency')).toHaveLength(46);
    const alch = items.find((i) => i.key === 'Currency:alch')!;
    expect(alch).toMatchObject({
      name: 'Orb of Alchemy',
      detailsId: 'orb-of-alchemy',
      value: 0.003409,
      volume: 1,
    });
    expect(alch.icon).toMatch(/^https:\/\/web\.poecdn\.com\/gen\/image\//);
    expect(alch.sparkline).toHaveLength(7);
    expect(items.some((i) => i.key === 'Runes:aldurs-legacy')).toBe(true);
  });

  it('labels categories in sentence case', () => {
    expect(categoryLabel('UncutGems')).toBe('Uncut gems');
    expect(categoryLabel('LineageSupportGems')).toBe('Lineage gems');
    expect(categoryLabel('Currency')).toBe('Currency');
  });
});

describe('opportunity ranking', () => {
  it('puts unchecked rows by volume above the two recorded flips, which are too wide to be real', () => {
    const r = rankOpportunities(rows, q(), 300);
    const n = r.rows.length;
    expect(r.rows.slice(n - 3).map((x) => x.key)).toEqual([
      'Currency:perfect-chaos-orb',
      'Currency:alch',
      'Runes:aldurs-legacy',
    ]);
    const pc = r.rows[n - 3]!;
    expect(pc.flip!.suspect).toBe(true);
    // net 176.26% at liquidity log10(1.3272) / 4 * 100 = 3.07 scores about 5.42
    expect(pc.score).toBeCloseTo(176.26094 * (Math.log10(1.3272) / 4), 3);
    expect(pc.liquidity).toBe('thin');
    const rest = r.rows.slice(0, n - 3);
    expect(rest.every((x) => !x.checked)).toBe(true);
    expect(rest[0]!.key).toBe('Currency:mirror');
    expect(rest[0]!.volume).toBeGreaterThanOrEqual(rest[1]!.volume);
    expect(r.total).toBe(items.length);
    expect(r.unchecked).toBe(items.length - 3);
    expect(r.rows.find((x) => x.key === 'Currency:alch')!.watched).toBe(true);
  });

  it('marks an item that trades in one market as checked without a flip', () => {
    const al = rows.find((x) => x.key === 'Runes:aldurs-legacy')!;
    expect(al.checked).toBe(true);
    expect(al.flip).toBeNull();
    expect(al.liquidity).toBe('medium');
  });

  it('filters by category, volume, spread and search', () => {
    const runes = rankOpportunities(rows, q({ category: 'Runes' }), 300).rows;
    expect(runes.length).toBeGreaterThan(10);
    expect(runes.every((x) => x.category === 'Runes')).toBe(true);
    const busy = rankOpportunities(rows, q({ minVolume: 100, sort: 'volume' }), 300).rows;
    expect(busy.every((x) => x.volume >= 100)).toBe(true);
    expect(busy[0]!.name).toBe('Mirror of Kalandra');
    expect(rankOpportunities(rows, q({ minSpread: 150 }), 300).rows.map((x) => x.key)).toEqual([
      'Currency:perfect-chaos-orb',
    ]);
    const found = rankOpportunities(rows, q({ category: 'Runes', search: 'PERFECT chaos' }), 300);
    expect(found.rows.map((x) => x.key)).toEqual(['Currency:perfect-chaos-orb']);
  });

  it('sorts by spread, trend and name, and limits the rows', () => {
    const spread = rankOpportunities(rows, q({ sort: 'spread', minSpread: 0 }), 300).rows;
    expect(spread.map((x) => x.key)).toEqual(['Currency:perfect-chaos-orb', 'Currency:alch']);
    const trend = rankOpportunities(rows, q({ sort: 'trend' }), 300).rows;
    expect(trend[0]!.change!).toBeGreaterThanOrEqual(trend[1]!.change!);
    const names = rankOpportunities(rows, q({ sort: 'name' }), 5);
    expect(names.rows).toHaveLength(5);
    expect(names.total).toBe(items.length);
    const shown = names.rows.map((x) => x.name);
    expect(shown).toEqual([...shown].sort((a, b) => a.localeCompare(b)));
  });
});

describe('held order', () => {
  it('keeps a held order and appends rows that were not in it', () => {
    const r = rankOpportunities(rows, q({ sort: 'name' }), 4);
    const keys = r.rows.map((x) => x.key);
    const held = holdOrder(r, [keys[2]!, keys[0]!]);
    expect(held.rows.map((x) => x.key)).toEqual([keys[2], keys[0], keys[1], keys[3]]);
    expect(held.total).toBe(r.total);
    expect(holdOrder(r, null)).toBe(r);
  });
});

describe('plausibility and liquidity', () => {
  const r = { exalted: 100, chaos: 10 };
  const item = (id: string, volume = 500): MarketItem => ({
    key: `Currency:${id}`,
    category: 'Currency',
    id,
    name: id,
    icon: null,
    detailsId: id,
    value: 1,
    volume,
    change: null,
    sparkline: [],
  });
  const two = (ex: number, divVolume = 40): Pair[] => [
    { currency: 'divine', rate: 1, volume: divVolume },
    { currency: 'exalted', rate: ex, volume: 40 },
  ];
  // 1 div vs 104 ex = 1.04 div, 40 div a day on each side: net 1.04 x 0.99^3 - 1 = +0.91%, liquidity 40.3
  const real = toOpportunity(item('real'), two(104), r, 1, false);
  // 1 div vs 300 ex = 3 div: net +191%, marked
  const wide = toOpportunity(item('wide'), two(300), r, 1, false);
  const open = toOpportunity(item('open', 50), undefined, r, 1, false);
  const single = toOpportunity(item('single'), [{ currency: 'divine', rate: 1, volume: 40 }], r, 1, false);
  // 2 div a day on the thinner side: liquidity log10(3) / 4 x 100 = 11.9, thin; net +1.88%
  const thin = toOpportunity(item('thin'), two(105, 2), r, 1, false);
  const all = [single, wide, open, thin, real];

  it('ranks marked flips below real ones and below unchecked rows', () => {
    expect(real.flip!.net).toBeCloseTo(1.04 * 0.970299 - 1, 10);
    expect(real.flip!.suspect).toBe(false);
    expect(real.liquidity).toBe('medium');
    expect(wide.flip!.suspect).toBe(true);
    expect(wide.score).toBeGreaterThan(real.score);
    expect(thin.score).toBeCloseTo((1.05 * 0.970299 - 1) * 100 * (Math.log10(3) / 4), 8);
    expect(real.score).toBeGreaterThan(thin.score);
    const best = rankOpportunities(all, q(), 10).rows.map((x) => x.name);
    expect(best).toEqual(['real', 'thin', 'open', 'wide', 'single']);
    const spread = rankOpportunities(all, q({ sort: 'spread' }), 10).rows.map((x) => x.name);
    expect(spread).toEqual(['thin', 'real', 'open', 'wide', 'single']);
  });

  it('hides thin rows by liquidity', () => {
    expect(thin.liquidity).toBe('thin');
    const low = rankOpportunities(all, q({ minLiquidity: 'low' }), 10).rows.map((x) => x.name);
    expect(low).toEqual(['real', 'open', 'wide', 'single']);
    // the busiest market of a row trading 5 div a day: log10(6) / 4 x 100 = 19.5, low
    const lowOpen = toOpportunity(item('low', 5), undefined, r, 1, false);
    expect(lowOpen.liquidity).toBe('low');
    expect(rankOpportunities([lowOpen], q({ minLiquidity: 'medium' }), 10).total).toBe(0);
    expect(rankOpportunities([lowOpen], q({ minLiquidity: 'low' }), 10).total).toBe(1);
  });

  it('keeps rows above the minimum spread only', () => {
    const above = (min: number) => rankOpportunities(all, q({ minSpread: min }), 10).rows.map((x) => x.name);
    expect(above(0)).toEqual(['real', 'thin', 'wide']);
    expect(above(1)).toEqual(['thin', 'wide']);
  });
});
