import { describe, expect, it } from 'vitest';
import {
  buildRelic,
  buildStash,
  buildTablet,
  buildWaystone,
  DEFAULT_RELIC,
  DEFAULT_STASH,
  DEFAULT_TABLET,
  DEFAULT_WAYSTONE,
  modPart,
  rarityPart,
  tabletTypePart,
  tierPart,
} from '../src/shared/builders';
import { buildCatalog, type ModOption } from '../src/shared/catalog';
import { STASH_PROPERTIES } from '../src/shared/stash';
import { MODS } from './fixtures';

const catalog = buildCatalog(MODS, []);
const key = (list: ModOption[], start: string) => list.find((o) => o.text.startsWith(start))!.key;
const option = (list: ModOption[], start: string) => list.find((o) => o.text.startsWith(start))!;

/** Splits search text into its quoted terms. */
const terms = (text: string) => text.match(/"[^"]*"/g) ?? [];
/** True when every term matches the item text, as the search box ANDs them. */
const finds = (text: string, item: string) =>
  terms(text).every((t) => {
    const body = t.slice(1, -1);
    const not = body.startsWith('!');
    const hit = new RegExp(not ? body.slice(1) : body, 'im').test(item);
    return not ? !hit : hit;
  });

describe('rarityPart', () => {
  it('writes one letter or a group and skips all or none', () => {
    expect(rarityPart({ normal: false, magic: false, rare: true, unique: false })).toBe('y: r');
    expect(rarityPart({ normal: true, magic: true, rare: false, unique: false })).toBe('y: (n|m)');
    expect(rarityPart({ normal: false, magic: false, rare: false, unique: false })).toBe('');
    expect(rarityPart({ normal: true, magic: true, rare: true, unique: true })).toBe('');
  });
});

describe('modPart', () => {
  it('places the minimum on the side where the number is', () => {
    const fire = option(catalog.waystone, 'Monsters deal #% of Damage as Extra Fire');
    const pen = option(catalog.waystone, 'Monster Damage Penetrates');
    expect(modPart(fire, 10)).toBe(`([1-9]\\d|\\d\\d\\d).*${fire.token}`);
    expect(modPart(pen, 7)).toBe(`${pen.token}.*([7-9]|\\d\\d)`);
    expect(modPart(fire, null)).toBe(fire.token);
    expect(modPart(fire, 0)).toBe(fire.token);
    expect(modPart(option(catalog.waystone, 'Area has patches of Ignited'), 5)).toBe(
      option(catalog.waystone, 'Area has patches of Ignited').token,
    );
  });
});

