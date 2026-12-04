/** Exalted and chaos orbs per divine orb. */
export interface Rates {
  exalted: number;
  chaos: number;
}

/** One market an item trades in: the item against one currency. */
export interface Pair {
  /** The currency id, such as "divine", "exalted" or "chaos". */
  currency: string;
  /** Units of the currency per one item. */
  rate: number;
  /** Value traded over the last day, in divine orbs. */
  volume: number;
}

/** A pair with its rate turned into divine orbs per item through the core rates. */
export interface PairValue extends Pair {
  value: number;
}

/** The best buy and sell market of an item. */
export interface Flip {
  buy: PairValue;
  sell: PairValue;
  /** Sell value over buy value, minus one; before costs. */
  gross: number;
  /** The round trip result as a fraction of the stake, after three trades at the cost per trade. */
  net: number;
  /** The smaller daily volume of the two markets, in divine orbs. */
  volume: number;
  /** True when the spread is too wide for a real market; the two rates likely come from different times. */
  suspect: boolean;
}

export interface RoundTrip {
  /** The stake, in the buy currency. */
  amount: number;
  items: number;
  /** What selling the items brings, in the sell currency. */
  proceeds: number;
  /** The proceeds turned back into the buy currency. */
  back: number;
  profit: number;
  /** Profit over the stake. */
  ratio: number;
}

export type Liquidity = 'high' | 'medium' | 'low' | 'thin';

export type SortKey = 'score' | 'spread' | 'volume' | 'trend' | 'name';

/** The least liquidity a row needs to show. */
export type MinLiquidity = 'any' | 'low' | 'medium';

/** One exchange item in the opportunity list. */
export interface Opportunity {
  /** "<category>:<id>". */
  key: string;
  category: string;
  name: string;
  icon: string | null;
  detailsId: string | null;
  /** Price in divine orbs from the busiest market. */
  value: number;
  /** Daily volume of the busiest market, in divine orbs. */
  volume: number;
  /** Percent change over seven days. */
  change: number | null;
  sparkline: Array<number | null>;
  /** The best flip once the pairs are known; null before. */
  flip: Flip | null;
  /** True once the item's pairs were loaded, with or without a flip. */
  checked: boolean;
  liquidity: Liquidity;
  /** 0 to 100, from the daily volume. */
  liquidityScore: number;
  score: number;
  watched: boolean;
}

export interface ListQuery {
  category: string;
  search: string;
  minVolume: number;
  /** Net spread in percent a row must be above; null shows every row. */
  minSpread: number | null;
  minLiquidity: MinLiquidity;
  sort: SortKey;
}

export interface ListResult {
  rows: Opportunity[];
  total: number;
  /** Rows the list shows whose pairs are not loaded yet. */
  unchecked: number;
}

export interface CategoryOption {
  key: string;
  label: string;
}

export interface FlipSettings {
  categories: string[];
  /** Minutes between updates; poe.ninja updates the exchange about once an hour. */
  refreshMinutes: number;
  /** Daily volume in divine orbs below which a row is hidden. */
  minVolume: number;
  /** Percent lost on each trade: order gaps and slippage. */
  costPct: number;
}

export interface Overview {
  league: string;
  fetchedAt: number | null;
  error: string | null;
  loading: boolean;
  rates: Rates;
  categories: CategoryOption[];
  /** Categories that did not load. */
  failed: string[];
  settings: FlipSettings;
  /** Progress of a pair check the user started; null when none runs. */
  checking: { done: number; total: number } | null;
}

/** One day of one market. */
export interface PairDay {
  day: number;
  rate: number;
  volume: number;
}

export interface PairDetail extends PairValue {
  history: PairDay[];
}

export interface Detail {
  row: Opportunity;
  /** Every market with a current rate, cheapest first. */
  pairs: PairDetail[];
  /** Markets with only history, no current rate. */
  inactive: string[];
  fetchedAt: number;
}

export interface WatchEntry {
  key: string;
  name: string;
  icon: string | null;
  addedAt: number;
  /** Net spread when added; null when it was unknown. */
  addedNet: number | null;
  /** Value in divine orbs when added. */
  addedValue: number;
}

export interface WatchRow extends WatchEntry {
  /** Current value; null when the item is not in the data now. */
  value: number | null;
  net: number | null;
  flip: Flip | null;
  liquidity: Liquidity | null;
  /** Change of the net spread since added, in percent points. */
  netChange: number | null;
  /** Change of the value since added, in percent. */
  valueChange: number | null;
}

export interface WatchView {
  rows: WatchRow[];
  rates: Rates;
  fetchedAt: number | null;
}

export const DEFAULT_SETTINGS: FlipSettings = {
  categories: ['Currency', 'Fragments', 'Runes', 'Essences', 'Omens'],
  refreshMinutes: 60,
  minVolume: 1,
  costPct: 1,
};

export const WATCH_LIMIT = 30;
export const CHECK_LIMIT = 20;
export const LIST_LIMIT = 300;
