import { BuildParseError, type BuildSnapshot } from '@divbelt/build';
import { describe, expect, it } from 'vitest';
import { classLine, splitClass, withAscendancy } from '../src/shared/classes';
import { characterPath, importCharacterJson, parseCharacterList } from '../src/shared/ggg';
import {
  addImport,
  buildKey,
  isBuild,
  itemsOf,
  MAX_HISTORY,
  removeImport,
  toView,
} from '../src/shared/history';
import { characterUrl } from '../src/shared/ninja';
import { characterJson, characterList } from './fixtures';

const build = (character: string, importedAt: number, over: Partial<BuildSnapshot> = {}): BuildSnapshot => ({
  source: 'ggg',
  origin: 'Pasted character JSON',
  character,
  className: 'Warrior',
  ascendancy: 'Titan',
  level: 90,
  stats: {},
  equipment: {},
  tree: null,
  skills: [],
  notes: '',
  importedAt,
  ...over,
});

describe('classes', () => {
  it('splits an ascendancy into base class and ascendancy', () => {
    expect(splitClass('Blood Mage')).toEqual({ className: 'Witch', ascendancy: 'Blood Mage' });
    expect(splitClass('Witch')).toEqual({ className: 'Witch', ascendancy: '' });
    expect(splitClass('toString')).toEqual({ className: 'toString', ascendancy: '' });
  });

  it('keeps a build that already has an ascendancy', () => {
    const b = build('A', 1, { className: 'Titan', ascendancy: 'Titan' });
    expect(withAscendancy(b)).toBe(b);
    expect(withAscendancy(build('A', 1, { className: 'Titan', ascendancy: '' }))).toMatchObject({
      className: 'Warrior',
      ascendancy: 'Titan',
    });
  });

  it('writes the class line', () => {
    expect(classLine({ className: 'Warrior', ascendancy: 'Titan', level: 92 })).toBe('Titan, level 92');
    expect(classLine({ className: '', ascendancy: '', level: 1 })).toBe('Unknown class, level 1');
  });
});

describe('GGG character data', () => {
  it('reads the character list, highest level first, without nameless entries', () => {
    expect(parseCharacterList(characterList())).toEqual([
      { name: 'Testchar', className: 'Warrior', ascendancy: 'Titan', level: 92, league: 'Runes of Aldur' },
      { name: 'Lowchar', className: 'Witch', ascendancy: '', level: 12, league: 'Standard' },
    ]);
  });

  it('refuses an answer without a list', () => {
    expect(() => parseCharacterList({})).toThrow('The answer has no character list.');
    expect(() => parseCharacterList(null)).toThrow();
  });

  it('builds the character path with the name escaped', () => {
    expect(characterPath('Test char')).toBe('/character/poe2/Test%20char');
  });

  it('imports character JSON with its ascendancy and worn items', () => {
    const b = importCharacterJson(JSON.stringify(characterJson()), 'Pasted character JSON');
    expect(b).toMatchObject({
      source: 'ggg',
      origin: 'Pasted character JSON',
      character: 'Testchar',
      className: 'Warrior',
      ascendancy: 'Titan',
      level: 92,
    });
    expect(Object.keys(b.equipment).sort()).toEqual(['bodyArmour', 'flask2', 'helmet', 'weapon1']);
    expect(b.tree?.nodes).toEqual([1, 2, 3]);
  });

  it('explains JSON that is not a character', () => {
    expect(() => importCharacterJson('nope', 'x')).toThrow(BuildParseError);
    expect(() => importCharacterJson('{"a":1}', 'x')).toThrow('The JSON has no character in it.');
  });
});

describe('import history', () => {
  it('puts the newest first and keeps ten', () => {
    let list: BuildSnapshot[] = [];
    for (let i = 0; i < 12; i++) list = addImport(list, build(`C${i}`, i));
    expect(list).toHaveLength(MAX_HISTORY);
    expect(list[0]!.character).toBe('C11');
    expect(list.at(-1)!.character).toBe('C2');
  });

  it('replaces an older import of the same character from the same place', () => {
    let list = addImport([], build('A', 1));
    list = addImport(list, build('B', 2));
    list = addImport(list, build('A', 3));
    expect(list.map((b) => [b.character, b.importedAt])).toEqual([
      ['A', 3],
      ['B', 2],
    ]);
    list = addImport(list, build('A', 4, { origin: 'Path of Exile account' }));
    expect(list).toHaveLength(3);
  });

  it('removes by key', () => {
    const list = [build('A', 1), build('B', 2)];
    expect(removeImport(list, buildKey(list[0]!)).map((b) => b.character)).toEqual(['B']);
    expect(removeImport(list, 'unknown')).toHaveLength(2);
  });

  it('checks stored builds', () => {
    expect(isBuild(build('A', 1))).toBe(true);
    expect(isBuild({ source: 'ggg', level: 1 })).toBe(false);
    expect(isBuild(null)).toBe(false);
  });

  it('lists items in character sheet order with labels', () => {
    const b = importCharacterJson(JSON.stringify(characterJson()), 'x');
    expect(itemsOf(b).map((i) => [i.label, i.rarity, i.name || i.base])).toEqual([
      ['Weapon', 'Normal', 'Wooden Club'],
      ['Helmet', 'Rare', 'Doom Visor'],
      ['Body armour', 'Unique', 'Test Shell'],
      ['Flask 2', 'Magic', 'Ultimate Life Flask'],
    ]);
    expect(toView(b).key).toBe(buildKey(b));
  });
});

describe('poe.ninja links', () => {
  it('links a character page with the account in its dash form', () => {
    expect(characterUrl('Tester#1234', 'runesofaldur', 'Test char')).toBe(
      'https://poe.ninja/poe2/builds/runesofaldur/character/Tester-1234/Test%20char',
    );
  });

  it('falls back to the profile page without a league, and refuses a bad tag', () => {
    expect(characterUrl('Tester-1234', '', 'Testchar')).toBe('https://poe.ninja/poe2/profile/Tester-1234');
    expect(characterUrl('nope', 'standard', 'Testchar')).toBeNull();
  });
});
