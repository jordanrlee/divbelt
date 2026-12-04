import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  allMods,
  gggSlot,
  parseGggCharacter,
  parsePobItem,
  parsePobXml,
  parseXml,
  pobSlot,
  resolveRanges,
  slotLabel,
  XmlError,
} from '../src/index';
import {
  BuildCodeError,
  buildLink,
  classifyBuildInput,
  decodePobCode,
  encodePobCode,
  parsePobCode,
} from '../src/node';

// public PoE2 builds exported from Path of Building to maxroll.gg/poe2/pob/<id>
const code = (id: string) => readFileSync(new URL(`./fixtures/maxroll-${id}.txt`, import.meta.url), 'utf8');

describe('PoB codes', () => {
  it('reads the stats Path of Building calculated for each sample build', () => {
    const cases: Array<[string, string, string, number, Record<string, number>]> = [
      [
        '4s7us0qb',
        'Sorceress',
        'Stormweaver',
        29,
        { Life: 531, EnergyShield: 211, TotalDPS: 96.8289021, FireResist: -27 },
      ],
      ['z04il07a', 'Huntress', 'Amazon', 67, { Life: 2305, EnergyShield: 49, TotalDPS: 586.90524539887 }],
      [
        'x66mok0h',
        'Monk',
        'Martial Artist',
        94,
        { Life: 1583, EnergyShield: 2711, TotalDPS: 4237433.5497395 },
      ],
      [
        'c75wj0yu',
        'Witch',
        'Blood Mage',
        95,
        { Life: 1930, EnergyShield: 3043, TotalDPS: 28374.790067456, Spirit: 376 },
      ],
      ['ix9r0wd9', 'Warrior', 'Warbringer', 87, { Life: 2917, TotalDPS: 6550.7766692553, FireResist: 76 }],
      ['m2mv805p', 'Ranger', 'Deadeye', 88, { EnergyShield: 2987, TotalDPS: 762478.83992713, Spirit: 155 }],
    ];
    for (const [id, cls, asc, level, stats] of cases) {
      const b = parsePobCode(code(id));
      expect([b.className, b.ascendancy, b.level], id).toEqual([cls, asc, level]);
      expect(b.source).toBe('pob');
      for (const [k, v] of Object.entries(stats)) expect(b.stats[k], `${id} ${k}`).toBeCloseTo(v, 6);
    }
  });

  it('reads the stored minion stats under "Minion:" names', () => {
    const xml = decodePobCode(code('c75wj0yu')).replace(
      /(<Build [^>]*>)/,
      '$1<MinionStat stat="CombinedDPS" value="235283.45"/><MinionStat stat="Life" value="bad"/>',
    );
    const b = parsePobXml(xml);
    expect(b.stats['Minion:CombinedDPS']).toBe(235283.45);
    expect(b.stats['Minion:Life']).toBeUndefined();
    expect(b.stats.CombinedDPS).toBe(parsePobCode(code('c75wj0yu')).stats.CombinedDPS);
  });

  it('takes the active tree spec and item set, by id or by position', () => {
    // the second of two specs, and the third of five
    expect(parsePobCode(code('4s7us0qb')).tree?.nodes).toHaveLength(38);
    expect(parsePobCode(code('z04il07a')).tree?.nodes).toHaveLength(94);
    const witch = parsePobCode(code('c75wj0yu'));
    expect(witch.tree).toMatchObject({ version: '0_1', classId: 3, ascendancyId: 2 });
    expect(witch.tree?.nodes).toHaveLength(128);
    expect(Object.keys(witch.equipment).sort()).toEqual(
      [
        'amulet',
        'belt',
        'bodyArmour',
        'boots',
        'charm1',
        'gloves',
        'helmet',
        'ring1',
        'ring2',
        'weapon1',
        'weapon2',
      ].sort(),
    );
  });

  it('reads items with runes, enchants and implicits apart', () => {
    const gloves = parsePobCode(code('c75wj0yu')).equipment.gloves!;
    expect(gloves).toMatchObject({
      rarity: 'Unique',
      name: "Atziri's Acuity",
      base: 'Moulded Mitts',
      itemLevel: 78,
      quality: 20,
      levelReq: 33,
      socketed: ['Soul Core of Azcapa'],
      runes: ['10% increased Rarity of Items found'],
      implicits: [],
    });
    expect(gloves.explicits).toEqual([
      '99% increased Armour',
      '48% increased Critical Hit Chance',
      '+30 to Intelligence',
      'Leech from Critical Hits is instant',
    ]);
    expect(gloves.properties).toEqual(['Armour: 162']);
    const ring = parsePobCode(code('c75wj0yu')).equipment.ring2!;
    expect(ring).toMatchObject({ rarity: 'Rare', name: 'Oblivion Knot', base: 'Sapphire Ring' });
    expect(ring.implicits).toEqual(['+26% to Cold Resistance']);
    expect(ring.properties).toEqual(['Quality (Lightning Modifiers): +20%']);
    expect(ring.explicits[0]).toBe('27% increased Lightning Damage');
  });

  it('reads skill groups with their gems', () => {
    const b = parsePobCode(code('c75wj0yu'));
    const spark = b.skills.find((s) => s.gems.some((g) => g.name === 'Cast on Dodge'))!;
    expect(spark.gems.map((g) => [g.name, g.level, g.support])).toEqual([
      ['Cast on Dodge', 19, false],
      ['Spark', 3, false],
      ['Brutality', 1, true],
      ['Acceleration', 1, true],
      ['Chain', 1, true],
      ['Spark', 3, false],
    ]);
    expect(b.skills.find((s) => s.source === 'Tree:8415')?.gems[0]?.name).toBe('Life Remnants');
  });

  it('round-trips a build through its code and rejects what is not one', () => {
    const xml = decodePobCode(code('4s7us0qb'));
    expect(decodePobCode(encodePobCode(xml))).toBe(xml);
    expect(() => decodePobCode('not a code!')).toThrow(BuildCodeError);
    expect(() => decodePobCode(encodePobCode('<Other/>'))).toThrow(/does not hold/);
    expect(() => decodePobCode('eNrtPW1zm')).toThrow(/damaged/);
  });

  it('knows the sites that host build codes', () => {
    expect(buildLink('https://pobb.in/abc123')).toEqual({
      label: 'pobb.in',
      raw: 'https://pobb.in/pob/abc123',
    });
    expect(buildLink('https://maxroll.gg/poe2/pob/c75wj0yu')?.raw).toBe(
      'https://maxroll.gg/poe2/api/pob/c75wj0yu',
    );
    expect(buildLink('https://poe.ninja/poe2/pob/xyz')?.raw).toBe('https://poe.ninja/poe2/pob/raw/xyz');
    expect(buildLink('https://poe2db.tw/pob/q1')?.raw).toBe('https://poe2db.tw/pob/q1/raw');
    expect(buildLink('http://pastebin.com/AbC123')?.raw).toBe('https://pastebin.com/raw/AbC123');
    expect(buildLink('https://rentry.co/build')?.raw).toBe('https://rentry.co/paste/build/raw');
    expect(buildLink('https://evil.example/pobb.in/abc')).toBeNull();
    expect(classifyBuildInput(code('4s7us0qb'))).toBe('code');
    expect(classifyBuildInput('https://pobb.in/abc123')).toBe('link');
    expect(classifyBuildInput('hello')).toBe('unknown');
  });
});

