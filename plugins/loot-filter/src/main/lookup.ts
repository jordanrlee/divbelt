import { matchItem, parseFilter, styleOf, type ItemFacts } from '@divbelt/filter';
import type { GameData } from '@divbelt/data';
import { parseItem, type Item } from '@divbelt/item-parser';
import { categoryLabel, categoryOf, ruleLabel } from '../shared/blocks';
import { LEGACY_OVERRIDE_NOTE, OVERRIDE_NOTE } from '../shared/layers';
import type { LookupResult, SampleRarity } from '../shared/types';

const RARITY: Record<string, ItemFacts['rarity']> = {
  normal: 'Normal',
  magic: 'Magic',
  rare: 'Rare',
  unique: 'Unique',
};

/** What the filter can test about a copied item. */
export function factsOf(item: Item, baseType: string, areaLevel: number | undefined): ItemFacts {
  return {
    class: item.itemClass,
    baseType,
    rarity: RARITY[item.rarity] ?? 'Normal',
    itemLevel: item.itemLevel,
    areaLevel,
    quality: item.properties.quality ?? 0,
    sockets: item.sockets?.count ?? 0,
    stackSize: item.stack?.size ?? 1,
    waystoneTier: item.properties.waystoneTier,
    gemLevel: item.gemLevel,
    corrupted: item.corrupted,
    mirrored: item.mirrored,
    identified: !item.unidentified,
  };
}

const sampleRarity = (item: Item): SampleRarity =>
  item.rarity === 'currency' || item.rarity === 'gem'
    ? item.rarity
    : item.rarity === 'magic' || item.rarity === 'rare' || item.rarity === 'unique'
      ? item.rarity
      : 'normal';

/** Finds the rule that decides a copied item in the managed filter text. */
export function lookupItem(
  id: number,
  text: string,
  filterText: string,
  data: GameData | null,
  areaLevel: number | undefined,
): Omit<LookupResult, 'override'> {
  const item = parseItem(text);
  const baseType = data?.bases.fromMagicName(item.baseType)?.name ?? item.baseType;
  const result = matchItem(parseFilter(filterText), factsOf(item, baseType, areaLevel));
  const last = result.blocks[result.blocks.length - 1];
  const rule = last
    ? {
        label: [OVERRIDE_NOTE, LEGACY_OVERRIDE_NOTE].some((n) => last.comment?.startsWith(n.slice(2)))
          ? `Override for ${baseType}`
          : ruleLabel(last),
        category: categoryLabel(categoryOf(last)),
        line: last.start + 1,
        visibility: last.visibility,
      }
    : null;
  return {
    id,
    state: 'done',
    message: null,
    name: item.name,
    baseType,
    rarity: sampleRarity(item),
    rule,
    style: styleOf(result),
  };
}
