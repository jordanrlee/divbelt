import type { ModKind, Rarity } from '@divbelt/item-parser';

/** One tier of a mod family that can roll on the base. */
export interface TierRow {
  /** 1 is the best tier on this base. */
  tier: number;
  name: string;
  /** Item level the tier needs. */
  level: number;
  /** The roll range, such as "65-74" or "1-3 to 5-7". */
  range: string;
  /** The item has this tier. */
  current: boolean;
  /** False when the item level is too low for this tier; null without an item level. */
  reachable: boolean | null;
}

/** One mod line, or one mod family that a base can roll. */
export interface ModRow {
  text: string;
  kind: ModKind;
  affix: 'prefix' | 'suffix' | null;
  /** The affix name, such as "Healthy". */
  name: string | null;
  tier: number | null;
  range: string | null;
  /** Share of the roll range the values reached, 0 to 1. */
  share: number | null;
  tiers: TierRow[];
  /** Lines of one hybrid affix share a group number. */
  group: number | null;
}

export interface Fact {
  label: string;
  value: string;
  /** Takes the whole row, for values too long for half of it. */
  wide?: boolean;
}

export interface BaseFacts {
  itemClass: string;
  dropLevel: number;
  size: string;
  requirements: string | null;
  properties: Fact[];
  implicits: string[];
  description: string | null;
}

/** One line of a unique as the game lists it, with its value ranges. */
export interface UniqueLine {
  text: string;
  kind: 'implicit' | 'explicit' | 'skill';
  /** Not on every copy: the unique rolls only some of its optional lines. */
  optional: boolean;
  /** The line goes on with the mod of the line above, as the game wraps it. */
  continued: boolean;
}

export interface UniqueFacts {
  lines: UniqueLine[];
  /** The flavour text, one entry per printed line. */
  flavour: string[];
  /** Why the lines are missing, when they are. */
  missing: string | null;
}

/** A currency that corrupts the item or changes it once corrupted, with the game's own description. */
export interface CorruptionSource {
  name: string;
  /** The description as the game prints it, one line per printed line. */
  text: string;
}

export interface CorruptionFacts {
  sources: CorruptionSource[];
  /** Enchantments a Vaal Orb can add to this base, with their value ranges. */
  enchants: string[];
}

export interface InfoResult {
  /** Increases with every capture, so panels can tell results apart. */
  id: number;
  state: 'loading' | 'done' | 'error';
  error: string | null;
  source: 'item' | 'base' | 'unique';
  name: string | null;
  baseType: string;
  rarity: Rarity;
  itemClass: string | null;
  itemLevel: number | null;
  corrupted: boolean;
  /** Item art as a data URL. */
  icon: string | null;
  base: BaseFacts | null;
  /** The item's mod lines. */
  mods: ModRow[];
  /** For a base lookup: the mod families the base can roll. */
  pool: ModRow[];
  /** For a unique lookup: its lines and flavour text. */
  unique: UniqueFacts | null;
  /** For a lookup: how the item can be corrupted; null when the base is unknown. */
  corruption: CorruptionFacts | null;
}

export interface SearchHit {
  kind: 'base' | 'unique';
  name: string;
  itemClass: string;
}

export interface DisplayOptions {
  showBaseFacts: boolean;
  showTierTables: boolean;
  showRollShare: boolean;
}

export const DEFAULT_DISPLAY: DisplayOptions = {
  showBaseFacts: true,
  showTierTables: true,
  showRollShare: true,
};
