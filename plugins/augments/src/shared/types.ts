import type { CurrencyUnit } from '@divbelt/economy';
import type { Rarity } from '@divbelt/item-parser';

export type Family = 'rune' | 'soul-core' | 'idol' | 'other';

/** What an augment grants in one kind of item. */
export interface AugmentEffect {
  /** Game category key, such as "Martial Weapon"; never shown to the user. */
  category: string;
  /** Where the effect applies in game wording, such as "Martial Weapon" or "Body Armours". */
  target: string;
  /** Item class names the game lists for the effect, such as "Body Armours"; empty for group targets. */
  classes: string[];
  lines: string[];
  /** Extra lines the game shows as bonded. */
  bonded: string[];
}

/** How many of an augment, or of its group, one item can hold. */
export interface Limit {
  max: number;
  /** Shared group key, such as "Ancient"; null when the limit is per augment. */
  group: string | null;
  /** Group name in game wording; null when the limit is per augment. */
  label: string | null;
}

/** A socketable item: rune, soul core, idol or another augment. */
export interface Augment {
  /** Stable key from the game item id; never shown to the user. */
  key: string;
  name: string;
  family: Family;
  /** Kind name in game wording, such as "Soul Core". */
  kind: string;
  /** Required character level, or null when the game sets none. */
  level: number | null;
  limit: Limit | null;
  /** Game art path for the icon. */
  art: string | null;
  effects: AugmentEffect[];
}

/** The augment facts, built from RePoE and cached between sessions. */
export interface Catalog {
  version: string | null;
  builtAt: number;
  /** Shape version of the cached file; a mismatch rebuilds it. */
  schema: number;
  augments: Augment[];
}

export const CATALOG_SCHEMA = 1;

/** The item a plan was started from, as far as the tool keeps it. */
export interface PlanItem {
  name: string | null;
  baseType: string;
  rarity: Rarity;
  /** Socketed effect lines the item showed. */
  socketLines: string[];
  /** Socketed lines no single augment explains. */
  unknownLines: number;
}

/** The socket plan for one item. */
export interface Plan {
  /** Slot id, see SLOTS. */
  slot: string;
  /** Augment key per socket, or null for an empty socket. */
  sockets: Array<string | null>;
  item: PlanItem | null;
  /** Augment keys picked for side by side comparison. */
  compare: string[];
}

export interface PriceText {
  amount: string;
  unit: CurrencyUnit;
  /** Exact value for tooltips. */
  value: number;
}

/** One effect line with the stat shape the stat filter groups it by. */
export interface StatLine {
  text: string;
  /** Lower-case template with numbers as "#"; the stat filter key. */
  shape: string;
  /** Display template, such as "#% increased Physical Damage". */
  label: string;
  /** First number of the line, for sorting by size; null when the line has none. */
  value: number | null;
}

/** An augment as it acts in the plan's slot. */
export interface AugmentView {
  key: string;
  name: string;
  family: Family;
  kind: string;
  level: number | null;
  /** Limit in plain words, such as "1 per item"; null when unlimited. */
  limit: string | null;
  lines: StatLine[];
  bonded: StatLine[];
  icon: string | null;
  price: PriceText | null;
}

export interface Totals {
  lines: string[];
  bonded: string[];
  /** Price of every filled socket; null when no socket has a price. */
  cost: PriceText | null;
  /** Filled sockets whose price is unknown. */
  unpriced: number;
  filled: number;
}

export interface PricesInfo {
  league: string | null;
  fetchedAt: number | null;
  problem: string | null;
}

export type SortKey = 'level' | 'name' | 'price';

export interface Settings {
  showBonded: boolean;
  sort: SortKey;
  /** Hides augments that need a higher character level. */
  maxLevel: number;
}

export const DEFAULT_SETTINGS: Settings = { showBonded: true, sort: 'level', maxLevel: 100 };

export interface AugmentsState {
  /** Why game data is missing, or null. */
  problem: string | null;
  loading: boolean;
  version: string | null;
  plan: Plan;
  /** Augments that fit the plan's slot, after the level setting. */
  augments: AugmentView[];
  /** The augment in each socket, or null. */
  sockets: Array<AugmentView | null>;
  /** Picked augments for comparison, in pick order. */
  compare: AugmentView[];
  totals: Totals;
  /** Limits the plan breaks, in plain words. */
  warnings: string[];
  /** The result of the last action when it needs words, such as a refused socket; null when quiet. */
  notice: string | null;
  /** An augment name to search for after a copied augment; seq grows with each request. */
  lookup: { name: string; seq: number } | null;
  prices: PricesInfo;
  settings: Settings;
}

export const MAX_SOCKETS = 6;
export const MAX_COMPARE = 4;
