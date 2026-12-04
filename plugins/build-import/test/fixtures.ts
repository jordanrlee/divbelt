import type { KvStore } from '@divbelt/storage';

/** A KvStore in memory that keeps values as JSON, like the real one. */
export function memoryStore(): KvStore {
  const m = new Map<string, string>();
  return {
    get: <T>(key: string, fallback: T): T => (m.has(key) ? (JSON.parse(m.get(key)!) as T) : fallback),
    set: (key, value) => void m.set(key, JSON.stringify(value)),
    delete: (key) => void m.delete(key),
    keys: () => [...m.keys()].sort(),
    entries: () => [...m.entries()].map(([k, v]) => [k, JSON.parse(v)] as [string, unknown]),
    clear: () => m.clear(),
  };
}

/** A character in the GGG API format, as `/character/poe2/{name}` returns it. */
export const characterJson = (name = 'Testchar', cls = 'Titan', level = 92) => ({
  character: {
    id: 'abc',
    name,
    realm: 'poe2',
    class: cls,
    league: 'Standard',
    level,
    equipment: [
      {
        inventoryId: 'BodyArmour',
        frameType: 3,
        rarity: 'Unique',
        name: 'Test Shell',
        typeLine: 'Plate Vest',
        baseType: 'Plate Vest',
        ilvl: 80,
        explicitMods: ['+100 to maximum Life'],
      },
      {
        inventoryId: 'Helm',
        frameType: 2,
        rarity: 'Rare',
        name: 'Doom Visor',
        typeLine: 'Iron Cap',
        baseType: 'Iron Cap',
        ilvl: 75,
      },
      { inventoryId: 'Weapon', frameType: 0, typeLine: 'Wooden Club', baseType: 'Wooden Club', ilvl: 2 },
      {
        inventoryId: 'Flask',
        x: 1,
        frameType: 1,
        typeLine: 'Ultimate Life Flask',
        baseType: 'Ultimate Life Flask',
      },
      { inventoryId: 'MainInventory', frameType: 0, typeLine: 'Scroll', baseType: 'Scroll' },
    ],
    passives: { hashes: [1, 2, 3] },
  },
});

/** The character list in the GGG API format, as `/character/poe2` returns it. */
export const characterList = () => ({
  characters: [
    { id: '1', name: 'Lowchar', realm: 'poe2', class: 'Witch', league: 'Standard', level: 12 },
    { id: '2', name: 'Testchar', realm: 'poe2', class: 'Titan', league: 'Runes of Aldur', level: 92 },
    { id: '3', realm: 'poe2', class: 'Monk', level: 50 },
  ],
});
