import { BaseIndex, currencyNames, ModIndex, uniqueNames, type CurrencyInfo } from './bases';
import { StatMatcher } from './stats';
import type { RawUnique, RawWorldArea, RepoeFiles } from './types';

export interface GameData {
  version: string | null;
  bases: BaseIndex;
  mods: ModIndex;
  stats: StatMatcher;
  itemClasses: RepoeFiles['item_classes'];
  uniques: Map<string, RawUnique>;
  /** Released stackable currency by name. */
  currencies: Map<string, CurrencyInfo>;
  areas: Map<string, RawWorldArea>;
}

export function buildGameData(files: RepoeFiles, version: string | null): GameData {
  return {
    version,
    bases: new BaseIndex(files.base_items),
    mods: new ModIndex(files.mods),
    stats: new StatMatcher([
      ...files.stat_descriptions,
      ...files.map_stat_descriptions,
      ...files.endgame_map_stat_descriptions,
      ...files.tablet_stat_descriptions,
      ...files.sanctum_relic_stat_descriptions,
    ]),
    itemClasses: files.item_classes,
    uniques: uniqueNames(files.uniques),
    currencies: currencyNames(files.base_items),
    areas: new Map(Object.entries(files.world_areas)),
  };
}
