import { describe, expect, it } from 'vitest';
import { emotionsFrom, notablesFrom, shortName, type RawTree } from '../src/shared/repoe';
import { StatTexts, type StatDescription } from '../src/shared/stat-text';
import bases from './fixtures/base-items.json';
import passiveText from './fixtures/passive-stat-descriptions.json';
import statText from './fixtures/stat-descriptions.json';
import tree from './fixtures/tree.json';

const texts = () =>
  new StatTexts([passiveText as unknown as StatDescription[], statText as unknown as StatDescription[]]);

describe('emotionsFrom', () => {
  it('reads the amulet emotions in game order and skips jewel-only and other currency', () => {
    const list = emotionsFrom(bases);
    expect(list.map((e) => e.short)).toEqual([
      'Ire',
      'Guilt',
      'Greed',
      'Paranoia',
      'Envy',
      'Disgust',
      'Despair',
      'Fear',
      'Suffering',
      'Isolation',
      'Melancholy',
      'Ferocity',
      'Contempt',
    ]);
    expect(list.filter((e) => e.family === 'regular')).toHaveLength(10);
    expect(list.filter((e) => e.family === 'potent')).toHaveLength(3);
    expect(list[0]).toEqual({
      key: 'DistilledEmotion1',
      name: 'Diluted Liquid Ire',
      short: 'Ire',
      family: 'regular',
      rank: 1,
      art: 'Art/2DItems/Currency/DistilledEmotions/DilutedDistilledIre.dds',
    });
    expect(list.some((e) => e.name.startsWith('Ancient'))).toBe(false);
    expect(list.some((e) => e.name === 'Instilling Orb')).toBe(false);
  });

  it('shortens emotion names', () => {
    expect(shortName('Concentrated Liquid Isolation')).toBe('Isolation');
    expect(shortName('Potent Liquid Contempt')).toBe('Contempt');
    expect(shortName('Odd Item')).toBe('Odd Item');
  });
});

describe('notablesFrom', () => {
  it('keeps placed main-tree notables with their stat text, sorted by name', () => {
    const list = notablesFrom(tree as unknown as RawTree, texts());
    expect(list.map((n) => n.name)).toEqual([
      'Brain Freeze',
      'Chronomancy',
      'Heartstopping',
      'Paragon',
      'Quick Recovery',
      'Revenge',
    ]);
    expect(list.find((n) => n.name === 'Paragon')).toEqual({
      hash: 20686,
      name: 'Paragon',
      lines: ['+5% to Quality of all Skills', '+5 to all Attributes'],
    });
    expect(list.find((n) => n.name === 'Brain Freeze')!.lines).toEqual([
      '20% increased Cold Damage',
      'Enemies Frozen by you have -8% to Cold Resistance',
    ]);
  });

  it('skips keystones, ascendancy notables, small passives and notables off the tree', () => {
    const names = notablesFrom(tree as unknown as RawTree, texts()).map((n) => n.name);
    expect(names).not.toContain("Zealot's Oath");
    expect(names).not.toContain('Gathering Winds');
    expect(names).not.toContain('Shock Chance');
    expect(names).not.toContain('Abasement');
  });
});
