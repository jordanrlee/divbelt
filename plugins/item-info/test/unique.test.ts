import { describe, expect, it } from 'vitest';
import { corruptionFacts, lowFirst } from '../src/main/corruption';
import { describeUnique, labelled, requirementsText, type UniqueSource } from '../src/main/describe';
import { ninjaIndex, realData } from './fixtures';

const source = (name: string): UniqueSource => {
  const detail = ninjaIndex.uniqueDetail(name);
  return detail ? { detail } : { detail: null, league: 'Forbidden Rites', error: null };
};
const unique = (name: string) => describeUnique(name, 1, realData, source(name));
const base = (name: string) => realData.bases.forUnique(name)!;

describe('describeUnique with real data', () => {
  it('shows Sine Aequo with its base, requirements, mods, flavour text and corruption', () => {
    const { result, art } = unique('Sine Aequo');
    expect(art).toBe('Art/2DItems/Armours/Gloves/Uniques/SineAequo.dds');
    expect(result).toMatchObject({
      state: 'done',
      source: 'unique',
      name: 'Sine Aequo',
      baseType: 'Grand Manchettes',
      rarity: 'unique',
      itemClass: 'Gloves',
    });
    expect(result.base).toMatchObject({
      requirements: 'Level 65, 32 Str, 32 Dex, 32 Int',
      size: '2 x 2',
      implicits: [],
    });
    expect(result.base!.properties).toEqual([
      { label: 'Armour', value: '150-180' },
      { label: 'Evasion rating', value: '135-162' },
      { label: 'Energy shield', value: '42-51' },
      { label: 'Also on', value: 'Runemastered Grand Manchettes', wide: true },
    ]);
    expect(result.unique).toEqual({
      lines: [
        { text: '(10-15)% increased Skill Speed', kind: 'explicit', optional: false, continued: false },
        {
          text: '(150-200)% increased Armour, Evasion and Energy Shield',
          kind: 'explicit',
          optional: false,
          continued: false,
        },
        {
          text: 'Immobilise enemies at 50% buildup instead of 100%',
          kind: 'explicit',
          optional: false,
          continued: false,
        },
        {
          text: '(30-49)% increased Damage against Immobilised Enemies',
          kind: 'explicit',
          optional: false,
          continued: false,
        },
      ],
      flavour: ['The greatest warrior of his era fought with honour.'],
      missing: null,
    });
    expect(result.corruption?.sources.map((s) => s.name)).toEqual([
      'Vaal Orb',
      "Architect's Orb",
      'Vaal Cultivation Orb',
      "Vaal Armourer's Infuser",
    ]);
    expect(result.corruption?.sources[1]?.text).toBe(
      'Modifies a Corrupted Equipment or Jewel item unpredictably or destroys it',
    );
  });

  it('lists the Vaal Orb enchantments that fit the gloves, low end of each range first', () => {
    const { enchants } = unique('Sine Aequo').result.corruption!;
    expect(enchants).toEqual([
      '(10-20)% reduced Attribute Requirements',
      'Damage Penetrates (10-15)% Fire Resistance',
      'Damage Penetrates (10-15)% Cold Resistance',
      'Damage Penetrates (10-15)% Lightning Resistance',
      'Break (10-15)% increased Armour',
      '(5-10)% increased Quantity of Gold Dropped by Slain Enemies',
      '+1 to Maximum Frenzy Charges',
      '+1 to Level of all Melee Skills',
    ]);
  });

  it('keeps the wrapped line of a mod with its mod and marks lines not on every copy', () => {
    const lines = unique('From Nothing').result.unique!.lines;
    expect(lines.slice(0, 2)).toEqual([
      {
        text: 'Passives in Radius of Ancestral Bond can be Allocated',
        kind: 'explicit',
        optional: true,
        continued: false,
      },
      { text: 'without being connected to your tree', kind: 'explicit', optional: true, continued: true },
    ]);
    const props = unique('From Nothing').result.base!.properties;
    expect(props).toEqual([
      { label: 'Limited to', value: '1' },
      { label: 'Radius', value: 'Small' },
    ]);
  });

  it('shows a granted skill and the bases a unique comes on', () => {
    const { result } = unique('Svalinn');
    const skill = result.unique!.lines.find((l) => l.kind === 'skill');
    expect(skill?.text).toMatch(/^Grants Skill: Level \(\d+-\d+\) Cast on Block$/);
    expect(result.base!.properties.find((p) => p.label === 'Also on')?.value).toMatch(
      /Crucible Tower Shield/,
    );
  });

  it("shows a charm's effect with its properties", () => {
    const { result } = unique('For Utopia');
    expect(result.itemClass).toBe('Charms');
    expect(result.base!.properties).toContainEqual({
      label: 'Effect',
      value: 'Cannot be Stunned',
      wide: true,
    });
    expect(result.unique!.lines.map((l) => l.kind)).toEqual(['implicit', 'explicit']);
    expect(result.corruption).toEqual({ sources: [], enchants: [] });
  });

  it('finds a base only uniques use', () => {
    const { result } = unique('Undying Hate');
    expect(result.baseType).toBe('Timeless Jewel');
    expect(result.base?.itemClass).toBe('Jewels');
    expect(result.corruption?.enchants).toContain('+(4-6) to Strength');
  });

  it("uses the unique's other base when the game data lacks the listed one", () => {
    const detail = { ...ninjaIndex.uniqueDetail('Sine Aequo')!, baseType: 'Unknown Gloves' };
    detail.otherBases = ['Grand Manchettes'];
    const { result } = describeUnique('Sine Aequo', 3, realData, { detail });
    expect(result.base?.itemClass).toBe('Gloves');
    expect(result.corruption?.enchants).toContain('+1 to Maximum Frenzy Charges');
  });

  it('says when poe.ninja could not be reached', () => {
    const { result } = describeUnique('The Wailing Wall', 2, realData, {
      detail: null,
      league: null,
      error: 'offline',
    });
    expect(result).toMatchObject({ state: 'done', name: 'The Wailing Wall', itemClass: 'Shields' });
    expect(result.unique?.missing).toBe(
      "The unique's mods come from poe.ninja, which could not be reached: offline",
    );
  });
});

