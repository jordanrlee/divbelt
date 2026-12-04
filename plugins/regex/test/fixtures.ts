import type { ModSource } from '../src/shared/catalog';

const mod = (
  id: string,
  domain: string,
  generation: string,
  name: string,
  text: string,
  tags: string[] = ['default'],
): ModSource => ({
  id,
  name,
  domain,
  generation,
  text,
  spawnWeights: [...tags.map((tag) => ({ tag, weight: 1 })), { tag: 'never', weight: 0 }],
});

const BONUS = '\n15% more [Waystone|Waystones] found in Area\n8% more Pack size';

/** A small slice of game mods in the shape the catalog reads. */
export const MODS: ModSource[] = [
  mod('FireAs1', 'area', 'prefix', 'Infernal', `Monsters deal (5-9)% of Damage as Extra Fire${BONUS}`, [
    'map_key_low',
  ]),
  mod('FireAs2', 'area', 'prefix', 'Infernal', `Monsters deal (10-14)% of Damage as Extra Fire${BONUS}`, [
    'map_key_high',
  ]),
  mod('ColdAs1', 'area', 'prefix', 'Frostbitten', `Monsters deal (5-9)% of Damage as Extra Cold${BONUS}`),
  mod(
    'Crit1',
    'area',
    'prefix',
    'Destructive',
    `Monsters have (80-120)% increased [Critical|Critical Hit] Chance${BONUS}`,
  ),
  mod(
    'Pen1',
    'area',
    'prefix',
    'Penetrating',
    `Monster Damage Penetrates (6-8)% Elemental Resistances${BONUS}`,
  ),
  mod('MaxRes1', 'area', 'suffix', 'of Exposure', `-(4-3)% maximum Player Resistances${BONUS}`),
  mod('Ignite1', 'area', 'suffix', 'of Flames', `Area has patches of [IgnitedGround|Ignited Ground]${BONUS}`),
  mod('Chill1', 'area', 'suffix', 'of Sleet', `Area has patches of [ChilledGround|Chilled Ground]${BONUS}`),
  mod(
    'TempChains1',
    'area',
    'suffix',
    'of Slowing',
    `Players are periodically [Curse|Cursed] with [TemporalChains|Temporal Chains]${BONUS}`,
  ),
  mod('Wisp1', 'area', 'prefix', '', ''),
  mod('Unique1', 'area', 'unique', 'Odd', 'Area is odd'),
  mod('TabXp', 'tablet', 'prefix', 'Elevated', '(12-18)% increased Experience gain in Map'),
  mod('TabRarity', 'tablet', 'prefix', 'Collector', '(8-12)% increased [Rarity] of Items found in Map'),
  mod('TabShrine', 'tablet', 'suffix', 'of the Devoted', 'Map contains an additional [Shrine]'),
  mod('TabShrines', 'tablet', 'suffix', 'of Shrines', 'Map contains (1-2) additional [Shrine|Shrines]', [
    'tower_augment_map_boss',
  ]),
  mod(
    'TabBreach',
    'tablet',
    'suffix',
    'of the Flow',
    '(30-60)% increased Quantity of Hiveblood found in Map',
    ['tower_augment_breach'],
  ),
  mod(
    'TabRitual',
    'tablet',
    'suffix',
    'of Tribute',
    'Deferring Favours at Ritual Altars in Map costs (20-30)% reduced Tribute',
    ['tower_augment_ritual'],
  ),
  mod('RelLife', 'sanctum_relic', 'prefix', '', '(5-8)% increased maximum Life', ['small_sanctum_relic']),
  mod('RelLife2', 'sanctum_relic', 'prefix', '', '(21-25)% increased maximum Life', ['small_sanctum_relic']),
  mod('RelHonour', 'sanctum_relic', 'prefix', '', '(9-12)% increased maximum [Honour]', [
    'medium_sanctum_relic',
  ]),
  mod('RelRooms', 'sanctum_relic', 'suffix', '', '(2-4) additional Rooms are revealed on the Trial Map', [
    'large_sanctum_relic',
  ]),
  mod('RelRoom', 'sanctum_relic', 'suffix', '', 'An additional Room is revealed on the Trial Map', [
    'medium_sanctum_relic',
  ]),
  mod('RelDodge', 'sanctum_relic', 'suffix', '', '+(0.3-0.7) metres to Dodge Roll distance', [
    'small_sanctum_relic',
  ]),
  mod('ItemLife', 'item', 'prefix', 'Hale', '+(10-19) to maximum Life'),
];
