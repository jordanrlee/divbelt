import type { PriceIndex } from '@divbelt/economy';
import { ItemParseError, parseItem, type Item } from '@divbelt/item-parser';
import { isExchangeItem } from '@divbelt/trade';
import { clampCount, stackKey } from '../shared/scan';
import type { ScanItem } from '../shared/types';

/** Exchange items and waystones price by base; uniques by name and base; the rest stay unpriced. */
export function priceOf(
  it: Pick<ScanItem, 'name' | 'baseType' | 'rarity' | 'kind' | 'corrupted'>,
  index: PriceIndex,
): number | null {
  let value: number | undefined;
  if (it.rarity === 'unique') {
    if (!it.name) return null;
    value = index.find(it.name, { baseType: it.baseType, corrupted: it.corrupted })?.value;
  } else if (isExchangeItem(it) || it.kind === 'waystone') {
    value = index.find(it.baseType)?.value;
  }
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : null;
}

/** Stacks and exchange items merge with their kind; other items each keep their own row. */
export const isStackable = (item: Item): boolean => item.stack !== undefined || isExchangeItem(item);

/** Turns one item text into a scan row, or an error message. */
export function rowFromText(
  text: string,
  opts: { id: string; now: number; merge: boolean; prices: PriceIndex | null },
): { row: ScanItem } | { error: string } {
  let item: Item;
  try {
    item = parseItem(text);
  } catch (err) {
    return { error: err instanceof ItemParseError ? 'That is not an item.' : String(err) };
  }
  const base = {
    name: item.name,
    baseType: item.baseType,
    rarity: item.rarity,
    kind: item.kind,
    corrupted: item.corrupted,
  };
  return {
    row: {
      id: opts.id,
      key: opts.merge && isStackable(item) ? stackKey(base) : opts.id,
      ...base,
      count: clampCount(item.stack?.size ?? 1),
      unit: opts.prices ? priceOf(base, opts.prices) : null,
      addedAt: opts.now,
    },
  };
}