describe('PoB items', () => {
  it('resolves ranges and drops lines of other variants', () => {
    expect(resolveRanges('+(10-20) to maximum Life', 0.5)).toBe('+15 to maximum Life');
    expect(resolveRanges('(1.5-2.5)% of Damage Leeched', 1)).toBe('2.5% of Damage Leeched');
    expect(resolveRanges('Adds (3-5) to (8-12) Fire Damage', 0)).toBe('Adds 3 to 8 Fire Damage');
    const item = parsePobItem(
      [
        'Rarity: UNIQUE',
        'Test Band',
        'Gold Ring',
        'Variant: Old',
        'Variant: New',
        'Selected Variant: 2',
        'Implicits: 1',
        '{tags:attribute}+(6-15) to all Attributes',
        '{variant:1}+10 to Strength',
        '{variant:2}{range:1}+(20-30) to Dexterity',
        '{crafted}+12% to Fire Resistance',
        'Corrupted',
      ].join('\n'),
    );
    expect(item.implicits).toEqual(['+11 to all Attributes']);
    expect(item.explicits).toEqual(['+30 to Dexterity', '+12% to Fire Resistance']);
    expect(item.corrupted).toBe(true);
    expect(allMods(item)).toHaveLength(3);
  });

  it('reads a magic item without a name line', () => {
    const it = parsePobItem(
      'Rarity: MAGIC\nSapphire Ring of the Hare\nItem Level: 40\nImplicits: 0\n+10 to Dexterity',
    );
    expect(it).toMatchObject({ rarity: 'Magic', name: '', base: 'Sapphire Ring of the Hare', itemLevel: 40 });
    expect(it.explicits).toEqual(['+10 to Dexterity']);
  });
});

