import type { CurrencyUnit } from '@divbelt/economy';
import type { ItemKind, ModKind, Rarity } from '@divbelt/item-parser';
import type { Estimate, SearchSpec } from '@divbelt/trade';

export interface CheckedItem {
  name: string | null;
  baseType: string;
  rarity: Rarity;
  kind: ItemKind;
  itemLevel: number | null;
  corrupted: boolean;
  stack: number | null;
  mods: Array<{ text: string; kind: ModKind }>;
}

export interface ListingRow {
  amount: number;
  currency: string;
  divine: number | null;
  indexed: string | null;
}

export interface PriceResult {
  /** Increases with every check, so the panel can tell results apart. */
  id: number;
  state: 'loading' | 'done' | 'error';
  error: string | null;
  item: CheckedItem | null;
  league: string;
  unit: CurrencyUnit | 'auto';
  rates: { exalted: number; chaos: number };
  /** Exchange and unique prices from poe.ninja. */
  ninja: {
    value: number;
    change: number | null;
    sparkline: Array<number | null>;
    listings: number | null;
  } | null;
  /** Live listings from the trade site. */
  trade: { total: number; url: string; listings: ListingRow[]; estimate: Estimate | null } | null;
  /** The editable search; null for items priced only by poe.ninja. */
  spec: SearchSpec | null;
  checkedAt: number;
}

export interface RatesInfo {
  league: string;
  rates: { exalted: number; chaos: number };
  fetchedAt: number;
}