describe('buildStash', () => {
  it('is empty with nothing picked', () => {
    expect(buildStash(DEFAULT_STASH)).toBe('');
  });

  it('combines rarity, properties, words and extra text', () => {
    const text = buildStash({
      ...DEFAULT_STASH,
      rarity: { normal: false, magic: true, rare: true, unique: false },
      properties: [
        { key: 'move', min: 20 },
        { key: 'fire', min: null },
        { key: 'missing', min: null },
      ],
      words: [' spirit ', ''],
      extra: '"!corr"',
    });
    expect(text).toBe('"y: (m|r)" "([2-9]\\d|\\d\\d\\d)% increased movem|fire res|spirit" "!corr"');
    expect(finds(text, 'Rarity: Rare\n25% increased Movement Speed')).toBe(true);
    expect(finds(text, 'Rarity: Rare\n15% increased Movement Speed')).toBe(false);
    expect(finds(text, 'Rarity: Normal\n+30% to Fire Resistance')).toBe(false);
    expect(finds(text, 'Rarity: Magic\n+30% to Fire Resistance\nCorrupted')).toBe(false);
  });

  it('makes one term per part in all mode and skips value-only properties without a value', () => {
    const text = buildStash({
      ...DEFAULT_STASH,
      mode: 'all',
      properties: [
        { key: 'life', min: 80 },
        { key: 'ilvl', min: null },
        { key: 'addphys', min: 5 },
      ],
    });
    expect(text).toBe('"([89]\\d|\\d\\d\\d) to maximum life" "adds.*phys"');
    expect(finds(text, '+85 to maximum Life\nAdds 3 to 7 Physical Damage')).toBe(true);
    expect(finds(text, '+85 to maximum Life')).toBe(false);
  });

  it('has a working fragment for every property on a matching line', () => {
    const lines: Record<string, string> = {
      life: '+30 to maximum Life',
      mana: '+30 to maximum Mana',
      es: '+30 to maximum Energy Shield',
      spirit: '+30 to Spirit',
      fire: '+30% to Fire Resistance',
      cold: '+30% to Cold Resistance',
      lightning: '+30% to Lightning Resistance',
      chaos: '+30% to Chaos Resistance',
      allres: '+30% to all Elemental Resistances',
      str: '+30 to Strength',
      dex: '+30 to Dexterity',
      int: '+30 to Intelligence',
      allattr: '+30 to all Attributes',
      levels: '+30 to Level of all Minion Skills',
      physpct: '30% increased Physical Damage',
      addphys: 'Adds 30 to 40 Physical Damage',
      addele: 'Adds 30 to 40 Cold Damage',
      spell: '30% increased Spell Damage',
      aspd: '30% increased Attack Speed',
      cspd: '30% increased Cast Speed',
      crit: '30% increased Critical Hit Chance',
      critdmg: '+30% to Critical Damage Bonus',
      move: '30% increased Movement Speed',
      rarity: '30% increased Rarity of Items found',
      quality: 'Quality: +30% (augmented)',
      ilvl: 'Item Level: 30',
    };
    for (const p of STASH_PROPERTIES) {
      const line = lines[p.id]!;
      expect(line, p.id).toBeTruthy();
      const one = buildStash({ ...DEFAULT_STASH, properties: [{ key: p.id, min: 30 }] });
      const more = buildStash({ ...DEFAULT_STASH, properties: [{ key: p.id, min: 31 }] });
      expect(finds(one, line), p.id).toBe(true);
      if (p.withMin) expect(finds(more, line), p.id).toBe(false);
    }
  });
});

