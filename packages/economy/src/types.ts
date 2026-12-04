export type CurrencyUnit = 'divine' | 'exalted' | 'chaos';

export interface PriceEntry {
  /** poe.ninja id, such as "divine" or a unique's numeric id. */
  id: string;
  name: string;
  baseType: string | null;
  category: string;
  /** The poe.ninja overview the entry came from, such as "Currency" or "UniqueArmours". */
  group: string;
  /** Key of the exchange item's price history; null for listed items, which key on `id`. */
  detailsId: string | null;
  /** Price in divine orbs. */
  value: number;
  /** Trade volume over the last day, in divine orbs, for exchange items. */
  volume: number | null;
  listings: number | null;
  /** Percent change over the sparkline window. */
  change: number | null;
  /** Daily percent changes, oldest first; null where there was no data. */
  sparkline: Array<number | null>;
  icon: string | null;
  corrupted: boolean;
}

/** A unique as poe.ninja lists it: base, requirements and mod lines with their value ranges, in game markup. */
export interface UniqueDetail {
  name: string;
  baseType: string;
  /** The other bases the unique comes on, such as the gems of a jewel that has several. */
  otherBases: string[];
  levelRequired: number | null;
  flavourText: string | null;
  implicits: UniqueModLine[];
  explicits: UniqueModLine[];
  /** Skills the item grants, such as "Level (18-20) Soaring Midnight". */
  skills: UniqueModLine[];
  /** A charm's effect while it is active. */
  utility: UniqueModLine[];
  /** Lines such as "[Armour]: (76-95)". */
  properties: string[];
  /** Lines such as "Level: 65" or "[Strength|Str]: 32". */
  requirements: string[];
  limitedTo: number | null;
  radius: string | null;
}

export interface UniqueModLine {
  text: string;
  /** Not on every copy: the unique rolls only some of its optional lines. */
  optional: boolean;
}

export interface EconomySnapshot {
  league: string;
  fetchedAt: number;
  /** Exalted and chaos orbs per divine orb. */
  rates: { exalted: number; chaos: number };
  entries: PriceEntry[];
  /** Categories that failed to load, so the UI can say which prices are missing. */
  failed: string[];
  /** Divine orbs per primary unit of each group, to convert its history. */
  factors?: Record<string, number>;
  /** The uniques of the stash overviews with their mods; missing in snapshots cached by older versions. */
  uniques?: UniqueDetail[];
}

/** One day of an item's price, in divine orbs; `day` counts UTC days since 1970. */
export interface PricePoint {
  day: number;
  value: number;
}

export interface League {
  id: string;
  text: string;
  hardcore: boolean;
  standard: boolean;
}
