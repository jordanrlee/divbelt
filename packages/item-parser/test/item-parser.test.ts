import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ItemParseError, parseItem, parseModLine, type Item, type ParsedMod } from '../src';

const DIR = join(__dirname, 'fixtures');
const load = (name: string): Item => parseItem(readFileSync(join(DIR, `${name}.txt`), 'utf8'));
const texts = (mods: ParsedMod[], kind?: ParsedMod['kind']) =>
  mods.filter((m) => !kind || m.kind === kind).map((m) => m.text);

describe('fixtures', () => {
  const names = readdirSync(DIR)
    .filter((f) => f.endsWith('.txt'))
    .map((f) => f.slice(0, -4));

  it('has at least 30 real-format samples', () => expect(names.length).toBeGreaterThanOrEqual(30));

  it.each(names)('%s parses with a class, rarity and base', (name) => {
    const item = load(name);
    expect(item.itemClass).not.toBe('');
    expect(item.rarity).not.toBe('other');
    expect(item.baseType).not.toBe('');
    expect(item.kind).not.toBe('other');
    for (const m of item.mods)
      expect(m.text).not.toMatch(/\((implicit|rune|enchant|fractured|desecrated)\)|[[\]]/);
  });

  it.each(names)('%s matches its snapshot', (name) => {
    expect(load(name)).toMatchSnapshot();
  });
});

