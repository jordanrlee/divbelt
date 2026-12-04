import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildGameData, type RepoeFiles } from '@divbelt/data';
import { PriceIndex, readUniques, type UniqueDetail } from '@divbelt/economy';

const root = join(__dirname, '../../..');
const fx = (p: string): unknown => JSON.parse(readFileSync(join(root, p), 'utf8'));

export const itemText = (n: string): string =>
  readFileSync(join(root, 'packages/item-parser/test/fixtures', `${n}.txt`), 'utf8');

export const data = buildGameData(
  {
    base_items: fx('packages/data/test/fixtures/base_items.json'),
    mods: fx('packages/data/test/fixtures/mods.json'),
    stat_descriptions: fx('packages/data/test/fixtures/stat_descriptions.json'),
    map_stat_descriptions: [],
    endgame_map_stat_descriptions: [],
    tablet_stat_descriptions: [],
    sanctum_relic_stat_descriptions: [],
    item_classes: { Boots: { name: 'Boots', category: null, category_id: null } },
    uniques: {
      u1: {
        id: 'u1',
        item_class: 'Helmet',
        name: 'Crown of Thorns',
        is_alternate_art: false,
        inventory_height: 2,
        inventory_width: 2,
        visual_identity: { id: 'x', dds_file: 'Art/2DItems/Armours/Helmets/Uniques/CrownOfThorns.dds' },
      },
    },
    world_areas: {},
  } as unknown as RepoeFiles,
  'test',
);

/** Real RePoE entries: unique bases, corruption mods and the corruption currencies. */
const real = fx('plugins/item-info/test/fixtures/repoe.json') as Pick<
  RepoeFiles,
  'base_items' | 'mods' | 'item_classes' | 'uniques'
>;

/** Game data with real unique bases, corruption mods and currencies. */
export const realData = buildGameData(
  {
    base_items: real.base_items,
    mods: real.mods,
    stat_descriptions: [],
    map_stat_descriptions: [],
    endgame_map_stat_descriptions: [],
    tablet_stat_descriptions: [],
    sanctum_relic_stat_descriptions: [],
    item_classes: real.item_classes,
    uniques: real.uniques,
    world_areas: {},
  } as RepoeFiles,
  'test',
);

/** Real poe.ninja unique details, read as the economy service reads them. */
export const ninjaUniques: UniqueDetail[] = readUniques(
  fx('packages/economy/test/fixtures/stash-unique-details.json') as Parameters<typeof readUniques>[0],
);

export const ninjaIndex = new PriceIndex({
  league: 'Forbidden Rites',
  fetchedAt: 0,
  rates: { exalted: 0, chaos: 0 },
  entries: [],
  failed: [],
  uniques: ninjaUniques,
});
