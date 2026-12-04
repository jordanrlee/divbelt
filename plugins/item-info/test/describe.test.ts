import { describe, expect, it } from 'vitest';
import {
  baseProperties,
  describeBase,
  describeText,
  describeUnique,
  rollShare,
  searchNames,
} from '../src/main/describe';
import { data, itemText } from './fixtures';

const info = (name: string) => describeText(itemText(name), 1, data);

describe('describeText', () => {
  it('matches a plain copy to RePoE tiers on the base', () => {
    const { result, art } = info('rare-body-armour');
    expect(art).toBe('Art/2DItems/Armours/BodyArmours/Basetypes/BodyDexInt06.dds');
    expect(result).toMatchObject({
      state: 'done',
      name: 'Tempest Cloak',
      baseType: "Falconer's Jacket",
      itemLevel: 82,
    });
    const life = result.mods[0]!;
    expect(life).toMatchObject({ affix: 'prefix', name: "Athlete's", tier: 5, range: '120-149' });
    expect(life.share).toBeCloseTo(2 / 29);
    expect(life.tiers).toHaveLength(13);
    expect(life.tiers[0]).toMatchObject({
      tier: 1,
      name: 'Prime',
      level: 80,
      range: '200-214',
      current: false,
    });
    expect(life.tiers.filter((t) => t.current).map((t) => t.name)).toEqual(["Athlete's"]);
    expect(result.mods[1]).toMatchObject({ affix: 'suffix', name: 'of Magma', tier: 2, share: 0.5 });
  });

  it('shows base facts with implicit mods from RePoE', () => {
    const { base } = info('rare-body-armour').result;
    expect(base).toMatchObject({
      dropLevel: 75,
      size: '2 x 3',
      requirements: 'Level 75, 67 Dex, 67 Int',
      implicits: ['5% increased Movement Speed'],
    });
    expect(base!.properties).toEqual([
      { label: 'Evasion rating', value: '248' },
      { label: 'Energy shield', value: '76' },
    ]);
  });

  it('keeps the advanced copy tier, range and share, and marks tiers above the item level', () => {
    const { result } = info('rare-boots-hybrid-advanced');
    const speed = result.mods.find((m) => m.text.includes('Movement Speed'))!;
    expect(speed).toMatchObject({ affix: 'suffix', name: 'of the Lynx', tier: 2, range: '25-29', share: 0 });
    const fire = result.mods.find((m) => m.text.includes('Fire Resistance'))!;
    expect(fire.tier).toBe(3);
    expect(fire.tiers[0]).toMatchObject({ level: 82, reachable: false });
    expect(fire.tiers[1]).toMatchObject({ level: 71, reachable: true });
  });

  it('never matches a hybrid line to a single-stat family', () => {
    const { result } = info('rare-boots-hybrid-advanced');
    const hybridLife = result.mods.find((m) => m.name === "Rhino's" && m.text.includes('Life'))!;
    expect(hybridLife).toMatchObject({ range: '33-42', tiers: [] });
    expect(hybridLife.share).toBeCloseTo(5 / 9);
  });

  it('rates implicits against the base implicit and finds magic bases', () => {
    const { result } = info('magic-ring');
    expect(result.baseType).toBe('Ruby Ring');
    expect(result.base!.implicits).toEqual(['+(20-30)% to Fire Resistance']);
    expect(result.mods[0]).toMatchObject({ kind: 'implicit', range: '20-30', share: 0, tiers: [] });
    const life = result.mods[1]!;
    expect(life).toMatchObject({ name: 'Sanguine', tier: 6, range: '30-39' });
    expect(life.tiers.filter((t) => t.reachable === false).map((t) => t.level)).toEqual([54, 46, 38, 33]);
  });

  it('formats negative ranges and their share', () => {
    const cursed = info('negative-ranges-advanced').result.mods[1]!;
    expect(cursed).toMatchObject({ range: '-15 to -5', share: 0.5 });
  });

  it('uses unique art for uniques and explains non-items', () => {
    expect(info('unique-helmet-corrupted')).toMatchObject({
      art: 'Art/2DItems/Armours/Helmets/Uniques/CrownOfThorns.dds',
      result: { corrupted: true, rarity: 'unique' },
    });
    expect(describeText('hello', 2, data).result).toMatchObject({
      state: 'error',
      error: 'That is not an item.',
    });
  });
});

