import type { CurrencyUnit } from '@divbelt/economy';
import type { TreeWindow } from '@divbelt/tree';

/** A distilled emotion that instils amulets, read from the RePoE base items. */
export interface Emotion {
  /** Stable key from the game item id; never shown to the user. */
  key: string;
  /** Full item name, such as "Diluted Liquid Ire". */
  name: string;
  /** Short name, such as "Ire". */
  short: string;
  /** Family the emotion belongs to; the reforging bench upgrades only inside the "regular" family. */
  family: 'regular' | 'potent' | 'other';
  /** Rank inside the family, lowest first. */
  rank: number;
  /** Game art path for the icon. */
  art: string | null;
}

/** A notable passive an amulet can be instilled with. */
export interface Notable {
  /** Passive node hash; stable across game versions. */
  hash: number;
  name: string;
  /** Stat lines in game wording. */
  lines: string[];
}

/** The game facts the tool needs, built from RePoE and cached between sessions. */
export interface GameSnapshot {
  version: string | null;
  builtAt: number;
  emotions: Emotion[];
  notables: Notable[];
}

/** A recipe the user entered: three emotions give one notable. */
export interface Recipe {
  id: string;
  /** Notable node hash. */
  notable: number;
  /** Notable name when saved, shown if the node leaves the game data. */
  name: string;
  /** Three emotion keys, sorted by family and rank. */
  emotions: string[];
}

export type Owned = Record<string, number>;

export type RecipeStatus = 'ready' | 'upgrade' | 'missing';

export interface PriceText {
  amount: string;
  unit: CurrencyUnit;
  /** Exact value for tooltips. */
  value: number;
}

export interface EmotionView extends Emotion {
  owned: number;
  /** Icon as a data URL, or null while unknown. */
  icon: string | null;
  price: PriceText | null;
}

export interface RecipeView {
  id: string;
  notable: number;
  name: string;
  lines: string[];
  emotions: string[];
  status: RecipeStatus;
  /** Emotions to get, per key, when the status is "missing". */
  missing: Array<{ key: string; count: number }>;
  /** Bench upgrades the recipe needs when the status is "upgrade". */
  upgrades: number;
  /** Buy price of all three emotions; null when any price is unknown. */
  cost: PriceText | null;
  /** Buy price of the missing emotions; null when nothing is missing or a price is unknown. */
  missingCost: PriceText | null;
  /** The notable is no longer in the game data. */
  stale: boolean;
  /** The active build's amulet allocates this notable. */
  onBuild: boolean;
}

export interface PricesInfo {
  league: string | null;
  fetchedAt: number | null;
  /** Why prices are missing, or null. */
  problem: string | null;
}

export interface InstillingState {
  /** Why game data is missing, or null. */
  problem: string | null;
  loading: boolean;
  version: string | null;
  emotions: EmotionView[];
  recipes: RecipeView[];
  prices: PricesInfo;
  useBench: boolean;
  /** Total buy value of the owned emotions; null when no price is known. */
  ownedValue: PriceText | null;
  /** Notables the active build's items allocate; empty without a build. */
  buildAnointments: string[];
}

export interface Settings {
  useBench: boolean;
}

export const DEFAULT_SETTINGS: Settings = { useBench: true };

/** Highest count one emotion can hold. */
export const OWNED_MAX = 99_999;
/** Most recipes the user can keep. */
export const RECIPES_MAX = 2_000;

/** One emotion of a notable's recipe with its price. */
export interface RecipePart {
  /** Emotion key, or null when the game data does not list the emotion. */
  key: string | null;
  name: string;
  icon: string | null;
  price: PriceText | null;
}

/** A notable the finder found, with how to instil it and what that costs. */
export interface NotableHit {
  hash: number;
  name: string;
  lines: string[];
  /** The three emotions that instil it; null when amulets cannot be instilled with it. */
  recipe: RecipePart[] | null;
  /** Price of all three emotions; null when any price is unknown or there is no recipe. */
  total: PriceText | null;
  /** The active build's amulet allocates this notable. */
  onBuild: boolean;
}

export interface FinderResult {
  /** Why the finder cannot search, or null. */
  problem: string | null;
  loading: boolean;
  hits: NotableHit[];
}

/** Where the active build stands relative to a notable on the tree. */
export type BuildReach =
  | { kind: 'none' }
  | { kind: 'allocated'; build: string }
  | { kind: 'path'; build: string; points: number }
  | { kind: 'unreachable'; build: string };

/** A notable's place on the passive tree. */
export interface NotablePlace {
  view: TreeWindow;
  reach: BuildReach;
}
