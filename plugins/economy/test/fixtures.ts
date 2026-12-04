import type { EconomySnapshot, PriceEntry } from '@divbelt/economy';

export const FETCHED_AT = Date.UTC(2026, 10, 30, 12, 0, 0);

const x = (id: string, name: string, category: string, value: number, extra: Partial<PriceEntry> = {}) => ({
  id,
  name,
  baseType: null,
  category,
  group: category,
  detailsId: null,
  value,
  volume: 10,
  listings: null,
  change: 2,
  sparkline: [1, 1.5, -0.5, 0, 1, 2, 2],
  icon: `https://web.poecdn.com/gen/image/${id}.png`,
  corrupted: false,
  ...extra,
});

const u = (id: string, name: string, baseType: string, value: number, listings: number) => ({
  id,
  name,
  baseType,
  category: 'Body Armour',
  group: 'UniqueArmours',
  detailsId: null,
  value,
  volume: null,
  listings,
  change: -10,
  sparkline: [-2, -4, -6, -8, -9, -10, -10],
  icon: null,
  corrupted: false,
});

/** A small league snapshot: exchange currency, omens, runes and listed uniques. */
export function snapshot(over: Partial<EconomySnapshot> = {}): EconomySnapshot {
  return {
    league: 'Test League',
    fetchedAt: FETCHED_AT,
    rates: { exalted: 540, chaos: 7.5 },
    failed: [],
    entries: [
      x('divine', 'Divine Orb', 'Currency', 1, { volume: 700, change: -0.5 }),
      x('exalted', 'Exalted Orb', 'Currency', 1 / 540, { volume: 66, change: 2.14 }),
      x('chaos', 'Chaos Orb', 'Currency', 1 / 7.5, { volume: 500, change: 0.5 }),
      x('regal', 'Regal Orb', 'Currency', 0.005, {
        volume: 3,
        change: 100,
        sparkline: [50, 80, 70, 80, 75, 96, 100],
      }),
      x('omen-light', 'Omen of Light', 'Omens', 2.5, { volume: 4, change: null, sparkline: [] }),
      x('rune-iron', 'Iron Rune', 'Runes', 0.0004, { volume: 1 }),
      u('572', 'Tabula Rasa', 'Runeforged Garment', 0.2, 120),
      u('900', 'Rare Find', 'Silk Robe', 30, 2),
      u('901', 'Kaom Heart', 'Glorious Plate', 12, 40),
    ],
    ...over,
  };
}