describe('gear', () => {
  it('reads a rare body armour', () => {
    const item = load('rare-body-armour');
    expect(item).toMatchObject({
      itemClass: 'Body Armours',
      rarity: 'rare',
      kind: 'armour',
      name: 'Tempest Cloak',
      baseType: "Falconer's Jacket",
      itemLevel: 82,
      requirements: { level: 75, dex: 67, int: 67 },
      properties: { quality: 20, evasion: 1669, energyShield: 502 },
    });
    expect(item.properties.augmented).toEqual(['Quality', 'Evasion Rating', 'Energy Shield']);
    expect(item.mods.map((m) => [m.template, m.values])).toEqual([
      ['+# to maximum Life', [122]],
      ['+#% to Fire Resistance', [38]],
      ['+#% to Cold Resistance', [41]],
      ['+#% to Lightning Resistance', [29]],
    ]);
    expect(item.mods.every((m) => m.kind === 'explicit')).toBe(true);
  });

  it('reads advanced copy headers, ranges, tags and markup', () => {
    const item = load('rare-wand-advanced');
    expect(item.advanced).toBe(true);
    expect(item.mods[0]).toEqual({
      text: '72% increased Lightning Damage',
      template: '#% increased Lightning Damage',
      kind: 'explicit',
      values: [72],
      ranges: [[65, 74]],
      affix: { type: 'prefix', name: 'Electrocuting', tier: 2, tags: ['Damage', 'Elemental', 'Lightning'] },
      group: 1,
    });
    expect(item.mods[3]).toMatchObject({
      text: '+3 to Level of all Lightning Spell Skills',
      affix: { type: 'suffix' },
    });
    expect(item.mods[3]!.ranges).toBeUndefined();
  });

  it('groups the lines of a hybrid affix', () => {
    const item = load('rare-boots-hybrid-advanced');
    const hybrid = item.mods.filter((m) => m.affix?.name === "Rhino's");
    expect(hybrid.map((m) => m.text)).toEqual(['24% increased Armour', '+38 to maximum Life']);
    expect(new Set(hybrid.map((m) => m.group)).size).toBe(1);
    expect(item.mods.at(-1)!.text).toBe('+31% to Fire Resistance');
  });

  it('reads negative ranges and desecrated headers', () => {
    const item = load('negative-ranges-advanced');
    expect(item.mods.map((m) => [m.kind, m.text, m.ranges])).toEqual([
      ['implicit', '+120 to Accuracy Rating', [[80, 180]]],
      ['explicit', '-10% to Chaos Resistance', [[-15, -5]]],
      ['desecrated', '+15% to Cold Resistance', [[12, 16]]],
    ]);
  });

  it('reads weapon damage, crit, speed and reload', () => {
    const item = load('rare-crossbow');
    expect(item.kind).toBe('weapon');
    expect(item.properties).toMatchObject({
      physicalDamage: { min: 121, max: 485 },
      elementalDamage: [
        { min: 22, max: 35 },
        { min: 3, max: 91 },
      ],
      critChance: 5,
      attacksPerSecond: 1.65,
      reloadTime: 0.8,
    });
    expect(texts(item.mods, 'implicit')).toEqual(['Grenade Skills Fire an additional Projectile']);
    expect(item.mods.find((m) => m.text.startsWith('Adds 22'))!.values).toEqual([22, 35]);
  });

  it('reads sockets and rune mods', () => {
    const item = load('rare-quarterstaff-runes');
    expect(item.sockets).toEqual({ count: 2, text: 'S S' });
    expect(texts(item.mods, 'rune')).toEqual(['Adds 4 to 7 Fire Damage', 'Adds 1 to 20 Lightning Damage']);
    expect(texts(item.mods, 'explicit')).toHaveLength(4);
  });

  it('keeps unique flavour text out of the mods', () => {
    const item = load('unique-helmet-corrupted');
    expect(item.corrupted).toBe(true);
    expect(item.mods.every((m) => m.kind === 'unique')).toBe(true);
    expect(item.mods).toHaveLength(4);
    expect(item.description).toEqual(['"Wear the pain proudly."']);
  });

  it('reads fractured, desecrated and enchant markers', () => {
    expect(load('fractured-rare').mods.map((m) => m.kind)).toEqual([
      'implicit',
      'fractured',
      'explicit',
      'explicit',
      'explicit',
    ]);
    expect(load('desecrated-rare').mods.at(-1)).toMatchObject({
      kind: 'desecrated',
      text: '+18% to Chaos Resistance',
    });
    const ench = load('enchant-corrupted');
    expect(texts(ench.mods, 'enchant')).toEqual(['+1 to Level of all Melee Skills']);
    expect(ench.corrupted).toBe(true);
  });

  it('reads the magic name as the base and its implicit', () => {
    const item = load('magic-ring');
    expect(item).toMatchObject({ name: null, baseType: 'Healthy Ruby Ring of the Lynx', kind: 'jewellery' });
    expect(texts(item.mods, 'implicit')).toEqual(['+20% to Fire Resistance']);
    expect(texts(item.mods, 'explicit')).toEqual(['+32 to maximum Life', '6% increased Movement Speed']);
  });

  it('reads a normal base with no mods', () => {
    expect(load('normal-base')).toMatchObject({
      baseType: 'Expert Visored Helm',
      mods: [],
      requirements: { level: 65, str: 50, dex: 50 },
      properties: { armour: 160, evasion: 145 },
    });
  });

  it('reads the old requirements block and unmet markers', () => {
    expect(load('requirements-block').requirements).toEqual({ level: 11, int: 21 });
  });

  it('skips the cannot-use warning in the header', () => {
    expect(load('unusable-warning')).toMatchObject({ name: 'Dire Club', baseType: 'Marauding Mace' });
  });

  it('reads flags, notes and unidentified items', () => {
    expect(load('mirrored').mirrored).toBe(true);
    expect(load('noted').note).toBe('~price 3 divine');
    const unid = load('unidentified-rare');
    expect(unid).toMatchObject({ unidentified: true, name: null, baseType: 'Plated Gauntlets', mods: [] });
  });

  it('reads spirit and the granted skill on sceptres', () => {
    const item = load('sceptre-spirit');
    expect(item.properties.spirit).toBe(100);
    expect(item.properties.other['Grants Skill']).toBe('Level 15 Malice');
    expect(item.mods).toHaveLength(3);
  });
});

