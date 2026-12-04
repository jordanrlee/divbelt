import { parsePobItem, type SlotId } from '@divbelt/build';
import { parseItem } from '@divbelt/item-parser';
import { describe, expect, it } from 'vitest';
import {
  aggregateMods,
  compareSides,
  flipWording,
  keyMod,
  lowerIsBetter,
  sideFromBuild,
  sideFromItem,
  weaponDps,
  type Side,
} from '../src/main/compare';
import { formatDiff, formatValues } from '../src/shared/format';
import type { StatRow } from '../src/shared/types';
import { build, data, itemText } from './fixtures';

const hovered = (name: string) => sideFromItem(parseItem(itemText(name)));
const worn = (id: string, slot: SlotId, d: typeof data | null = data) =>
  sideFromBuild(build(id).equipment[slot]!, slot, d);
const find = (rows: StatRow[], text: string) => {
  const r = rows.find((x) => x.text === text);
  if (!r) throw new Error(`no row "${text}" in ${rows.map((x) => x.text).join(' | ')}`);
  return r;
};

const plainItem = (lines: string[]) =>
  parseItem(
    [
      'Item Class: Belts',
      'Rarity: Rare',
      'Test Clasp',
      'Heavy Belt',
      '--------',
      'Item Level: 80',
      '--------',
      ...lines,
    ].join('\n'),
  );

describe('stat aggregation and diff', () => {
  it('compares real gloves with the gloves of a PoB build, the rune life summed with the explicit life', () => {
    const rows = compareSides(hovered('enchant-corrupted'), worn('ix9r0wd9', 'gloves'), data);
    expect(find(rows, '# to maximum Life')).toMatchObject({
      hovered: [93],
      worn: [172],
      diff: -79,
      better: false,
      signed: true,
    });
    expect(find(rows, '#% to Lightning Resistance')).toMatchObject({
      hovered: [39],
      worn: null,
      better: true,
    });
    expect(find(rows, '#% to Fire Resistance')).toMatchObject({ hovered: null, worn: [36], better: false });
    expect(find(rows, '# to Level of all Melee Skills')).toMatchObject({ hovered: [1], worn: null });
    expect(find(rows, 'Energy shield')).toMatchObject({ section: 'defences', hovered: [70], worn: null });
    expect(find(rows, 'Armour')).toMatchObject({
      section: 'defences',
      hovered: null,
      worn: [392],
      diff: -392,
    });
    expect(find(rows, 'Level')).toMatchObject({
      section: 'requirements',
      hovered: null,
      worn: [80],
      better: true,
    });
    // every stat appears once
    const keys = rows.map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('handles a negative resistance on a ring against a PoB ring', () => {
    const rows = compareSides(hovered('negative-ranges-advanced'), worn('4s7us0qb', 'ring2'), data);
    const chaos = find(rows, '#% to Chaos Resistance');
    expect(chaos).toMatchObject({ hovered: [-10], worn: [6], diff: -16, better: false });
    expect(formatValues(chaos.hovered, chaos)).toBe('-10');
    expect(formatValues(chaos.worn, chaos)).toBe('+6');
    expect(formatDiff(chaos)).toBe('-16');
    expect(find(rows, '#% to Cold Resistance')).toMatchObject({ hovered: [15], worn: [25], diff: -10 });
    expect(find(rows, '# to Accuracy Rating')).toMatchObject({ hovered: [120], worn: null, better: true });
  });

  it('compares body armour defences and requirements with a unique from a PoB build', () => {
    const rows = compareSides(hovered('rare-body-armour'), worn('c75wj0yu', 'bodyArmour'), data);
    expect(find(rows, 'Energy shield')).toMatchObject({
      hovered: [502],
      worn: [208],
      diff: 294,
      better: true,
    });
    expect(find(rows, 'Evasion rating')).toMatchObject({ hovered: [1669], worn: null });
    expect(find(rows, 'Level')).toMatchObject({ hovered: [75], worn: [22], better: false });
    expect(find(rows, 'Dexterity')).toMatchObject({ hovered: [67], worn: null, better: false });
    expect(find(rows, '#% to all Elemental Resistances')).toMatchObject({ hovered: null, worn: [10] });
  });

  it('sums one stat from an enchant, a rune, an implicit and an explicit line', () => {
    const side: Side = {
      ...sideFromItem(plainItem([])),
      mods: [
        { template: '+#% to Cold Resistance', values: [10], kind: 'enchant' },
        { template: '+#% to Cold Resistance', values: [12], kind: 'rune' },
        { template: '+#% to Cold Resistance', values: [20], kind: 'implicit' },
        { template: '+#% to Cold Resistance', values: [30], kind: 'explicit' },
      ],
    };
    const rows = aggregateMods(side, null, data);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ text: '#% to Cold Resistance', hovered: [72], worn: null });
    // without game data the template still joins the lines
    expect(aggregateMods(side, null, null)[0]).toMatchObject({ hovered: [72] });
  });

  it('turns "reduced" lines into negative "increased" values, by stat id and by text', () => {
    const belt = sideFromItem(plainItem(['15% reduced Flask Charges used', '6% increased Movement Speed']));
    const other = sideFromItem(plainItem(['5% reduced Movement Speed']));
    const rows = compareSides(belt, worn('4s7us0qb', 'belt'), data);
    // a lower charge use is better
    expect(find(rows, '#% increased Flask Charges used')).toMatchObject({
      hovered: [-15],
      worn: [-10],
      diff: -5,
      better: true,
    });
    const speed = find(compareSides(belt, other, data), '#% increased Movement Speed');
    expect(speed).toMatchObject({ hovered: [6], worn: [-5], diff: 11, better: true });
    expect(speed.key).toBe('stat:base_movement_velocity_+%');
  });

  it('compares weapon damage per second with a PoB weapon on a base from game data', () => {
    const pob = parsePobItem(
      [
        'Rarity: Rare',
        'Test Pillar',
        'Striking Quarterstaff',
        'Quality: 20',
        'LevelReq: 77',
        'Implicits: 0',
        '50% increased Physical Damage',
        '10% increased Attack Speed',
      ].join('\n'),
    );
    const w = sideFromBuild(pob, 'weapon1', data);
    expect(w.weapon).toMatchObject({
      physical: { min: 90, max: 189 },
      attacksPerSecond: 1.54,
      critChance: 10,
    });
    expect(weaponDps(w.weapon!).physical).toBe(214.8);
    const rows = compareSides(hovered('rare-quarterstaff-runes'), w, data);
    expect(find(rows, 'Total damage per second')).toMatchObject({
      hovered: [148.4],
      worn: [214.8],
      better: false,
    });
    expect(find(rows, 'Attacks per second')).toMatchObject({ hovered: [1.4], worn: [1.54], decimals: 2 });
    expect(find(rows, 'Critical hit chance')).toMatchObject({
      hovered: [10],
      worn: [10],
      diff: 0,
      better: null,
    });
    expect(find(rows, 'Dexterity')).toMatchObject({ hovered: [54], worn: [127], better: true });
    // the runes' flat fire damage is a two-value stat, compared on its average
    expect(find(rows, 'Adds # to # Fire Damage')).toMatchObject({ hovered: [4, 7], worn: null, diff: 5.5 });
  });

  it('leaves weapon damage out when the worn weapon has no known base or damage lines', () => {
    const rows = compareSides(hovered('rare-quarterstaff-runes'), worn('x66mok0h', 'weapon1'), data);
    expect(rows.some((r) => r.section === 'weapon')).toBe(false);
    expect(rows.some((r) => r.section === 'mods')).toBe(true);
  });

  it('reads weapon damage from the property lines of a PoB bow', () => {
    const w = worn('m2mv805p', 'weapon1', null);
    expect(w.weapon).toMatchObject({
      attacksPerSecond: 1.2,
      critChance: 9.34,
      elemental: [{ min: 1, max: 81 }],
    });
  });

  it('shows hovered values alone when nothing is worn', () => {
    const rows = compareSides(hovered('magic-ring'), null, data);
    expect(rows.every((r) => r.worn === null)).toBe(true);
    expect(find(rows, '# to maximum Life')).toMatchObject({ hovered: [32], diff: 32, better: true });
  });

  it('keeps lines without numbers as present or absent', () => {
    const rows = compareSides(hovered('unique-charm'), worn('ix9r0wd9', 'charm1'), data);
    expect(find(rows, 'Grants Onslaught during effect')).toMatchObject({
      hovered: [],
      worn: null,
      diff: null,
    });
    expect(formatValues([], find(rows, 'Grants Onslaught during effect'))).toBe('Yes');
  });
});

