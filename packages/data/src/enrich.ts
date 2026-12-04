import type { Item, ParsedMod } from '@divbelt/item-parser';
import type { BaseInfo } from './bases';
import type { GameData } from './game-data';
import type { StatMatch } from './stats';

export interface ResolvedMod {
  mod: ParsedMod;
  match: StatMatch | null;
}

export interface ResolvedItem {
  item: Item;
  base: BaseInfo | null;
  mods: ResolvedMod[];
  /** Mods with no trade stat, so a search cannot include them. */
  unmatched: ParsedMod[];
}

/** Adds the base item and the trade stat of each mod to a parsed item. */
export function resolveItem(item: Item, data: Pick<GameData, 'bases' | 'stats'>): ResolvedItem {
  const base =
    data.bases.get(item.baseType) ??
    (item.rarity === 'magic' ? data.bases.fromMagicName(item.baseType) : undefined);
  const mods = item.mods.map((mod) => ({ mod, match: data.stats.match(mod, item.kind) }));
  return { item, base: base ?? null, mods, unmatched: mods.filter((m) => !m.match).map((m) => m.mod) };
}
