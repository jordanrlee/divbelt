export type ItemKind =
  | 'weapon'
  | 'armour'
  | 'jewellery'
  | 'jewel'
  | 'flask'
  | 'charm'
  | 'gem'
  | 'currency'
  | 'socketable'
  | 'waystone'
  | 'tablet'
  | 'relic'
  | 'fragment'
  | 'other';

export type Rarity = 'normal' | 'magic' | 'rare' | 'unique' | 'currency' | 'gem' | 'quest' | 'other';

export type ModKind =
  'implicit' | 'explicit' | 'rune' | 'enchant' | 'desecrated' | 'fractured' | 'crafted' | 'unique';

export interface Affix {
  type: 'prefix' | 'suffix';
  name: string | null;
  tier: number | null;
  tags: string[];
}

export interface ParsedMod {
  /** Display text with roll ranges, markup and kind markers removed. */
  text: string;
  /** The text with each number replaced by "#", for stat matching. */
  template: string;
  kind: ModKind;
  values: number[];
  /** Roll range per value, when the advanced copy shows it. */
  ranges?: Array<[number, number]>;
  affix?: Affix;
  /** Lines of one hybrid affix share a group number. */
  group?: number;
  /** The game marks the line as unmet or reduced, such as a mod that no longer applies. */
  inactive?: boolean;
}

export interface Requirements {
  level?: number;
  str?: number;
  dex?: number;
  int?: number;
}

export interface DamageRange {
  min: number;
  max: number;
}

export interface ItemProperties {
  quality?: number;
  armour?: number;
  evasion?: number;
  energyShield?: number;
  blockChance?: number;
  spirit?: number;
  physicalDamage?: DamageRange;
  elementalDamage?: DamageRange[];
  chaosDamage?: DamageRange;
  critChance?: number;
  attacksPerSecond?: number;
  reloadTime?: number;
  waystoneTier?: number;
  /** Flask and charm charges. */
  charges?: { perUse: number; max: number; current?: number };
  /** Flask recovery or charm duration, in seconds. */
  durationSeconds?: number;
  recovers?: { amount: number; resource: string };
  /** Charm triggers and grants shown with the charges. */
  effects?: string[];
  gemTags?: string[];
  /** Any other "Name: value" property, keyed by its label. */
  other: Record<string, string>;
  /** Labels the game marks as changed by mods. */
  augmented: string[];
}

export interface Item {
  itemClass: string;
  rarity: Rarity;
  kind: ItemKind;
  /** Unique or rare name; null for items that only show a base. */
  name: string | null;
  /** Base type, or the full magic name when the base cannot be split off without game data. */
  baseType: string;
  itemLevel?: number;
  gemLevel?: number;
  stack?: { size: number; max: number };
  sockets?: { count: number; text: string };
  /** What a rune, soul core or talisman does in each kind of item. */
  socketEffects?: Array<{ target: string; text: string }>;
  usesRemaining?: number;
  requirements: Requirements;
  properties: ItemProperties;
  mods: ParsedMod[];
  corrupted: boolean;
  mirrored: boolean;
  unidentified: boolean;
  unmodifiable: boolean;
  sanctified: boolean;
  /** The text came from the advanced copy (Ctrl+Alt+C) with affix headers. */
  advanced: boolean;
  note?: string;
  /** Plain text the parser did not use, such as flavour text or usage hints. */
  description: string[];
}

export class ItemParseError extends Error {}
