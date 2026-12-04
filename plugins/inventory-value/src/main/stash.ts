import type { PriceIndex } from '@divbelt/economy';
import type { ItemKind, Rarity } from '@divbelt/item-parser';
import { isExchangeItem } from '@divbelt/trade';
import { clampCount, stackKey } from '../shared/scan';
import type { ScanItem, StashTab } from '../shared/types';
import { priceOf } from './price';

/** One item of the GGG stash API, as far as pricing needs it. */
export interface GggStashItem {
  name?: string;
  typeLine?: string;
  baseType?: string;
  frameType?: number;
  stackSize?: number;
  corrupted?: boolean;
}

interface GggStash {
  id?: string;
  name?: string;
  type?: string;
  children?: GggStash[];
  items?: GggStashItem[];
}

const FRAME_RARITY: Record<number, Rarity> = {
  0: 'normal',
  1: 'magic',
  2: 'rare',
  3: 'unique',
  4: 'gem',
  5: 'currency',
  7: 'quest',
  9: 'unique',
};

/** The kind pricing needs: waystones and currency-like items; other items count as plain items. */
function kindOf(base: string, rarity: Rarity): ItemKind {
  if (/\bWaystone\b/.test(base)) return 'waystone';
  return rarity === 'currency' ? 'currency' : 'other';
}

/** Turns one stash item into a scan row; stackables share a key so equal stacks merge. */
export function rowFromStashItem(
  it: GggStashItem,
  opts: { id: string; now: number; merge: boolean; prices: PriceIndex | null },
): ScanItem | null {
  const baseType = (it.baseType ?? it.typeLine ?? '').trim();
  if (!baseType) return null;
  const rarity = FRAME_RARITY[it.frameType ?? -1] ?? 'other';
  const base = {
    name: rarity === 'unique' || rarity === 'rare' ? it.name?.trim() || null : null,
    baseType,
    rarity,
    kind: kindOf(baseType, rarity),
    corrupted: !!it.corrupted,
  };
  const stackable = it.stackSize !== undefined || isExchangeItem(base);
  return {
    id: opts.id,
    key: opts.merge && stackable ? stackKey(base) : opts.id,
    ...base,
    count: clampCount(it.stackSize ?? 1),
    unit: opts.prices ? priceOf(base, opts.prices) : null,
    addedAt: opts.now,
  };
}

/** The tabs of the stash list, with the tabs inside folders listed under their folder's name. */
export function stashTabs(list: unknown): StashTab[] {
  const stashes = (list as { stashes?: GggStash[] })?.stashes;
  if (!Array.isArray(stashes)) return [];
  const out: StashTab[] = [];
  for (const s of stashes) {
    if (!s.id) continue;
    if (s.children?.length) {
      for (const c of s.children)
        if (c.id)
          out.push({
            id: c.id,
            parent: s.id,
            name: `${s.name ?? 'Folder'} / ${c.name ?? 'Tab'}`,
            type: c.type ?? '',
          });
    } else out.push({ id: s.id, parent: null, name: s.name ?? 'Tab', type: s.type ?? '' });
  }
  return out;
}

/** The items of one stash API reply, from the tab and any tabs nested in it. */
export function stashItems(reply: unknown): GggStashItem[] {
  const stash = (reply as { stash?: GggStash })?.stash;
  if (!stash) return [];
  return [...(stash.items ?? []), ...(stash.children ?? []).flatMap((c) => c.items ?? [])];
}