describe('buildWaystone', () => {
  it('writes the tier range from the base name', () => {
    expect(tierPart(1, 16)).toBe('');
    expect(tierPart(5, 12)).toBe('r ([5-9]|1[0-2])\\)');
    expect(tierPart(15, 16)).toBe('r 1[56]\\)');
    expect(tierPart(10, 3)).toBe('');
  });

  it('combines wanted mods, mods to avoid, flags and header minimums', () => {
    const fire = key(catalog.waystone, 'Monsters deal #% of Damage as Extra Fire');
    const cold = key(catalog.waystone, 'Monsters deal #% of Damage as Extra Cold');
    const maxRes = key(catalog.waystone, '-#% maximum Player');
    const chains = key(catalog.waystone, 'Players are periodically');
    const text = buildWaystone(
      {
        ...DEFAULT_WAYSTONE,
        rarity: { normal: false, magic: false, rare: true, unique: false },
        tierMin: 14,
        tierMax: 16,
        want: [
          { key: fire, min: 10 },
          { key: cold, min: null },
        ],
        avoid: [maxRes, chains, 'gone'],
        corrupted: 'no',
        delirious: true,
        headers: { packSize: 20, drop: null },
      },
      catalog.waystone,
    );
    expect(terms(text)).toEqual([
      '"y: r"',
      '"r 1[4-6]\\)"',
      expect.stringContaining('|'),
      expect.stringMatching(/^"!/),
      '"delir"',
      '"!corr"',
      '"ze: \\+([2-9]\\d|\\d\\d\\d)%"',
    ]);
    const item = (extra: string) =>
      `Rarity: Rare\nWaystone (Tier 15)\nMonster Pack Size: +25%\nDelirious\nMonsters deal 12% of Damage as Extra Fire\n${extra}`;
    expect(finds(text, item(''))).toBe(true);
    expect(finds(text, item('Players are periodically Cursed with Temporal Chains'))).toBe(false);
    expect(finds(text, item('-4% maximum Player Resistances'))).toBe(false);
    expect(finds(text, item('Corrupted'))).toBe(false);
    expect(finds(text, item('').replace('Tier 15', 'Tier 13'))).toBe(false);
    expect(finds(text, item('').replace('+25%', '+15%'))).toBe(false);
    expect(finds(text, item('').replace('12%', '8%'))).toBe(false);
  });

  it('supports all-mode wants and corrupted only', () => {
    const fire = key(catalog.waystone, 'Monsters deal #% of Damage as Extra Fire');
    const crit = key(catalog.waystone, 'Monsters have #% increased Critical');
    const text = buildWaystone(
      {
        ...DEFAULT_WAYSTONE,
        want: [
          { key: fire, min: null },
          { key: crit, min: null },
        ],
        wantMode: 'all',
        corrupted: 'yes',
      },
      catalog.waystone,
    );
    expect(terms(text)).toHaveLength(3);
    expect(text.endsWith('"corr"')).toBe(true);
    expect(buildWaystone(DEFAULT_WAYSTONE, catalog.waystone)).toBe('');
  });
});

describe('buildTablet', () => {
  it('writes the tablet type from base names', () => {
    expect(tabletTypePart(['tower_augment_breach'], catalog.tabletTypes)).toBe('breach tablet');
    expect(tabletTypePart(['tower_augment_breach', 'tower_augment_ritual'], catalog.tabletTypes)).toBe(
      '(breach|ritual) tablet',
    );
    expect(tabletTypePart([], catalog.tabletTypes)).toBe('');
    expect(
      tabletTypePart(
        catalog.tabletTypes.map((t) => t.tag),
        catalog.tabletTypes,
      ),
    ).toBe('');
  });

  it('combines type, uses left and mods', () => {
    const xp = key(catalog.tablet, '#% increased Experience');
    const text = buildTablet(
      { ...DEFAULT_TABLET, types: ['tower_augment_ritual'], minUses: 5, mods: [{ key: xp, min: 15 }] },
      catalog.tablet,
      catalog.tabletTypes,
    );
    const item = 'Ritual Tablet\n8 uses remaining\n16% increased Experience gain in Map';
    expect(finds(text, item)).toBe(true);
    expect(finds(text, item.replace('8 uses', '3 uses'))).toBe(false);
    expect(finds(text, item.replace('16%', '13%'))).toBe(false);
    expect(finds(text, item.replace('Ritual', 'Breach'))).toBe(false);
    expect(buildTablet(DEFAULT_TABLET, catalog.tablet, catalog.tabletTypes)).toBe('');
  });
});

describe('buildRelic', () => {
  it('finds relics by mods and minimums', () => {
    const life = key(catalog.relic, '#% increased maximum Life');
    const room = key(catalog.relic, 'An additional Room');
    const text = buildRelic(
      {
        ...DEFAULT_RELIC,
        mods: [
          { key: life, min: 20 },
          { key: room, min: null },
        ],
      },
      catalog.relic,
    );
    expect(terms(text)).toHaveLength(1);
    expect(finds(text, 'Urn Relic\n22% increased maximum Life')).toBe(true);
    expect(finds(text, 'Urn Relic\n12% increased maximum Life')).toBe(false);
    expect(finds(text, 'Vase Relic\nAn additional Room is revealed on the Trial Map')).toBe(true);
    expect(finds(text, 'Vase Relic\n3 additional Rooms are revealed on the Trial Map')).toBe(false);
    const all = buildRelic(
      {
        ...DEFAULT_RELIC,
        mode: 'all',
        mods: [
          { key: life, min: null },
          { key: room, min: null },
        ],
      },
      catalog.relic,
    );
    expect(terms(all)).toHaveLength(2);
    expect(buildRelic(DEFAULT_RELIC, catalog.relic)).toBe('');
  });
});