describe('direction', () => {
  it('knows the stats where less is better', () => {
    for (const t of [
      '#% increased Mana Cost of Skills',
      '#% increased Flask Charges used',
      '#% increased Attribute Requirements',
      '#% of Damage taken bypasses Energy Shield',
      '#% increased Shock duration on you',
      '#% increased Damage taken',
    ])
      expect(lowerIsBetter(t), t).toBe(true);
    for (const t of [
      '# to maximum Life',
      '#% of Damage taken Recouped as Life',
      '#% of Melee Physical Damage taken reflected to Attacker',
      '#% increased Movement Speed',
    ])
      expect(lowerIsBetter(t), t).toBe(false);
  });

  it('flips reduced and less wording', () => {
    expect(flipWording('#% reduced Mana Cost')).toBe('#% increased Mana Cost');
    expect(flipWording('#% less Damage taken')).toBe('#% more Damage taken');
    expect(flipWording('+# to maximum Life')).toBeNull();
  });

  it('keys a line by stat ids when they resolve and by its text when they do not', () => {
    expect(keyMod({ template: '+# to maximum Life', values: [5] }, 'armour', data).key).toBe(
      'stat:base_maximum_life',
    );
    expect(keyMod({ template: '#% increased Armour', values: [5] }, 'armour', data).key).toBe(
      'stat:local_physical_damage_reduction_rating_+%',
    );
    expect(keyMod({ template: '#% reduced Light Radius', values: [5] }, 'armour', data)).toMatchObject({
      key: 'text:#% increased light radius',
      values: [-5],
    });
  });

  it('formats diffs with a sign and the decimals of the stat', () => {
    expect(formatDiff({ diff: 12, decimals: 0, unit: '' })).toBe('+12');
    expect(formatDiff({ diff: -0.5, decimals: 0, unit: '%' })).toBe('-0.5%');
    expect(formatDiff({ diff: 0, decimals: 2, unit: '' })).toBe('0');
    expect(formatDiff({ diff: null, decimals: 0, unit: '' })).toBe('');
    expect(formatValues([4, 7], { decimals: 0, signed: false, unit: '' })).toBe('4-7');
    expect(formatValues(null, { decimals: 0, signed: false, unit: '' })).toBe('-');
  });
});
