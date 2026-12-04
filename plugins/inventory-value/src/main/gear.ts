import { equipmentSlots, slotLabel, type BuildItem, type BuildSnapshot, type SlotId } from '@divbelt/build';
import type { PriceIndex } from '@divbelt/economy';
import type { ItemKind, Rarity } from '@divbelt/item-parser';
import { stackKey } from '../shared/scan';
import type { GearRow, ScanItem } from '../shared/types';

const RARITY: Record<BuildItem['rarity'], Rarity> = {
  Normal: 'normal',
  Magic: 'magic',
  Rare: 'rare',
  Unique: 'unique',
  Relic: 'unique',
  Unknown: 'normal',
};

function kindOf(slot: SlotId): ItemKind {
  if (/^weapon/.test(slot)) return 'weapon';
  if (/^flask/.test(slot)) return 'flask';
  if (/^charm/.test(slot)) return 'charm';
  if (slot === 'amulet' || slot === 'belt' || /^ring/.test(slot)) return 'jewellery';
  return 'armour';
}

const positive = (v: number | undefined): number | null =>
  v !== undefined && Number.isFinite(v) && v > 0 ? v : null;

/** A unique's price by name and base; other items have no market price by name. */
function itemPrice(it: BuildItem, index: PriceIndex | null): number | null {
  if (!index || RARITY[it.rarity] !== 'unique' || !it.name) return null;
  return positive(index.find(it.name, { baseType: it.base, corrupted: it.corrupted })?.value);
}

/** Why a row has no price, in a few words. */
function reason(rarity: Rarity, index: PriceIndex | null): string | null {
  if (!index) return 'Prices are not loaded';
  return rarity === 'unique' ? 'Not listed on poe.ninja' : 'Rare and magic items have no market price';
}

/** The worn items, tree jewels and socketed runes of a build, priced with poe.ninja. */
export function gearRows(b: BuildSnapshot, index: PriceIndex | null): GearRow[] {
  const rows: GearRow[] = [];
  const add = (id: string, label: string, it: BuildItem, kind: ItemKind) => {
    const rarity = RARITY[it.rarity] ?? 'normal';
    const unit = itemPrice(it, index);
    rows.push({
      id,
      label,
      name: it.name || null,
      baseType: it.base,
      rarity,
      kind,
      corrupted: it.corrupted,
      count: 1,
      unit,
      note: unit === null ? reason(rarity, index) : null,
    });
  };
  for (const slot of equipmentSlots(b)) {
    const it = b.equipment[slot];
    if (it) add(slot, slotLabel(slot), it, kindOf(slot));
  }
  (b.jewels ?? []).forEach((j, i) => add(`jewel${i + 1}`, 'Jewel', j.item, 'jewel'));
  const runes = new Map<string, number>();
  for (const slot of equipmentSlots(b))
    for (const name of b.equipment[slot]?.socketed ?? []) runes.set(name, (runes.get(name) ?? 0) + 1);
  for (const [name, count] of runes) {
    const unit = index ? positive(index.find(name)?.value) : null;
    rows.push({
      id: `socketed:${name}`,
      label: 'Socketed',
      name: null,
      baseType: name,
      rarity: 'currency',
      kind: 'socketable',
      corrupted: false,
      count,
      unit,
      note: unit === null ? (index ? 'Not listed on poe.ninja' : 'Prices are not loaded') : null,
    });
  }
  return rows;
}

/** The id prefix of the scan rows added from one import of a build. */
export const buildRowPrefix = (b: Pick<BuildSnapshot, 'importedAt'>): string => `build-${b.importedAt}-`;

/** The rows as scan items; socketed runes merge with the same runes already in the scan. */
export const scanItemsOf = (b: BuildSnapshot, rows: GearRow[], now: number): ScanItem[] =>
  rows.map((r, i) => {
    const id = `${buildRowPrefix(b)}${i}`;
    const base = {
      name: r.name,
      baseType: r.baseType,
      rarity: r.rarity,
      kind: r.kind,
      corrupted: r.corrupted,
    };
    return {
      id,
      key: r.kind === 'socketable' ? stackKey(base) : id,
      ...base,
      count: r.count,
      unit: r.unit,
      addedAt: now,
    };
  });