describe('lookups', () => {
  it('describes a base with every family it can roll', () => {
    const { result, art } = describeBase('Iron Greaves', 3, data);
    expect(art).toBe('Art/2DItems/Armours/Boots/Basetypes/BootsStr02.dds');
    expect(result).toMatchObject({ source: 'base', baseType: 'Iron Greaves', itemClass: 'Boots' });
    expect(result.pool.map((p) => [p.affix, p.text, p.tiers.length])).toEqual([
      ['prefix', '+(120-149) to maximum Life', 9],
      ['prefix', '35% increased Movement Speed', 6],
      ['suffix', '+(41-45)% to Fire Resistance', 8],
    ]);
    expect(describeBase('Nope', 4, data).result.state).toBe('error');
  });

  it('describes a unique that poe.ninja does not list by its name and says why its mods are missing', () => {
    const none = { detail: null, league: 'Forbidden Rites', error: null };
    const { result } = describeUnique('Crown of Thorns', 5, data, none);
    expect(result).toMatchObject({
      source: 'unique',
      rarity: 'unique',
      name: 'Crown of Thorns',
      baseType: '',
      base: null,
      corruption: null,
    });
    expect(result.unique?.missing).toBe(
      'poe.ninja lists no copy of this unique in Forbidden Rites, so its base and mods are not known.',
    );
    expect(describeUnique('Nope', 6, data, none).result.state).toBe('error');
  });

  it('gives each base lookup its corruption facts', () => {
    const { corruption } = describeBase('Iron Greaves', 7, data).result;
    expect(corruption?.enchants).toContain('(3-5)% increased Movement Speed');
  });

  it('searches bases and uniques, names that start with the query first', () => {
    expect(searchNames('ring', data).map((h) => h.name)).toEqual([
      'Amethyst Ring',
      'Prismatic Ring',
      'Ruby Ring',
    ]);
    expect(searchNames('cr', data)[0]).toEqual({
      kind: 'unique',
      name: 'Crown of Thorns',
      itemClass: 'Helmet',
    });
    expect(searchNames('  ', data)).toEqual([]);
  });
});

describe('helpers', () => {
  it('formats weapon and flask properties and hides unknown keys', () => {
    expect(
      baseProperties({
        physical_damage_min: 6,
        physical_damage_max: 10,
        critical_strike_chance: 500,
        attack_time: 800,
        armour: { min: 10, max: 14 },
        charges_max: 75,
        charges_per_use: 10,
        duration: 30,
        secret_code: 3,
      }),
    ).toEqual([
      { label: 'Armour', value: '10-14' },
      { label: 'Physical damage', value: '6-10' },
      { label: 'Critical hit chance', value: '5%' },
      { label: 'Attacks per second', value: '1.25' },
      { label: 'Duration', value: '3 s' },
      { label: 'Charges', value: '10 of 75 per use' },
    ]);
  });

  it('computes the share of a roll range', () => {
    expect(rollShare([5], [[0, 10]])).toBe(0.5);
    expect(
      rollShare(
        [3, 9],
        [
          [1, 3],
          [5, 9],
        ],
      ),
    ).toBe(1);
    expect(rollShare([7], [[7, 7]])).toBe(1);
    expect(rollShare([1, 2], [[0, 4]])).toBeNull();
    expect(rollShare([1], null)).toBeNull();
  });
});

describe('requirements', () => {
  it("shows the item's own requirements, not the base's", () => {
    expect(info('rare-body-armour').result.base?.requirements).toBe('Level 75, 67 Dex, 67 Int');
  });
});
