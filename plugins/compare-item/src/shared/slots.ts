import type { SlotId } from '@divbelt/build';
import type { ItemKind } from '@divbelt/item-parser';

const ONE_HAND_MARTIAL = [
  'claw',
  'dagger',
  'one hand sword',
  'one hand axe',
  'one hand mace',
  'spear',
  'flail',
  'sceptre',
];
const MAIN_HAND_ONLY = [
  'wand',
  'bow',
  'staff',
  'staves',
  'warstaff',
  'warstaves',
  'quarterstaff',
  'quarterstaves',
  'two hand sword',
  'two hand axe',
  'two hand mace',
  'crossbow',
  'talisman',
  'trap',
  'fishing rod',
];
const OFF_HAND = ['shield', 'buckler', 'focus', 'foci', 'quiver'];
const SINGLE: Array<[RegExp, SlotId]> = [
  [/^helm(et)?s?$/, 'helmet'],
  [/^body armou?rs?$/, 'bodyArmour'],
  [/^gloves?$/, 'gloves'],
  [/^boots?$/, 'boots'],
  [/^amulets?$/, 'amulet'],
  [/^belts?$/, 'belt'],
  [/^life flasks?$/, 'flask1'],
  [/^mana flasks?$/, 'flask2'],
];

const isClass = (c: string, list: string[]): boolean =>
  list.some((x) => c === x || c === `${x}s` || c === `${x}es`);

/**
 * The slots an item class fits, best first: rings fit every ring slot, one-hand martial weapons
 * fit both hands, and the swap set is added where the worn set uses it.
 */
export function detectSlots(itemClass: string, kind: ItemKind, worn: Iterable<SlotId> = []): SlotId[] {
  const c = itemClass
    .trim()
    .toLowerCase()
    .replace(/-/g, ' ')
    .replace(/ handed /g, ' hand ');
  const has = new Set(worn);
  const withSwap = (slots: SlotId[]): SlotId[] => [
    ...slots,
    ...slots.map((s) => `${s}Swap` as SlotId).filter((s) => has.has(s)),
  ];
  if (/^rings?$/.test(c)) return has.has('ring3') ? ['ring1', 'ring2', 'ring3'] : ['ring1', 'ring2'];
  for (const [re, slot] of SINGLE) if (re.test(c)) return [slot];
  if (/^charms?$/.test(c) || kind === 'charm') return ['charm1', 'charm2', 'charm3'];
  if (isClass(c, ONE_HAND_MARTIAL)) return withSwap(['weapon1', 'weapon2']);
  if (isClass(c, MAIN_HAND_ONLY)) return withSwap(['weapon1']);
  if (isClass(c, OFF_HAND)) return withSwap(['weapon2']);
  return [];
}

/** Slots in the order the worn items page lists them. */
export const PAGE_SLOTS: SlotId[] = [
  'weapon1',
  'weapon2',
  'helmet',
  'bodyArmour',
  'gloves',
  'boots',
  'amulet',
  'ring1',
  'ring2',
  'ring3',
  'belt',
  'flask1',
  'flask2',
  'charm1',
  'charm2',
  'charm3',
];
