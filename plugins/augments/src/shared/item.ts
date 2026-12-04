import { parseItem, type Item } from '@divbelt/item-parser';
import { augmentView, detectSockets, resizeSockets } from './plan';
import { slotFromItemClass } from './slots';
import type { Augment, AugmentView, Plan } from './types';

export type ItemResult =
  { kind: 'plan'; plan: Plan } | { kind: 'augment'; name: string } | { kind: 'problem'; problem: string };

export const NOT_AN_ITEM = 'That is not item text. Copy an item in the game with Ctrl+C, then try again.';

/** Reads copied item text into a plan, or into an augment name to look up. */
export function readItemText(text: string, augments: readonly Augment[]): ItemResult {
  let item: Item;
  try {
    item = parseItem(text);
  } catch {
    return { kind: 'problem', problem: NOT_AN_ITEM };
  }
  return readItem(item, augments);
}

export function readItem(item: Item, augments: readonly Augment[]): ItemResult {
  if (item.kind === 'socketable') return { kind: 'augment', name: item.baseType };
  const slot = slotFromItemClass(item.itemClass);
  if (!slot) return { kind: 'problem', problem: `${item.itemClass || 'This item'} cannot hold augments.` };
  const views = augments
    .map((a) => augmentView(a, slot.id, { icon: null, price: null }))
    .filter((v): v is AugmentView => v !== null);
  const count = resizeSockets([], item.sockets?.count || slot.sockets).length;
  const lines = item.mods.filter((m) => m.kind === 'rune').map((m) => m.text);
  const found = detectSockets(lines, views, count);
  return {
    kind: 'plan',
    plan: {
      slot: slot.id,
      sockets: found.sockets,
      item: {
        name: item.name,
        baseType: item.baseType,
        rarity: item.rarity,
        socketLines: lines.slice(0, 40),
        unknownLines: found.unknown,
      },
      compare: [],
    },
  };
}
