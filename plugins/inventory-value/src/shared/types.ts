import type { CurrencyUnit } from '@divbelt/economy';
import type { ItemKind, Rarity } from '@divbelt/item-parser';

/** One row of the scan: an item, or merged stacks of the same currency-like item. */
export interface ScanItem {
  id: string;
  /** Rows with the same key merge; a key equal to the id never merges. */
  key: string;
  name: string | null;
  baseType: string;
  rarity: Rarity;
  kind: ItemKind;
  corrupted: boolean;
  /** Stack size, or the sum of merged stacks. */
  count: number;
  /** Value of one unit in divine orbs; null when no price is known. */
  unit: number | null;
  /** Time the row was added or last grew. */
  addedAt: number;
}

export type Rates = { exalted: number; chaos: number };

/** The result of the last add, for the panel and page status line. */
export interface LastAdd {
  at: number;
  ok: boolean;
  message: string;
}

/** What the panel and the page show of the current scan. */
export interface ScanView {
  /** Newest first. */
  items: ScanItem[];
  /** Divine orbs. */
  total: number;
  /** Units over all rows. */
  count: number;
  /** Rows without a price. */
  unpriced: number;
  league: string;
  unit: CurrencyUnit | 'auto';
  rates: Rates;
  prices: { fetchedAt: number | null; stale: boolean; error: string | null };
  last: LastAdd | null;
}

export interface SnapshotSummary {
  id: string;
  takenAt: number;
  league: string;
  /** Divine orbs. */
  total: number;
  rows: number;
  count: number;
  unpriced: number;
  rates: Rates;
}

export interface Snapshot extends SnapshotSummary {
  items: ScanItem[];
}

export interface InventorySettings {
  mergeStacks: boolean;
  openOnAdd: boolean;
  panelItems: number;
}

export const DEFAULT_SETTINGS: InventorySettings = { mergeStacks: true, openOnAdd: true, panelItems: 5 };

/** The largest stack count a row accepts. */
export const MAX_COUNT = 1_000_000;

/** One worn item, tree jewel or stack of socketed runes of the active build, with its price. */
export interface GearRow {
  id: string;
  /** Where it sits, such as "Body armour", "Jewel" or "Socketed". */
  label: string;
  name: string | null;
  baseType: string;
  rarity: Rarity;
  kind: ItemKind;
  corrupted: boolean;
  count: number;
  /** Value of one in divine orbs; null when no price is known. */
  unit: number | null;
  /** Why there is no price; null when priced. */
  note: string | null;
}

/** The active build's gear as the page values it. */
export interface BuildGearView {
  /** Null without an active build. */
  build: { title: string; source: string; league: string | null } | null;
  rows: GearRow[];
  /** Divine orbs. */
  total: number;
  priced: number;
  /** True when this import's gear is already in the scan. */
  inScan: boolean;
}

/** One stash tab the user can add from their GGG account. */
export interface StashTab {
  id: string;
  /** The folder the tab sits in, or null. */
  parent: string | null;
  name: string;
  type: string;
}

/** The GGG account side of the page: whether sign-in works, who is signed in, and the tabs. */
export interface StashView {
  available: boolean;
  signedIn: boolean;
  account: string | null;
  league: string;
  tabs: StashTab[];
  error: string | null;
}
