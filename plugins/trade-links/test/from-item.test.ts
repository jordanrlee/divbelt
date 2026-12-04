import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { buildGameData, type RepoeFiles } from '@divbelt/data';
import { openDb } from '@divbelt/storage';
import { DEFAULT_SEARCH, TradeError } from '@divbelt/trade';
import { draftFromItem, saveDraft, type FromItemDeps } from '../src/main/from-item';
import { LinkStore, MIGRATIONS } from '../src/main/store';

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

function setup(over: Partial<FromItemDeps> = {}) {
  let n = 0;
  const search = vi.fn(async () => ({ id: `Q${++n}`, total: 3, result: [] }));
  const deps: FromItemDeps = {
    data: async () => data,
    trade: { search },
    league: () => 'Runes of Aldur',
    ...over,
  };
  const db = openDb(':memory:');
  db.migrate(MIGRATIONS);
  return { deps, search, store: new LinkStore(db) };
}

const LEAGUE_URL = 'https://www.pathofexile.com/trade2/search/poe2/Runes%20of%20Aldur';

describe('draftFromItem', () => {
  it('builds an editable search named after the base type, without searching yet', async () => {
    const { deps, search } = setup();
    const d = await draftFromItem(itemText('rare-body-armour'), 1, deps, DEFAULT_SEARCH);
    expect(d).toMatchObject({
      id: 1,
      state: 'ready',
      name: "Falconer's Jacket",
      league: 'Runes of Aldur',
      linkId: null,
    });
    expect(d.item).toEqual({ name: 'Tempest Cloak', baseType: "Falconer's Jacket", rarity: 'rare' });
    expect(d.spec!.stats.filter((s) => s.enabled)).toHaveLength(4);
    expect(search).not.toHaveBeenCalled();
  });

  it('names a unique after the unique', async () => {
    const d = await draftFromItem(itemText('unique-charm'), 2, setup().deps, DEFAULT_SEARCH);
    expect(d.name).toBe('The Fall of the Axe');
  });

  it('explains text that is not an item and missing game data', async () => {
    expect(await draftFromItem('hello', 3, setup().deps, DEFAULT_SEARCH)).toMatchObject({
      state: 'error',
      error: 'That is not an item.',
    });
    const broken = setup({ data: () => Promise.reject(new Error('offline')) });
    expect(await draftFromItem(itemText('rare-body-armour'), 4, broken.deps, DEFAULT_SEARCH)).toMatchObject({
      state: 'error',
      error: 'Game data is missing: offline',
    });
  });
});

describe('saveDraft', () => {
  it('searches with the edited stats, saves the link and updates it on later saves', async () => {
    const { deps, search, store } = setup();
    const d = await draftFromItem(itemText('rare-body-armour'), 1, deps, DEFAULT_SEARCH);
    const spec = { ...d.spec!, stats: d.spec!.stats.map((s, i) => ({ ...s, enabled: i === 0 })) };
    const saved = await saveDraft(d, 'Life jacket', spec, store, deps);
    expect(saved).toMatchObject({
      state: 'saved',
      name: 'Life jacket',
      url: `${LEAGUE_URL}/Q1`,
      error: null,
    });
    const [league, body] = search.mock.calls[0] as unknown as [
      string,
      { query: { stats: Array<{ filters: unknown[] }> } },
    ];
    expect(league).toBe('Runes of Aldur');
    expect(body.query.stats[0]!.filters).toHaveLength(1);
    expect(store.get(saved.linkId!)).toMatchObject({ name: 'Life jacket', spec });

    const again = await saveDraft(saved, 'Life jacket 2', d.spec!, store, deps);
    expect(again).toMatchObject({ state: 'saved', linkId: saved.linkId, url: `${LEAGUE_URL}/Q2` });
    expect(store.links()).toHaveLength(1);
    expect(store.links()[0]!.name).toBe('Life jacket 2');
  });

  it('reports trade site errors and saves nothing', async () => {
    const { deps, store } = setup({
      trade: {
        search: vi.fn(() =>
          Promise.reject(new TradeError('The trade site asks us to wait. Try again in a minute.')),
        ),
      },
    });
    const d = await draftFromItem(itemText('rare-body-armour'), 1, deps, DEFAULT_SEARCH);
    const out = await saveDraft(d, 'X', d.spec!, store, deps);
    expect(out).toMatchObject({
      state: 'error',
      error: expect.stringContaining('asks us to wait'),
      linkId: null,
    });
    expect(store.links()).toEqual([]);
  });

  it('reuses the saved link when the same search is saved again', async () => {
    const deps0 = setup();
    const deps: FromItemDeps = {
      ...deps0.deps,
      trade: { search: vi.fn(async () => ({ id: 'SAME', total: 1, result: [] })) },
    };
    const d = await draftFromItem(itemText('rare-body-armour'), 1, deps, DEFAULT_SEARCH);
    const first = await saveDraft(d, 'First', d.spec!, deps0.store, deps);
    const second = await saveDraft({ ...d, id: 2 }, 'Second', d.spec!, deps0.store, deps);
    expect(second.linkId).toBe(first.linkId);
    expect(deps0.store.links().map((l) => l.name)).toEqual(['Second']);
  });
});
