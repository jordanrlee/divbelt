import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BuildSnapshot } from '@divbelt/build';
import { parsePobCode } from '@divbelt/build/node';
import { buildGameData, type RepoeFiles } from '@divbelt/data';

const root = join(__dirname, '../../..');
const fx = (p: string): unknown => JSON.parse(readFileSync(join(root, p), 'utf8'));

/** A real item text the game copied, from the item parser fixtures. */
export const itemText = (n: string): string =>
  readFileSync(join(root, 'packages/item-parser/test/fixtures', `${n}.txt`), 'utf8');

/** A real PoE2 build exported from Path of Building, from the build package fixtures. */
export const build = (id: string): BuildSnapshot =>
  parsePobCode(readFileSync(join(root, 'packages/build/test/fixtures', `maxroll-${id}.txt`), 'utf8'));

export const data = buildGameData(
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
