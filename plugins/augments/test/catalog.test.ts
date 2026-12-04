import { describe, expect, it } from 'vitest';
import { buildCatalog, cleanLines, parseLimit } from '../src/shared/catalog';
import { files, fixtureCatalog } from './helpers';

describe('parseLimit', () => {
  it('reads a plain count and a group count', () => {
    expect(parseLimit('1')).toEqual({ max: 1, group: null, label: null });
    expect(parseLimit('1 [Ancient|Ancient Augment]')).toEqual({
      max: 1,
      group: 'Ancient',
      label: 'Ancient Augment',
    });
    expect(parseLimit('2 [Idol]')).toEqual({ max: 2, group: 'Idol', label: 'Idol' });
  });

  it('ignores a missing or broken limit', () => {
    expect(parseLimit(undefined)).toBeNull();
    expect(parseLimit('')).toBeNull();
    expect(parseLimit('many')).toBeNull();
    expect(parseLimit('0')).toBeNull();
  });
});

describe('cleanLines', () => {
  it('drops markup and splits printed lines', () => {
    expect(cleanLines(['+14% to [Resistances|Fire Resistance]', 'A\nB  c'])).toEqual([
      '+14% to Fire Resistance',
      'A',
      'B c',
    ]);
    expect(cleanLines(undefined)).toEqual([]);
  });
});

describe('buildCatalog', () => {
  const cat = fixtureCatalog('0.5.5', 7);
  const by = (name: string) => cat.augments.find((a) => a.name === name)!;

  it('keeps released augments with effects and drops placeholders', () => {
    expect(cat.version).toBe('0.5.5');
    expect(cat.builtAt).toBe(7);
    expect(cat.augments).toHaveLength(16);
    expect(cat.augments.some((a) => a.name.startsWith('['))).toBe(false);
  });

  it('reads names, families, levels, limits and art from both files', () => {
    const desert = by('Greater Desert Rune');
    expect(desert).toMatchObject({
      key: 'RuneFireGreater',
      family: 'rune',
      kind: 'Rune',
      level: 30,
      limit: null,
    });
    expect(desert.art).toMatch(/^Art\/2DItems\/Currency\/Runes\//);
    expect(by('Lesser Storm Rune').level).toBeNull();
    expect(by('Soul Core of Jiquani')).toMatchObject({
      family: 'soul-core',
      limit: { max: 1, group: null },
    });
    expect(by("Amanamu's Gaze")).toMatchObject({ family: 'other', kind: 'Abyssal Eye' });
    expect(by('Carved Cunning').limit).toEqual({ max: 1, group: 'Ancient', label: 'Ancient Augment' });
    expect(by('Legacy of Ashrend').limit?.group).toBe('AldursLegacy');
  });

  it('keeps each effect with its target and bonded lines', () => {
    const fire = by('Desert Rune').effects;
    expect(fire.map((e) => e.category)).toEqual(['Armour', 'Martial Weapon', 'Wand or Staff']);
    expect(fire[1]).toEqual({
      category: 'Martial Weapon',
      target: 'Martial Weapon',
      classes: [],
      lines: ['Adds 7 to 11 Fire Damage'],
      bonded: ['30% increased Ignite Magnitude'],
    });
    expect(by('Soul Core of Jiquani').effects[0]!.classes).toEqual(['Body Armours']);
  });

  it('sorts runes first, then by level and name', () => {
    const fams = cat.augments.map((a) => a.family);
    expect(fams.indexOf('soul-core')).toBeGreaterThan(fams.lastIndexOf('rune'));
    const runes = cat.augments.filter((a) => a.family === 'rune').map((a) => a.level ?? 0);
    expect(runes).toEqual([...runes].sort((a, b) => a - b));
  });

  it('refuses data without augments', () => {
    expect(() => buildCatalog({ ...files(), augments: {} }, null, 0)).toThrow(/no augments/);
  });
});
