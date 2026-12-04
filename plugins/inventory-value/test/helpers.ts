import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BuildItem, BuildSnapshot } from '@divbelt/build';
import { PriceIndex, type EconomySnapshot, type PriceEntry } from '@divbelt/economy';

const root = join(__dirname, '../../..');

export const itemText = (n: string): string =>
  readFileSync(join(root, 'packages/item-parser/test/fixtures', `${n}.txt`), 'utf8');

const entry = (over: Partial<PriceEntry> & { name: string; value: number }): PriceEntry => ({
  id: over.name.toLowerCase(),
  baseType: null,
  category: 'Currency',
  group: 'Currency',
  detailsId: null,
  volume: null,
  listings: 10,
  change: null,
  sparkline: [],
  icon: null,
  corrupted: false,
  ...over,
});

export const snapshot = (over: Partial<EconomySnapshot> = {}): EconomySnapshot => ({
  league: 'Test League',
  fetchedAt: 1_000,
  rates: { exalted: 400, chaos: 20 },
  failed: [],
  entries: [
    entry({ name: 'Divine Orb', value: 1 }),
    entry({ name: 'Shard of Regal Orb', value: 0.001 }),
    entry({ name: 'Omen of Whittling', value: 0.5, category: 'Omens' }),
    entry({ name: 'Greater Desert Rune', value: 0.02, category: 'Runes' }),
    entry({ name: 'Soul Core of Tacati', value: 0.3, category: 'SoulCores' }),
    entry({ name: 'Ancient Crisis Fragment', value: 2, category: 'Fragments' }),
    entry({ name: 'Waystone (Tier 15)', value: 0.01, category: 'Waystones' }),
    entry({
      id: '101',
      name: 'Crown of Thorns',
      baseType: 'Crude Helm',
      value: 0.4,
      category: 'UniqueArmours',
      group: 'UniqueArmours',
      detailsId: null,
      corrupted: true,
    }),
    entry({
      id: '102',
      name: 'Crown of Thorns',
      baseType: 'Crude Helm',
      value: 0.1,
      category: 'UniqueArmours',
      group: 'UniqueArmours',
      detailsId: null,
    }),
    entry({ id: '103', name: 'The Fall of the Axe', baseType: 'Silver Charm', value: 0.05 }),
  ],
  ...over,
});

export const prices = (over: Partial<EconomySnapshot> = {}): PriceIndex => new PriceIndex(snapshot(over));

const gear = (over: Partial<BuildItem>): BuildItem => ({
  rarity: 'Rare',
  name: '',
  base: '',
  itemLevel: null,
  quality: null,
  levelReq: null,
  properties: [],
  implicits: [],
  explicits: [],
  enchants: [],
  runes: [],
  socketed: [],
  corrupted: false,
  raw: '',
  ...over,
});

/** A build with a priced unique, a rare, two runes of one kind, a flask and a jewel. */
export const gearBuild = (): BuildSnapshot => ({
  source: 'pob',
  origin: 'Pasted code',
  character: 'Gearchar',
  league: 'Test League',
  className: 'Warrior',
  ascendancy: 'Titan',
  level: 90,
  stats: {},
  equipment: {
    helmet: gear({
      rarity: 'Unique',
      name: 'Crown of Thorns',
      base: 'Crude Helm',
      corrupted: true,
      socketed: ['Greater Desert Rune'],
    }),
    bodyArmour: gear({ name: 'Doom Shell', base: 'Plate Vest', socketed: ['Greater Desert Rune'] }),
    flask1: gear({ rarity: 'Magic', base: 'Ultimate Life Flask' }),
  },
  jewels: [{ nodeId: 1, item: gear({ name: 'Kraken Breath', base: 'Sapphire' }) }],
  tree: null,
  skills: [],
  notes: '',
  importedAt: 77,
});
