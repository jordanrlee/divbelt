import type { ItemKind, ModKind } from '@divbelt/item-parser';

const RES = ['fire resistance', 'cold resistance', 'lightning resistance', 'chaos resistance'];

/** Words that make a mod worth searching on, per item kind. */
const VALUABLE: Partial<Record<ItemKind, string[]>> = {
  weapon: [
    'physical damage',
    'elemental damage',
    'fire damage',
    'cold damage',
    'lightning damage',
    'chaos damage',
    'attack speed',
    'cast speed',
    'critical',
    'level of all',
    'accuracy rating',
    'spell damage',
    'onslaught',
  ],
  armour: [
    'maximum life',
    'maximum mana',
    ...RES,
    'movement speed',
    'armour',
    'evasion',
    'energy shield',
    'spirit',
    'rarity',
    'all attributes',
    'dodge roll',
    'level of all',
  ],
  jewellery: [
    'maximum life',
    'maximum mana',
    ...RES,
    'all elemental resistances',
    'rarity',
    'spirit',
    'strength',
    'dexterity',
    'intelligence',
    'all attributes',
    'level of all',
    'critical',
    'damage',
    'cast speed',
    'attack speed',
  ],
  jewel: [
    'maximum life',
    'damage',
    'attack speed',
    'cast speed',
    'critical',
    'resistance',
    'attribute',
    'mana',
    'energy shield',
  ],
  tablet: [
    'ritual',
    'omen',
    'tribute',
    'breach',
    'delirium',
    'expedition',
    'remnant',
    'essence',
    'gold',
    'rarity',
    'quantity',
    'pack size',
    'map',
  ],
  waystone: ['rarity', 'quantity', 'pack size', 'monster', 'waystone', 'map', 'area level', 'corrupted'],
  charm: ['duration', 'charges', 'effect', 'immunity', 'life', 'mana', 'guard'],
  flask: ['recovered', 'recovery', 'charges', 'instant', 'duration', 'life', 'mana'],
};

/** Whether a mod should be on by default when searching for similar items. */
export function isValuableMod(kind: ItemKind, modKind: ModKind, text: string): boolean {
  if (modKind === 'implicit' || modKind === 'fractured' || modKind === 'enchant') return true;
  if (modKind === 'rune') return false;
  if (kind === 'relic') return true;
  const words = VALUABLE[kind];
  if (!words) return true;
  const t = text.toLowerCase();
  return words.some((w) => t.includes(w));
}
