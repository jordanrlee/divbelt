import type { SlotId } from './types';

const POB_SLOTS: Record<string, SlotId> = {
  'weapon 1': 'weapon1',
  'weapon 2': 'weapon2',
  'weapon 1 swap': 'weapon1Swap',
  'weapon 2 swap': 'weapon2Swap',
  helmet: 'helmet',
  'body armour': 'bodyArmour',
  gloves: 'gloves',
  boots: 'boots',
  amulet: 'amulet',
  'ring 1': 'ring1',
  'ring 2': 'ring2',
  'ring 3': 'ring3',
  belt: 'belt',
};

/** The slot of a PoB slot name such as "Ring 1" or "Flask 2"; null for sockets and unknown names. */
export function pobSlot(name: string): SlotId | null {
  const n = name.trim().toLowerCase();
  const fixed = POB_SLOTS[n];
  if (fixed) return fixed;
  const m = /^(flask|charm) (\d+)$/.exec(n);
  return m ? (`${m[1]}${m[2]}` as SlotId) : null;
}

const GGG_SLOTS: Record<string, SlotId> = {
  weapon: 'weapon1',
  offhand: 'weapon2',
  weapon2: 'weapon1Swap',
  offhand2: 'weapon2Swap',
  helm: 'helmet',
  bodyarmour: 'bodyArmour',
  gloves: 'gloves',
  boots: 'boots',
  amulet: 'amulet',
  ring: 'ring1',
  ring2: 'ring2',
  ring3: 'ring3',
  belt: 'belt',
};

/** The slot of a GGG inventory id such as "BodyArmour" or "Flask" with its x position; null when unknown. */
export function gggSlot(inventoryId: string, x = 0): SlotId | null {
  const n = inventoryId.trim().toLowerCase();
  const fixed = GGG_SLOTS[n];
  if (fixed) return fixed;
  if (n === 'flask') return `flask${x + 1}`;
  if (n === 'charm') return `charm${x + 1}`;
  return null;
}

/** Slots in the order a character sheet lists them. */
export const SLOT_ORDER: SlotId[] = [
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
  'weapon1Swap',
  'weapon2Swap',
];

const LABELS: Record<string, string> = {
  weapon1: 'Weapon',
  weapon2: 'Off hand',
  weapon1Swap: 'Swap weapon',
  weapon2Swap: 'Swap off hand',
  helmet: 'Helmet',
  bodyArmour: 'Body armour',
  gloves: 'Gloves',
  boots: 'Boots',
  amulet: 'Amulet',
  ring1: 'Left ring',
  ring2: 'Right ring',
  ring3: 'Third ring',
  belt: 'Belt',
};

/** A slot name for display, such as "Body armour" or "Flask 2". */
export function slotLabel(slot: SlotId): string {
  const fixed = LABELS[slot];
  if (fixed) return fixed;
  const m = /^(flask|charm)(\d+)$/.exec(slot);
  return m ? `${m[1] === 'flask' ? 'Flask' : 'Charm'} ${m[2]}` : slot;
}
