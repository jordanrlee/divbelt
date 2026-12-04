import type { CurrencyUnit } from '@divbelt/economy';

export type Rates = { exalted: number; chaos: number };

export type SortKey = 'value' | 'change' | 'volume' | 'name';

export type RangeKey = '7' | '30' | '90' | 'all';

/** One priced thing as the UI shows it; `key` is stable across refreshes. */
export interface PriceRow {
  key: string;
  name: string;
  baseType: string | null;
  group: string;
  /** Price in divine orbs. */
  value: number;
  change: number | null;
  sparkline: Array<number | null>;
  /** Exchange volume over a day in divine orbs, or null for listed items. */
  volume: number | null;
  listings: number | null;
  icon: string | null;
}

export interface GroupInfo {
  key: string;
  label: string;
  count: number;
}

export interface ViewPrefs {
  group: string;
  sort: SortKey;
  range: RangeKey;
}

export const DEFAULT_VIEW: ViewPrefs = { group: 'Currency', sort: 'value', range: '7' };

/** What every view needs first: the league, the freshness of the prices and the groups. */
export interface Overview {
  league: string;
  unit: CurrencyUnit | 'auto';
  /** Null when no prices could be loaded at all. */
  fetchedAt: number | null;
  stale: boolean;
  loading: boolean;
  /** Plain text for the user when the last load failed. */
  error: string | null;
  failed: string[];
  rates: Rates;
  groups: GroupInfo[];
  view: ViewPrefs;
}

export interface ListQuery {
  group: string;
  search: string;
  sort: SortKey;
  limit?: number;
}

export interface ListResult {
  rows: PriceRow[];
  /** Matches before the limit. */
  total: number;
}

export interface HistoryPoint {
  /** Days since 1970-01-01 UTC. */
  day: number;
  /** Price in divine orbs. */
  value: number;
}

export interface Detail {
  row: PriceRow;
  points: HistoryPoint[];
}

export interface TotalsLine {
  key: string;
  name: string;
  qty: number;
}

export interface TotalsRow extends TotalsLine {
  icon: string | null;
  /** Divine value of one, or null when the item has no price now. */
  each: number | null;
  total: number | null;
}

export interface TotalsView {
  rows: TotalsRow[];
  /** Sum in divine orbs of every priced row. */
  total: number;
  unpriced: number;
}

export interface CurrencyOption {
  key: string;
  name: string;
  value: number;
}

export interface EconomySettings {
  unit: CurrencyUnit | 'auto' | 'app';
  minListings: number;
  recordHistory: boolean;
  historyDays: number;
}

export const DEFAULT_SETTINGS: EconomySettings = {
  unit: 'app',
  minListings: 5,
  recordHistory: true,
  historyDays: 90,
};

export const MAX_TOTALS = 200;
export const MAX_QTY = 10_000_000;
export const LIST_LIMIT = 200;
