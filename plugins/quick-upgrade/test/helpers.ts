import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BuildSnapshot } from '@divbelt/build';
import { parsePobCode } from '@divbelt/build/node';
import { buildGameData, type RepoeFiles } from '@divbelt/data';

export const root = join(__dirname, '../../..');
const fx = (p: string) => JSON.parse(readFileSync(join(root, p), 'utf8'));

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
    item_classes: {},
    uniques: {},
    world_areas: {},
  } as unknown as RepoeFiles,
  'test',
);

const buildDir = join(root, 'packages/build/test/fixtures');

/** The six real builds, by fixture name such as "maxroll-4s7us0qb". */
export const builds: Record<string, BuildSnapshot> = Object.fromEntries(
  readdirSync(buildDir)
    .filter((f) => f.endsWith('.txt'))
    .map((f) => [f.replace(/\.txt$/, ''), parsePobCode(readFileSync(join(buildDir, f), 'utf8').trim())]),
);
