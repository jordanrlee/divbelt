import type { Rarity } from '@divbelt/item-parser';

export type ProfileIcon =
  | 'auto'
  | 'balanced'
  | 'caster'
  | 'defence_tank'
  | 'dot_ailment'
  | 'elemental_attack'
  | 'minion_spirit'
  | 'physical_attack'
  | 'pob'
  | 'rarity'
  | 'speed_crit'
  | 'custom';

/** One weighted stat: trade stat ids that share a label and a weight. */
export interface StatWeight {
  ids: string[];
  label: string;
  weight: number;
  /** Trade categories or groups the stat counts on, such as "armour.boots" or "accessory"; empty means all. */
  slots?: string[];
}

export interface Profile {
  id: string;
  name: string;
  description: string;
  icon: ProfileIcon;
  /** Ships with the app, so it can be reset to its default weights. */
  builtin: boolean;
  /** Categories and words that make the item-based auto pick choose this profile. */
  autoSlots: string[];
  autoKeywords: string[];
  stats: StatWeight[];
}

/** A choice in the picker: a profile, or the two special choices. */
export interface Choice {
  id: string;
  name: string;
  description: string;
  icon: ProfileIcon;
}

export const AUTO = 'auto';
export const FROM_BUILD = 'build';

export interface ItemSummary {
  name: string | null;
  baseType: string;
  rarity: Rarity;
  category: string;
  categoryLabel: string;
  levelReq: number | null;
}

export interface QueryStat {
  ids: string[];
  label: string;
  weight: number;
  /** The hovered item's value for this stat; null when it does not have it. */
  value: number | null;
}

/** One weighted trade search, as shown before it runs. */
export interface UpgradeQuery {
  choice: string;
  profileName: string;
  /** Why auto or the build picked these weights; null for a plain profile. */
  reason: string | null;
  stats: QueryStat[];
  /** Weighted stats left out to keep the search within the filter limit. */
  dropped: number;
  /** The hovered item's own weighted sum. */
  currentSum: number;
  minimum: number;
  minPercent: number;
  maxLevel: number | null;
  league: string;
  body: Record<string, unknown>;
}

export interface Session {
  /** Increases with every hotkey press. */
  id: number;
  state: 'empty' | 'error' | 'ready' | 'done';
  /** Why there is no item to search for. */
  error: string | null;
  item: ItemSummary | null;
  choice: string;
  query: UpgradeQuery | null;
  /** Why the current choice cannot build a search. */
  queryError: string | null;
  /** Why the browser could not open the search. */
  openError: string | null;
  /** The search opened in the browser. */
  result: { url: string } | null;
}

export interface LastSearch {
  at: number;
  item: ItemSummary;
  query: UpgradeQuery;
  url: string;
}

export interface ProfilesInfo {
  profiles: Profile[];
  /** Every stat the default profiles know, for adding to a profile. */
  catalog: StatWeight[];
}
