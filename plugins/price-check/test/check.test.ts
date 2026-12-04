import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { buildGameData, type RepoeFiles } from '@divbelt/data';
import { PriceIndex } from '@divbelt/economy';
import { DEFAULT_SEARCH, TradeError } from '@divbelt/trade';
import { checkItem, type CheckDeps } from '../src/main/check';

const root = join(__dirname, '../../..');
const fx = (p: string) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const itemText = (n: string) =>
  readFileSync(join(root, 'packages/item-parser/test/fixtures', `${n}.txt`), 'utf8');
const data = buildGameData(
  {
    base_items: fx('packages/data/test/fixtures/base_items.json'),
    mods: fx('packages/data/test/fixtures/mods.json'),
    stat_descriptions: fx('packages/data/test/fixtures/stat_descriptions.json'),
    map_stat_descriptions: [],
    endgame_map_stat_descriptions: [],
    tablet_stat_descriptions: [],
    sanctum_relic_stat_descriptions: [],
    item_classes: {},
    uniques: {},
    world_areas: {},
  } as unknown as RepoeFiles,
  'test',
);
const prices = new PriceIndex({
  league: 'L',
  fetchedAt: 0,
  rates: { exalted: 500, chaos: 8 },
  failed: [],
  entries: [
    {
      id: 'divine',
      name: 'Divine Orb',
      baseType: null,
      category: 'Currency',
      group: 'Currency',
      detailsId: null,
      value: 1,
      volume: 1,
      listings: null,
      change: 2,
      sparkline: [1, 2],
      icon: null,
      corrupted: false,
    },
    {
      id: 'exalted',
      name: 'Exalted Orb',
      baseType: null,
      category: 'Currency',
      group: 'Currency',
      detailsId: null,
      value: 0.002,
      volume: 1,
      listings: null,
      change: 0,
      sparkline: [],
      icon: null,
      corrupted: false,
    },
    {
      id: '9',
      name: 'The Fall of the Axe',
      baseType: 'Silver Charm',
      category: 'Charm',
      group: 'UniqueCharms',
      detailsId: null,
      value: 0.3,
      volume: null,
      listings: 40,
      change: -5,
      sparkline: [],
      icon: null,
      corrupted: false,
    },
  ],
});

function deps(
  over: Partial<CheckDeps> = {},
): CheckDeps & { trade: { search: ReturnType<typeof vi.fn>; fetch: ReturnType<typeof vi.fn> } } {
  const trade = {
    search: vi.fn(async () => ({ id: 'Q', total: 3, result: ['a', 'b', 'c'] })),
    fetch: vi.fn(async () => [
      {
        id: 'a',
        price: { amount: 500, currency: 'exalted' },
        indexed: null,
        itemLevel: 80,
        name: '',
        typeLine: '',
      },
      {
        id: 'b',
        price: { amount: 1, currency: 'divine' },
        indexed: null,
        itemLevel: 80,
        name: '',
        typeLine: '',
      },
      {
        id: 'c',
        price: { amount: 2, currency: 'divine' },
        indexed: null,
        itemLevel: 80,
        name: '',
        typeLine: '',
      },
    ]),
  };
  return {
    data: async () => data,
    prices: async () => prices,
    trade,
    league: () => 'L',
    unit: () => 'auto',
    now: () => 7,
    ...over,
  } as never;
}

describe('checkItem', () => {
  it('prices currency from poe.ninja without a trade search', async () => {
    const d = deps();
    const r = await checkItem(itemText('currency-divine'), 1, d, DEFAULT_SEARCH, 20);
    expect(r).toMatchObject({ state: 'done', ninja: { value: 1, change: 2 }, trade: null, spec: null });
    expect(d.trade.search).not.toHaveBeenCalled();
  });

  it('prices a rare from listings and keeps the editable search', async () => {
    const d = deps();
    const r = await checkItem(itemText('rare-body-armour'), 2, d, DEFAULT_SEARCH, 20);
    expect(r.state).toBe('done');
    expect(r.trade).toMatchObject({ total: 3, url: 'https://www.pathofexile.com/trade2/search/poe2/L/Q' });
    expect(r.trade!.listings.map((l) => l.divine)).toEqual([1, 1, 2]);
    expect(r.trade!.estimate!.divine).toBe(1);
    expect(r.spec!.stats.filter((s) => s.enabled)).toHaveLength(4);
    expect(d.trade.search.mock.calls[0]![0]).toBe('L');
  });

  it('shows a unique from poe.ninja and from listings', async () => {
    const r = await checkItem(itemText('unique-charm'), 3, deps(), DEFAULT_SEARCH, 20);
    expect(r.ninja?.value).toBe(0.3);
    expect(r.trade?.total).toBe(3);
  });

  it('explains unidentified items and non-items', async () => {
    expect((await checkItem(itemText('unidentified-rare'), 4, deps(), DEFAULT_SEARCH, 20)).error).toContain(
      'Identify the item first',
    );
    expect((await checkItem('hello', 5, deps(), DEFAULT_SEARCH, 20)).error).toBe('That is not an item.');
  });

  it('reports trade errors but keeps a poe.ninja price', async () => {
    const failing = deps();
    failing.trade.search.mockRejectedValue(
      new TradeError('The trade site asks us to wait. Try again in a minute.'),
    );
    const rare = await checkItem(itemText('rare-body-armour'), 6, failing, DEFAULT_SEARCH, 20);
    expect(rare).toMatchObject({ state: 'error', error: expect.stringContaining('asks us to wait') });
    const unique = await checkItem(itemText('unique-charm'), 7, failing, DEFAULT_SEARCH, 20);
    expect(unique).toMatchObject({ state: 'done', ninja: { value: 0.3 } });
  });

  it('still searches when poe.ninja is down', async () => {
    const r = await checkItem(
      itemText('rare-body-armour'),
      8,
      deps({ prices: async () => Promise.reject(new Error('down')) }),
      DEFAULT_SEARCH,
      20,
    );
    expect(r.state).toBe('done');
    expect(r.trade!.listings.map((l) => l.divine)).toEqual([null, 1, 2]);
  });
});
