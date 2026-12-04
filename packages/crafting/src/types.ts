export type Affix = 'prefix' | 'suffix';
export type CraftRarity = 'normal' | 'magic' | 'rare' | 'unique';
export type Lord = 'ulaman' | 'amanamu' | 'kurgal';
export type BonePart = 'jawbone' | 'rib' | 'collarbone';
export type BoneTier = 'gnawed' | 'preserved' | 'ancient';

export const AFFIXES: readonly Affix[] = ['prefix', 'suffix'];

/** A number in a mod text that rolls between min and max. */
export interface Slot {
  min: number;
  max: number;
  /** Digits after the decimal point the roll keeps. */
  decimals: number;
}

/** One line of a mod text: the plain text with ranges, the match template and the rolled slots. */
export interface ModText {
  text: string;
  /** The line with every number as "#", as the item parser writes it. */
  template: string;
  slots: Slot[];
}

/** A prefix or suffix that can roll on items, read from RePoE. */
export interface CraftMod {
  id: string;
  name: string;
  affix: Affix;
  /** "item" for the normal pool, "desecrated" for mods only a desecration reveal offers. */
  domain: 'item' | 'desecrated';
  groups: string[];
  type: string;
  /** The item level the mod needs. */
  level: number;
  spawnWeights: Array<{ tag: string; weight: number }>;
  tags: string[];
  lines: ModText[];
  essenceOnly: boolean;
  /** The abyssal lord a desecrated mod belongs to. */
  lord: Lord | null;
  /** Tiers of one mod share a family key. */
  family: string;
}

export interface CraftBase {
  id: string;
  name: string;
  itemClass: string;
  tags: string[];
  dropLevel: number;
  icon: string | null;
}

/** A desecrated mod that waits for its reveal. */
export interface HiddenMod {
  bone: BoneTier;
  /** The lowest mod level the reveal may offer. */
  minLevel: number;
}

export interface ItemMod {
  /** Null while a desecrated mod is unrevealed. */
  modId: string | null;
  affix: Affix;
  /** One value per slot over all lines, in order. */
  values: number[];
  fractured?: boolean;
  desecrated?: boolean;
  hidden?: HiddenMod;
}

/** The item a craft works on; plain JSON so it can cross processes and sit in history. */
export interface ItemState {
  base: string;
  itemLevel: number;
  rarity: CraftRarity;
  mods: ItemMod[];
  corrupted: boolean;
  quality: number;
}

/** A target mod: any tier of the family at or above the given mod level. */
export interface Target {
  family: string;
  minLevel: number;
}

/** One use of a currency, with the omens and the essence it uses. */
export interface ActionInput {
  action: string;
  omens?: string[];
  /** The essence name, for an essence action. */
  essence?: string;
}

export interface Chance {
  modId: string;
  p: number;
}

/** Exact outcome chances of one action on one item. */
export interface Odds {
  action: string;
  allowed: boolean;
  /** Why the action cannot be used, in plain sentences. */
  reasons: string[];
  /** Chance that each mod is among the added mods. */
  adds: Chance[];
  /** Chance that each current mod, by index, is removed. */
  removes: Array<{ index: number; p: number }>;
  /** Expected number of new mods on each side. */
  sides: { prefix: number; suffix: number };
  /** Chance that each current mod, by index, becomes fractured. */
  fractures: Array<{ index: number; p: number }>;
  /** For a reveal: chance that each mod is among the offered options. */
  offers: Chance[];
  /** The values of the mods reroll. */
  rerolls: boolean;
  /** Chances for the targets, when targets are given. */
  target: { complete: number; progress: number } | null;
  /** Rules and weights behind the numbers that are not certain game data. */
  notes: string[];
  /** True when any number rests on a community estimate or an uncertain rule. */
  estimate: boolean;
}
