import type { AugmentEffect } from './types';

export type SlotKind = 'armour' | 'martial' | 'caster' | 'sceptre';

/** An item class that takes augment sockets. */
export interface Slot {
  /** Game item class id, such as "Warstaff". */
  id: string;
  label: string;
  /** Plural class name the game prints in item text, such as "Quarterstaves". */
  plural: string;
  kind: SlotKind;
  /** Sockets a fresh plan starts with. */
  sockets: number;
}

const slot = (id: string, label: string, plural: string, kind: SlotKind, sockets = 1): Slot => ({
  id,
  label,
  plural,
  kind,
  sockets,
});

export const SLOTS: readonly Slot[] = [
  slot('Body Armour', 'Body armour', 'Body Armours', 'armour', 2),
  slot('Helmet', 'Helmet', 'Helmets', 'armour'),
  slot('Gloves', 'Gloves', 'Gloves', 'armour'),
  slot('Boots', 'Boots', 'Boots', 'armour'),
  slot('Shield', 'Shield', 'Shields', 'armour'),
  slot('Buckler', 'Buckler', 'Bucklers', 'armour'),
  slot('Focus', 'Focus', 'Foci', 'armour'),
  slot('Claw', 'Claw', 'Claws', 'martial'),
  slot('Dagger', 'Dagger', 'Daggers', 'martial'),
  slot('One Hand Sword', 'One hand sword', 'One Hand Swords', 'martial'),
  slot('One Hand Axe', 'One hand axe', 'One Hand Axes', 'martial'),
  slot('One Hand Mace', 'One hand mace', 'One Hand Maces', 'martial'),
  slot('Spear', 'Spear', 'Spears', 'martial'),
  slot('Flail', 'Flail', 'Flails', 'martial'),
  slot('Two Hand Sword', 'Two hand sword', 'Two Hand Swords', 'martial', 2),
  slot('Two Hand Axe', 'Two hand axe', 'Two Hand Axes', 'martial', 2),
  slot('Two Hand Mace', 'Two hand mace', 'Two Hand Maces', 'martial', 2),
  slot('Warstaff', 'Quarterstaff', 'Quarterstaves', 'martial', 2),
  slot('Bow', 'Bow', 'Bows', 'martial', 2),
  slot('Crossbow', 'Crossbow', 'Crossbows', 'martial', 2),
  slot('Talisman', 'Talisman', 'Talismans', 'martial', 2),
  slot('Wand', 'Wand', 'Wands', 'caster'),
  slot('Staff', 'Staff', 'Staves', 'caster', 2),
  slot('Sceptre', 'Sceptre', 'Sceptres', 'sceptre'),
];

export const DEFAULT_SLOT = 'Body Armour';

const byId = new Map(SLOTS.map((s) => [s.id, s]));

export const slotById = (id: string): Slot | undefined => byId.get(id);

const ids =
  (...list: string[]) =>
  (s: Slot) =>
    list.includes(s.id);
const kinds =
  (...list: SlotKind[]) =>
  (s: Slot) =>
    list.includes(s.kind);

/** Game categories that name a group of item classes rather than one class. */
const GROUPS: Record<string, (s: Slot) => boolean> = {
  All: () => true,
  Armour: kinds('armour'),
  'Martial Weapon': kinds('martial'),
  'Caster Weapon': kinds('caster'),
  'Wand or Staff': kinds('caster'),
  'Martial Or Caster Weapon': kinds('martial', 'caster'),
  'Martial Weapon Wand or Staff': kinds('martial', 'caster'),
  'Shield or Buckler': ids('Shield', 'Buckler'),
  'Crossbow Bow or Spear': ids('Crossbow', 'Bow', 'Spear'),
  'Maces or Talisman': ids('One Hand Mace', 'Two Hand Mace', 'Talisman'),
  'Quarterstaff or Spear': ids('Warstaff', 'Spear'),
  'One Hand Mace or Quarterstaff': ids('One Hand Mace', 'Warstaff'),
  Quarterstaff: ids('Warstaff'),
};

const norm = (s: string) => s.trim().toLowerCase();

/** True when an effect applies to items of the slot. */
export function effectFits(effect: Pick<AugmentEffect, 'category' | 'classes'>, slotId: string): boolean {
  const s = byId.get(slotId);
  if (!s) return false;
  const group = GROUPS[effect.category];
  if (group) return group(s);
  if (norm(effect.category) === norm(s.id) || norm(effect.category) === norm(s.label)) return true;
  return effect.classes.some((c) => norm(c) === norm(s.plural));
}

/** True when the tool knows which slots a game category covers. */
export const knownCategory = (category: string, classes: readonly string[]): boolean =>
  SLOTS.some((s) => effectFits({ category, classes: [...classes] }, s.id));

/** The slot of an item from the class line of its copied text, such as "Quarterstaves". */
export function slotFromItemClass(itemClass: string): Slot | undefined {
  const c = norm(itemClass);
  return SLOTS.find((s) => norm(s.plural) === c || norm(s.id) === c || norm(s.label) === c);
}