describe('other kinds', () => {
  it.each([
    ['unique-charm', 'charm'],
    ['skill-gem', 'gem'],
    ['support-gem', 'gem'],
    ['uncut-gem', 'gem'],
    ['currency-divine', 'currency'],
    ['omen', 'currency'],
    ['rune', 'socketable'],
    ['soul-core', 'socketable'],
    ['waystone', 'waystone'],
    ['tablet', 'tablet'],
    ['relic', 'relic'],
    ['life-flask', 'flask'],
    ['rare-jewel', 'jewel'],
    ['unique-jewel', 'jewel'],
    ['pinnacle-key', 'fragment'],
    ['trial-coin', 'fragment'],
  ])('%s is a %s', (name, kind) => expect(load(name).kind).toBe(kind));

  it('reads stack sizes, with thousands separators', () => {
    expect(load('currency-divine').stack).toEqual({ size: 1, max: 20 });
    expect(load('currency-stack-commas').stack).toEqual({ size: 1234, max: 2000 });
  });

  it('reads gem level, quality and tags, and no mods', () => {
    const gem = load('skill-gem');
    expect(gem).toMatchObject({ gemLevel: 18, properties: { quality: 20 }, mods: [] });
    expect(gem.properties.gemTags).toEqual(['Bow', 'Attack', 'AoE', 'Projectile', 'Lightning', 'Chaining']);
    expect(gem.description).not.toContain('Level: 18');
    expect(load('uncut-gem').gemLevel).toBe(19);
  });

  it('reads rune effects per item kind without touching armour', () => {
    const rune = load('rune');
    expect(rune.socketEffects).toEqual([
      { target: 'Martial Weapons', text: 'Adds 13 to 16 Fire Damage' },
      { target: 'Armour', text: '+14% to Fire Resistance' },
    ]);
    expect(rune.properties.armour).toBeUndefined();
    expect(load('soul-core').socketEffects).toHaveLength(2);
  });

  it('reads flask and charm charges, duration and effects', () => {
    expect(load('life-flask').properties).toMatchObject({
      recovers: { amount: 1750, resource: 'Life' },
      durationSeconds: 3,
      charges: { perUse: 10, max: 75, current: 75 },
    });
    expect(load('unique-charm').properties).toMatchObject({
      durationSeconds: 3,
      charges: { perUse: 40, max: 80, current: 80 },
      effects: ['Grants Immunity to Freeze'],
    });
  });

  it('reads waystone tier and its mods', () => {
    const item = load('waystone');
    expect(item.properties.waystoneTier).toBe(15);
    expect(item.properties.other['Item Quantity']).toBe('+38%');
    expect(item.mods).toHaveLength(4);
  });

  it('reads tablet mods and keeps the uses line out', () => {
    const item = load('tablet');
    expect(texts(item.mods)).toEqual([
      "Adds an Expedition Encounter to Maps within the Tower's range",
      'Expeditions in Map have +1 Remnant',
    ]);
    expect(item.usesRemaining).toBe(10);
  });

  it('reads relic and flask mods', () => {
    expect(load('relic').mods).toHaveLength(2);
    expect(texts(load('life-flask').mods)).toEqual([
      '42% increased Amount Recovered',
      'Gains 0.18 Charges per Second',
    ]);
  });

  it('reads unique jewel mods but not its usage line', () => {
    const item = load('unique-jewel');
    expect(texts(item.mods)).toEqual(['Allocates Precise Point', 'Allocates Resolute Technique']);
  });
});

describe('errors and line helpers', () => {
  it('refuses text that is not an item', () => {
    expect(() => parseItem('')).toThrow(ItemParseError);
    expect(() => parseItem('hello world')).toThrow('no "Rarity:" line');
  });

  it('templates signs and decimals', () => {
    expect(parseModLine('Gains 0.18 Charges per Second', 'explicit')).toMatchObject({
      template: 'Gains # Charges per Second',
      values: [0.18],
    });
    expect(parseModLine('-5% to all Elemental Resistances', 'explicit').template).toBe(
      '-#% to all Elemental Resistances',
    );
    expect(parseModLine('+1,250 to Armour', 'explicit').values).toEqual([1250]);
  });
});