describe('GGG character JSON', () => {
  const json = JSON.stringify({
    character: {
      name: 'Testchar',
      class: 'Stormweaver',
      league: 'Standard',
      level: 90,
      passives: { hashes: [11672, 47359] },
      equipment: [
        {
          inventoryId: 'BodyArmour',
          frameType: 2,
          name: 'Doom Weave',
          typeLine: "Expert Hexer's Robe",
          baseType: "Expert Hexer's Robe",
          ilvl: 82,
          properties: [
            { name: 'Quality', values: [['+20%', 1]] },
            { name: 'Energy Shield', values: [['312', 1]] },
          ],
          requirements: [{ name: 'Level', values: [['65', 0]] }],
          implicitMods: [],
          explicitMods: ['+56 to maximum Energy Shield', '+38% to Fire Resistance'],
          desecratedMods: ['+12 to Spirit'],
          runeMods: ['+10% to Cold Resistance'],
          socketedItems: [{ typeLine: 'Glacial Rune' }],
        },
        {
          inventoryId: 'Flask',
          x: 1,
          frameType: 0,
          typeLine: 'Ultimate Life Flask',
          baseType: 'Ultimate Life Flask',
        },
        { inventoryId: 'MainInventory', frameType: 0, typeLine: 'Scroll' },
      ],
    },
  });

  it('reads the character, its worn items and its passives', () => {
    const b = parseGggCharacter(json);
    expect(b).toMatchObject({ source: 'ggg', character: 'Testchar', className: 'Stormweaver', level: 90 });
    expect(b.tree?.nodes).toEqual([11672, 47359]);
    expect(Object.keys(b.equipment).sort()).toEqual(['bodyArmour', 'flask2']);
    expect(b.equipment.bodyArmour).toMatchObject({
      rarity: 'Rare',
      name: 'Doom Weave',
      base: "Expert Hexer's Robe",
      itemLevel: 82,
      quality: 20,
      levelReq: 65,
      properties: ['Energy Shield: 312'],
      explicits: ['+56 to maximum Energy Shield', '+38% to Fire Resistance', '+12 to Spirit'],
      runes: ['+10% to Cold Resistance'],
      socketed: ['Glacial Rune'],
    });
  });

  it('rejects JSON without a character', () => {
    expect(() => parseGggCharacter('{')).toThrow(/not character JSON/);
    expect(() => parseGggCharacter('{"items":[]}')).toThrow(/no character/);
  });
});

describe('slots and XML', () => {
  it('maps slot names of each source to one id', () => {
    expect(pobSlot('Ring 2')).toBe('ring2');
    expect(pobSlot('Flask 3')).toBe('flask3');
    expect(pobSlot('Weapon 1 Swap')).toBe('weapon1Swap');
    expect(pobSlot('Socket 1')).toBeNull();
    expect(gggSlot('Helm')).toBe('helmet');
    expect(gggSlot('Offhand2')).toBe('weapon2Swap');
    expect(gggSlot('Charm', 2)).toBe('charm3');
    expect(slotLabel('ring1')).toBe('Left ring');
    expect(slotLabel('flask2')).toBe('Flask 2');
  });

  it('parses elements, attributes, entities and CDATA, and rejects broken XML', () => {
    const el = parseXml(
      '<?xml version="1.0"?><!-- c --><A x="1 &amp; 2" y=\'q\'><B/>t&lt;x&#65;<![CDATA[<raw>]]></A>',
    );
    expect(el).toMatchObject({ name: 'A', attrs: { x: '1 & 2', y: 'q' }, text: 't<xA<raw>' });
    expect(el.children.map((c) => c.name)).toEqual(['B']);
    expect(() => parseXml('<A><B></A>')).toThrow(XmlError);
    expect(() => parseXml('<A>')).toThrow(/not closed/);
    expect(() => parseXml('<A/><B/>')).toThrow(/one root/);
    expect(() => parsePobXml('<Other/>')).toThrow(/not a Path of Building/);
  });
});
