import { CraftData } from '@divbelt/crafting';
import { buildGameData, type RepoeFiles } from '@divbelt/data';
import baseItems from '../../../packages/crafting/test/fixtures/base_items.json';
import mods from '../../../packages/crafting/test/fixtures/mods.json';

/** Ring and boots mods cut from RePoE, shared with the engine tests. */
export const game = buildGameData(
  {
    base_items: baseItems,
    mods,
    stat_descriptions: [],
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

export const craft = CraftData.fromGameData(game);
