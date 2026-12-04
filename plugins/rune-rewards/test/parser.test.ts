import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { normalizeText, parseRow, tierOf } from '../src/shared/parser';
import { readLines } from '../src/shared/read';
import type { OcrFixture } from '../src/shared/types';
import { PANELS } from './fixtures/panels';

const names = (text: string) => parseRow(text).map((r) => [r.count, r.name]);

describe('normalizeText', () => {
  it('fixes misread counts, quotes and spaces', () => {
    expect(normalizeText('lx  Divine Orb')).toBe('1x Divine Orb');
    expect(normalizeText('IX Divine Orb')).toBe('1x Divine Orb');
    expect(normalizeText('lOx Chaos Orb')).toBe('10x Chaos Orb');
    expect(normalizeText('1O x Chaos Orb')).toBe('10x Chaos Orb');
    expect(normalizeText('2 X Regal Orb')).toBe('2x Regal Orb');
    expect(normalizeText('3× Regal Orb')).toBe('3x Regal Orb');
    expect(normalizeText('3xGreater Regal Orb')).toBe('3x Greater Regal Orb');
    expect(normalizeText('Uhtred’s Omen')).toBe("Uhtred's Omen");
  });

  it('fixes words OCR misreads on the panel', () => {
    expect(normalizeText('Chaos 0rb')).toBe('Chaos Orb');
    expect(normalizeText('Orb Of Alchemy')).toBe('Orb of Alchemy');
    expect(normalizeText('Rare Unique Itern')).toBe('Rare Unique Item');
    expect(normalizeText('Sklil: Fireball')).toBe('Skill: Fireball');
    expect(normalizeText('Supp0rt: Fork')).toBe('Support: Fork');
  });

  it('leaves names that only look like counts alone', () => {
    expect(normalizeText('Ox Horn')).toBe('Ox Horn');
    expect(normalizeText('Orb of Chance')).toBe('Orb of Chance');
  });
});

describe('parseRow', () => {
  it('reads a count and a name', () => {
    expect(parseRow('3x Greater Exalted Orb')).toEqual([
      {
        raw: '3x Greater Exalted Orb',
        name: 'Greater Exalted Orb',
        count: 3,
        tier: 'greater',
        highTier: false,
        priceable: true,
      },
    ]);
  });

  it('counts one when the row has no count and keeps the high tier flag', () => {
    expect(parseRow('Masterwork Rune', true)).toMatchObject([
      { name: 'Masterwork Rune', count: 1, highTier: true },
    ]);
  });

  it('splits two rewards that OCR merged into one line', () => {
    expect(names('2x Orb of Augmentation 4x Regal Orb')).toEqual([
      [2, 'Orb of Augmentation'],
      [4, 'Regal Orb'],
    ]);
    expect(names('Divine Orb Exalted Orb')).toEqual([
      [1, 'Divine Orb'],
      [1, 'Exalted Orb'],
    ]);
  });

  it('marks generic rewards as having no single price', () => {
    expect(parseRow('Unique Helmet')[0]?.priceable).toBe(false);
    expect(parseRow('Rare Unique Item')[0]?.priceable).toBe(false);
    expect(parseRow('Uncut Spirit Gem')[0]?.priceable).toBe(false);
    expect(parseRow('2x Divine Orb')[0]?.priceable).toBe(true);
  });

  it('ignores the panel title, symbols and noise', () => {
    expect(parseRow('Runeshape Combination')).toEqual([]);
    expect(parseRow('Ruweshape CoOiwat10N')).toEqual([]);
    expect(parseRow('@ .')).toEqual([]);
    expect(names('* 2x Divine Orb .')).toEqual([[2, 'Divine Orb']]);
  });

  it('drops a reward repeated in one row', () => {
    expect(names('Divine Orb Divine Orb')).toEqual([[1, 'Divine Orb']]);
  });

  it('reads the tier from the name', () => {
    expect(tierOf('Perfect Chaos Orb')).toBe('perfect');
    expect(tierOf('lesser exalted orb')).toBe('lesser');
    expect(tierOf('Chaos Orb')).toBeNull();
  });
});

const recorded = (): OcrFixture[] => {
  const dir = join(__dirname, 'fixtures', 'ocr');
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as OcrFixture);
};

describe('recorded OCR panels', () => {
  it.each([...PANELS, ...recorded()].map((f) => [f.name, f] as const))('%s', (_name, f) => {
    const { rewards } = readLines(f.lines, f.gameHeight);
    expect(rewards.map((r) => ({ name: r.name, count: r.count }))).toEqual(f.expected);
  });
});
