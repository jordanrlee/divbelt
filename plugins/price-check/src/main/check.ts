import type { GameData } from '@divbelt/data';
import { resolveItem } from '@divbelt/data';
import type { PriceIndex } from '@divbelt/economy';
import { ItemParseError, parseItem, type Item } from '@divbelt/item-parser';
import {
  buildSearchSpec,
  estimate,
  isExchangeItem,
  priceListings,
  searchUrl,
  toTradeQuery,
  type SearchOptions,
  type SearchSpec,
  type TradeClient,
} from '@divbelt/trade';
import type { CheckedItem, PriceResult } from '../shared/types';

export interface CheckDeps {
  data(): Promise<GameData>;
  prices(): Promise<PriceIndex>;
  trade: Pick<TradeClient, 'search' | 'fetch'>;
  league(): string;
  unit(): PriceResult['unit'];
  now?: () => number;
}

export function summarize(item: Item): CheckedItem {
  return {
    name: item.name,
    baseType: item.baseType,
    rarity: item.rarity,
    kind: item.kind,
    itemLevel: item.itemLevel ?? null,
    corrupted: item.corrupted,
    stack: item.stack?.size ?? null,
    mods: item.mods.map((m) => ({ text: m.text, kind: m.kind })),
  };
}

export function emptyResult(id: number, league: string, unit: PriceResult['unit'], now: number): PriceResult {
  return {
    id,
    state: 'loading',
    error: null,
    item: null,
    league,
    unit,
    rates: { exalted: 0, chaos: 0 },
    ninja: null,
    trade: null,
    spec: null,
    checkedAt: now,
  };
}

/** Prices one item text: poe.ninja for exchange items and uniques, live listings for the rest. */
export async function checkItem(
  text: string,
  id: number,
  deps: CheckDeps,
  opts: SearchOptions,
  listingCount: number,
): Promise<PriceResult> {
  const now = deps.now ?? Date.now;
  const result = emptyResult(id, deps.league(), deps.unit(), now());
  let item: Item;
  try {
    item = parseItem(text);
  } catch (err) {
    return {
      ...result,
      state: 'error',
      error: err instanceof ItemParseError ? 'That is not an item.' : String(err),
    };
  }
  result.item = summarize(item);
  if (item.unidentified && item.rarity !== 'unique') {
    return {
      ...result,
      state: 'error',
      error: 'Identify the item first. Unidentified items have no mods to price.',
    };
  }
  let prices: PriceIndex | null = null;
  try {
    prices = await deps.prices();
    result.rates = prices.snapshot.rates;
  } catch {
    // listings still work without poe.ninja; prices then show in their own currency
  }
  const exchange = isExchangeItem(item);
  if (prices && (exchange || item.rarity === 'unique')) {
    const entry =
      item.rarity === 'unique'
        ? prices.find(item.name ?? item.baseType, { baseType: item.baseType, corrupted: item.corrupted })
        : prices.find(item.baseType);
    if (entry)
      result.ninja = {
        value: entry.value,
        change: entry.change,
        sparkline: entry.sparkline,
        listings: entry.listings,
      };
  }
  if (exchange) {
    return result.ninja
      ? { ...result, state: 'done' }
      : {
          ...result,
          state: 'error',
          error: prices ? 'poe.ninja has no price for this item.' : 'Prices could not be loaded.',
        };
  }
  try {
    const data = await deps.data();
    result.spec = buildSearchSpec(resolveItem(item, data), opts);
  } catch (err) {
    return {
      ...result,
      state: 'error',
      error: `Game data is missing: ${String(err instanceof Error ? err.message : err)}`,
    };
  }
  return search(result, result.spec, deps, prices, listingCount);
}

/** Runs the trade search for a spec, such as after the user edits filters. */
export async function search(
  base: PriceResult,
  spec: SearchSpec,
  deps: CheckDeps,
  prices: PriceIndex | null,
  listingCount: number,
): Promise<PriceResult> {
  try {
    const league = base.league;
    const res = await deps.trade.search(league, toTradeQuery(spec));
    const listings = res.result.length
      ? await deps.trade.fetch(res.result.slice(0, listingCount), res.id)
      : [];
    const priced = priceListings(listings, (c) => (c === 'divine' ? 1 : (prices?.divineValueOf(c) ?? null)));
    return {
      ...base,
      state: 'done',
      error: null,
      spec,
      trade: {
        total: res.total,
        url: searchUrl(league, res.id),
        listings: priced
          .filter((l) => l.price)
          .map((l) => ({
            amount: l.price!.amount,
            currency: l.price!.currency,
            divine: l.divine,
            indexed: l.indexed,
          })),
        estimate: estimate(priced),
      },
    };
  } catch (err) {
    return {
      ...base,
      spec,
      state: base.ninja ? 'done' : 'error',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
