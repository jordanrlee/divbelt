/** The bone tier used to desecrate: gnawed caps the item level, ancient raises the mod level floor. */
export type Bone = 'gnawed' | 'preserved' | 'ancient';

/** The omen family a reveal is limited to; none shows every family. */
export type Omen = 'none' | 'amanamu' | 'ulaman' | 'kurgal';

export const BONES: readonly Bone[] = ['gnawed', 'preserved', 'ancient'];
export const OMENS: readonly Omen[] = ['none', 'amanamu', 'ulaman', 'kurgal'];

/** The omen that limits a reveal to each family. */
export const OMEN_NAMES: Record<Exclude<Omen, 'none'>, string> = {
  amanamu: 'Omen of the Liege',
  ulaman: 'Omen of the Sovereign',
  kurgal: 'Omen of the Blackblooded',
};

export const FAMILY_NAMES: Record<Exclude<Omen, 'none'>, string> = {
  amanamu: 'Amanamu',
  ulaman: 'Ulaman',
  kurgal: 'Kurgal',
};

/** The bone part an item takes. */
export type BonePart = 'Rib' | 'Jawbone' | 'Collarbone' | 'Cranium';

export interface WosSettings {
  bone: Bone;
  omen: Omen;
  /** A pool item class, or "auto" to read it from the item on screen. */
  itemClass: string;
  /** Shows the mod tags under each choice in the panel. */
  showTags: boolean;
}

export const DEFAULT_SETTINGS: WosSettings = {
  bone: 'preserved',
  omen: 'none',
  itemClass: 'auto',
  showTags: true,
};

/** What the scan read about the item; every field may be missing. */
export interface ItemRead {
  /** Item category such as "Body Armour", or null when unknown. */
  category: string | null;
  /** Pool item classes of the category, such as ["Body Armours"]; empty when unknown. */
  classes: string[];
  /** Defence tag such as "dex_int_armour", or "" when none was read. */
  defence: string;
  itemLevel: number | null;
  /** The base type name, when it was found in the game data. */
  baseName: string | null;
  /** The pool base id, when the base was found. */
  baseId: string | null;
}

/** The text the scan read: one line of mod text per revealed choice and the item. */
export interface ScanRead {
  at: number;
  choices: string[];
  item: ItemRead;
  /** The item tooltip text, for the mods the item already has. */
  itemText: string;
}

export type ScanStatus = 'idle' | 'scanning' | 'ok' | 'not-found' | 'no-game' | 'error';

export interface ChoiceView {
  /** The text read from the screen. */
  read: string;
  matched: boolean;
  /** Mod text with its ranges, such as "(41-59)% increased Damage". */
  text: string;
  side: 'prefix' | 'suffix' | '';
  /** Tier number, 1 is best; null when unknown. */
  tier: number | null;
  /** How many tiers the family has on this item. */
  tiers: number | null;
  level: number;
  /** Spawn weight in its pool, or null when the mod cannot roll with these options. */
  weight: number | null;
  /** Share of the weight of its pool in percent. */
  share: number | null;
  /** True for a mod only a desecration can add. */
  exclusive: boolean;
  family: Omen;
  tags: string[];
  /** Match confidence from 0 to 1. */
  score: number;
}

export interface ScanView {
  status: ScanStatus;
  message: string;
  at: number | null;
  item: ItemRead | null;
  /** The item type the lookup used, for display, and where it came from. */
  itemLabel: string | null;
  classSource: 'screen' | 'setting' | 'mods' | 'none';
  /** The defence tag the lookup used: read from the tooltip or taken from the revealed mods; '' when unknown. */
  defence: string;
  bonePart: BonePart | null;
  choices: ChoiceView[];
  warning: string | null;
  bone: Bone;
  omen: Omen;
}

export interface CandidateView {
  id: string;
  text: string;
  side: 'prefix' | 'suffix' | '';
  tier: number | null;
  level: number;
  weight: number;
  share: number;
  exclusive: boolean;
  family: Omen;
  tags: string[];
}

export interface PoolView {
  itemLabel: string | null;
  candidates: CandidateView[];
  ordinaryTotal: number;
  exclusiveTotal: number;
  warning: string | null;
}
