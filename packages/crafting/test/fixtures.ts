import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildGameData, type RepoeFiles } from '@divbelt/data';
import { CraftData, type CraftDataOptions } from '../src/data';
import { newItem } from '../src/item';
import type { Affix, CraftRarity, ItemMod, ItemState } from '../src/types';

const fx = (name: string): unknown => JSON.parse(readFileSync(join(__dirname, 'fixtures', name), 'utf8'));

/** Mods and bases cut from RePoE PoE2 0.5.5.10: every ring affix, low boots affixes and ring desecrated mods. */
export const game = buildGameData(
  {
    base_items: fx('base_items.json'),
    mods: fx('mods.json'),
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

export const makeData = (opts: CraftDataOptions = {}): CraftData => CraftData.fromGameData(game, opts);
export const data = makeData();

export const itemText = (name: string): string =>
  readFileSync(join(__dirname, 'fixtures', `${name}.txt`), 'utf8');

/** An item mod with its lowest values. */
export function mod(id: string, extra: Partial<ItemMod> = {}): ItemMod {
  const m = data.mod(id);
  if (!m) throw new Error(`no mod ${id}`);
  return {
    modId: id,
    affix: m.affix as Affix,
    values: m.lines.flatMap((l) => l.slots.map((s) => s.min)),
    ...extra,
  };
}

/** An item of the base with the given rarity and mods. */
export function item(base: string, itemLevel: number, rarity: CraftRarity, mods: ItemMod[] = []): ItemState {
  const b = data.base(base);
  if (!b) throw new Error(`no base ${base}`);
  return { ...newItem(b, itemLevel), rarity, mods };
}

/** Chance of one mod in a list of chances; 0 when absent. */
export const pOf = (list: Array<{ modId: string; p: number }>, id: string): number =>
  list.find((c) => c.modId === id)?.p ?? 0;
