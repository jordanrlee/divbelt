import { describe, expect, it } from 'vitest';
import { stripTags, template, uniqueTokens } from '../src/shared/tokens';

const matches = (token: string, line: string) => new RegExp(token).test(line.toLowerCase());

describe('template', () => {
  it('drops markup, lowercases and hashes numbers and ranges', () => {
    expect(stripTags('Monsters deal [Fire|Extra Fire] to [Hit]')).toBe('Monsters deal Extra Fire to Hit');
    expect(template('Monsters deal (5-9)% of Damage as Extra Fire')).toBe(
      'monsters deal #% of damage as extra fire',
    );
    expect(template('+(0.1-0.2) metres  to Dodge Roll')).toBe('+# metres to dodge roll');
    expect(template('-(4-3)% maximum Player Resistances')).toBe('-#% maximum player resistances');
  });
});

describe('uniqueTokens', () => {
  const groups = [
    { lines: ['Monsters deal (5-9)% of Damage as Extra Fire'] },
    { lines: ['Monsters deal (5-9)% of Damage as Extra Cold'] },
    { lines: ['Monsters deal (5-9)% of Damage as Extra Lightning'] },
    { lines: ['Area has patches of Ignited Ground'] },
  ];

  it('finds a fragment per group that matches its own line and no other', () => {
    const tokens = uniqueTokens(groups);
    tokens.forEach((t, i) => {
      groups.forEach((g, j) => expect(matches(t.text, g.lines[0]!.replace(/\(5-9\)/, '7'))).toBe(i === j));
      expect(t.text.length).toBeLessThanOrEqual(5);
      expect(t.exact).toBe(false);
    });
  });

  it('records where the fragment starts so a number can go on the right side', () => {
    const [fire] = uniqueTokens(groups);
    const main = template(groups[0]!.lines[0]!);
    expect(fire!.at).toBeGreaterThan(main.indexOf('#'));
  });

  it('avoids fragments that a noise line contains', () => {
    const plain = uniqueTokens([{ lines: ['Delirious fog'] }, { lines: ['Burning ground'] }]);
    const noisy = uniqueTokens(
      [{ lines: ['Delirious fog'] }, { lines: ['Burning ground'] }],
      ['Delirious', 'fog'],
    );
    expect(plain[0]!.text).toBe('del');
    expect(noisy[0]!.text).not.toMatch(/del|fog/);
    expect(matches(noisy[0]!.text, 'Delirious fog')).toBe(true);
    expect(matches(noisy[0]!.text, 'Delirious')).toBe(false);
  });

  it('anchors to the line end when only the ending is unique', () => {
    const [shrine] = uniqueTokens([
      { lines: ['Map contains an additional Shrine'] },
      { lines: ['Map contains an additional Shrines bonus'] },
    ]);
    expect(shrine!.text.endsWith('$')).toBe(true);
    expect(matches(shrine!.text, 'Map contains an additional Shrine')).toBe(true);
    expect(matches(shrine!.text, 'Map contains an additional Shrines bonus')).toBe(false);
  });

  it('falls back to the whole line when another line contains it', () => {
    const [inner, outer] = uniqueTokens([
      { lines: ['Monsters are fast'] },
      { lines: ['Monsters are fast and strong'] },
      { lines: ['Very Monsters are fast'] },
    ]);
    expect(outer!.exact).toBe(false);
    expect(inner).toEqual({ text: '^monsters are fast$', at: 0, exact: true });
  });

  it('writes numbers in a whole-line fallback as digit runs', () => {
    const [a] = uniqueTokens([
      { lines: ['Gain 5 Rage'] },
      { lines: ['Gain 5 Rage on kill'] },
      { lines: ['Always Gain 5 Rage'] },
    ]);
    expect(a!.text).toBe('^gain \\d+ rage$');
    expect(matches(a!.text, 'Gain 12 Rage')).toBe(true);
  });

  it('keeps fragments free of regex characters and edge spaces', () => {
    const tokens = uniqueTokens([
      { lines: ['+(20-24)% Monster Elemental Resistances'] },
      { lines: ['Players are Cursed'] },
    ]);
    for (const t of tokens) expect(t.text).toMatch(/^\^?[a-z][a-z ',]*[a-z]\$?$/);
  });
});