describe('corruption rules', () => {
  const names = (b: string, isUnique: boolean) =>
    corruptionFacts(base(b), isUnique, realData).sources.map((s) => s.name);

  it('keeps the printed lines of a currency description', () => {
    const c = corruptionFacts(base('Iron Ring'), true, realData).sources;
    expect(c.find((s) => s.name === 'Vaal Catalysing Infuser')?.text).toBe(
      'Improves the quality of a ring or amulet,\nexceeding maximum quality by up to 10% with a chance of Corrupting it',
    );
  });

  it('offers the rare-only currency to a base, never to a unique', () => {
    expect(names('Iron Ring', false)).toEqual([
      'Vaal Orb',
      "Architect's Orb",
      'Vaal Catalysing Infuser',
      "Kamasa's Orb of Sacrifice",
      'Vaal Siphoner',
    ]);
    expect(names('Iron Ring', true)).toEqual([
      'Vaal Orb',
      "Architect's Orb",
      'Vaal Cultivation Orb',
      'Vaal Catalysing Infuser',
    ]);
  });

  it('matches weapons, shields and jewels to their currency', () => {
    expect(names('Shortbow', false)).toContain("Vaal Blacksmith's Infuser");
    expect(names('Shortbow', false)).toContain("Yaomac's Orb of Sacrifice");
    expect(names('Crucible Tower Shield', false)).toContain("Kopec's Orb of Sacrifice");
    expect(names('Emerald', false)).toEqual(['Vaal Orb', "Architect's Orb", "Yugul's Orb of Sacrifice"]);
  });

  it('never offers leftover currency from the other game', () => {
    expect(realData.currencies.has('Tainted Chaos Orb')).toBe(true);
    for (const b of ['Iron Ring', 'Shortbow', 'Emerald', 'Ultimate Life Flask'])
      expect(names(b, false)).not.toContain('Tainted Chaos Orb');
  });

  it('gives flasks and charms no corruption the data backs', () => {
    expect(corruptionFacts(base('Ultimate Life Flask'), true, realData)).toEqual({
      sources: [],
      enchants: [],
    });
  });
});

describe('unique helpers', () => {
  it('reads poe.ninja label lines', () => {
    expect(labelled('[Armour]: (76-95)')).toEqual({ label: 'Armour', value: '76-95' });
    expect(labelled('[Evasion|Evasion Rating]: 68')).toEqual({ label: 'Evasion rating', value: '68' });
    expect(labelled('Physical Damage: (7-10)-(14-19)')).toEqual({
      label: 'Physical damage',
      value: '(7-10)-(14-19)',
    });
    expect(labelled('no label')).toBeNull();
  });

  it('writes requirements the way base facts do', () => {
    expect(requirementsText(['Level: 65', '[Strength|Str]: 32', '[Intelligence|Int]: 32'])).toBe(
      'Level 65, 32 Str, 32 Int',
    );
    expect(requirementsText([])).toBeNull();
  });

  it('puts the low end of a range first', () => {
    expect(lowFirst('(20-10)% reduced Attribute Requirements')).toBe(
      '(10-20)% reduced Attribute Requirements',
    );
    expect(lowFirst('(-25-25)% faster')).toBe('(-25-25)% faster');
  });
});
