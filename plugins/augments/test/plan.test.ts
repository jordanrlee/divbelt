import { describe, expect, it } from 'vitest';
import {
  augmentView,
  cleanPlan,
  detectSockets,
  fits,
  limitProblem,
  limitText,
  limitWarnings,
  linesIn,
  newPlan,
  resizeSockets,
  statLine,
  sumLines,
} from '../src/shared/plan';
import { MAX_COMPARE, MAX_SOCKETS } from '../src/shared/types';
import { fixtureCatalog, viewsFor } from './helpers';

const cat = fixtureCatalog();
const byKey = new Map(cat.augments.map((a) => [a.key, a]));
const by = (name: string) => cat.augments.find((a) => a.name === name)!;

describe('statLine', () => {
  it('keeps the text and groups signs into one stat shape', () => {
    expect(statLine('+14% to Fire Resistance')).toEqual({
      text: '+14% to Fire Resistance',
      shape: '#% to fire resistance',
      label: '+#% to Fire Resistance',
      value: 14,
    });
    expect(statLine('-10 Physical Damage taken from Attack Hits').shape).toBe(
      statLine('+5 Physical Damage taken from Attack Hits').shape,
    );
    expect(statLine('Cannot be Ignited').value).toBeNull();
  });
});

describe('effects in a slot', () => {
  it('picks the lines of the categories that cover the slot', () => {
    expect(linesIn(by('Desert Rune'), 'Body Armour')).toEqual({
      lines: ['+14% to Fire Resistance'],
      bonded: ['+20 to maximum Life', '+20 to maximum Mana'],
    });
    expect(linesIn(by('Desert Rune'), 'Staff').lines).toEqual(['Gain 8% of Damage as Extra Fire Damage']);
    expect(fits(by('Desert Rune'), 'Sceptre')).toBe(false);
    expect(fits(by("Serle's Triumph"), 'Sceptre')).toBe(true);
    expect(fits(by('Soul Core of Jiquani'), 'Helmet')).toBe(false);
  });

  it('builds a view with the limit in plain words', () => {
    const v = augmentView(by('Carved Cunning'), 'Boots', { icon: 'x', price: null })!;
    expect(v.limit).toBe('1 Ancient Augment per item');
    expect(v.icon).toBe('x');
    expect(v.lines[0]!.text).toMatch(/Onslaught/);
    expect(limitText(by('Soul Core of Jiquani'))).toBe('1 per item');
    expect(limitText(by('Desert Rune'))).toBeNull();
    expect(augmentView(by('Carved Cunning'), 'Wand', { icon: null, price: null })).toBeNull();
  });
});

describe('limits', () => {
  it('refuses a second copy of a one-per-item augment', () => {
    const sockets = ['SoulCoreMaxLife', null];
    expect(limitProblem(byKey, sockets, 1, 'SoulCoreMaxLife')).toBe(
      'An item can hold only 1 Soul Core of Jiquani.',
    );
    expect(limitProblem(byKey, sockets, 0, 'SoulCoreMaxLife')).toBeNull();
    expect(limitProblem(byKey, sockets, 1, 'RuneFire')).toBeNull();
  });

  it('counts a shared group across different augments', () => {
    const sockets = ['RuneOlrothsLegacyAshrend', null];
    expect(limitProblem(byKey, sockets, 1, 'RuneOlrothsLegacyBlackbraid')).toMatch(
      /only 1 Aldur's Legacy\. Replace/,
    );
    expect(limitWarnings(byKey, ['RuneOlrothsLegacyAshrend', 'RuneOlrothsLegacyBlackbraid'])).toEqual([
      "Only 1 Aldur's Legacy per item; the plan has 2.",
    ]);
    expect(limitWarnings(byKey, ['SoulCoreMaxLife', 'SoulCoreMaxLife', 'RuneFire'])).toEqual([
      'Only 1 Soul Core of Jiquani per item; the plan has 2.',
    ]);
    expect(limitWarnings(byKey, ['RuneFire', 'RuneFire'])).toEqual([]);
  });
});

describe('sumLines', () => {
  it('adds lines of the same stat and keeps the rest', () => {
    expect(
      sumLines([
        '+14% to Fire Resistance',
        '+14% to Fire Resistance',
        'Adds 7 to 11 Fire Damage',
        'Adds 13 to 16 Fire Damage',
        'Cannot be Ignited',
        'Cannot be Ignited',
        '-10 Physical Damage taken from Attack Hits',
        '-10 Physical Damage taken from Attack Hits',
        '1.5% increased Speed',
        '1.25% increased Speed',
      ]),
    ).toEqual([
      '+28% to Fire Resistance',
      'Adds 20 to 27 Fire Damage',
      'Cannot be Ignited',
      '-20 Physical Damage taken from Attack Hits',
      '2.75% increased Speed',
    ]);
  });
});

describe('plans', () => {
  it('starts with the sockets of the slot', () => {
    expect(newPlan('Helmet')).toEqual({ slot: 'Helmet', sockets: [null], item: null, compare: [] });
    expect(newPlan('Nope').slot).toBe('Body Armour');
    expect(resizeSockets(['a', 'b', 'c'], 2)).toEqual(['a', 'b']);
    expect(resizeSockets(['a'], 3)).toEqual(['a', null, null]);
    expect(resizeSockets([], 0)).toHaveLength(1);
    expect(resizeSockets([], 99)).toHaveLength(MAX_SOCKETS);
  });

  it('cleans a stored plan', () => {
    expect(cleanPlan(null)).toEqual(newPlan());
    expect(cleanPlan({ slot: 'Ring' })).toEqual(newPlan());
    const p = cleanPlan({
      slot: 'Bow',
      sockets: ['RuneFire', 5, '', null],
      item: { baseType: 'Short Bow', rarity: 'weird', socketLines: ['a', 3], unknownLines: -2 },
      compare: ['a', 'a', 'b', 'c', 'd', 'e', 7],
    });
    expect(p.sockets).toEqual(['RuneFire', null, null, null]);
    expect(p.item).toEqual({
      name: null,
      baseType: 'Short Bow',
      rarity: 'normal',
      socketLines: ['a'],
      unknownLines: 0,
    });
    expect(p.compare).toEqual(['a', 'b', 'c', 'd'].slice(0, MAX_COMPARE));
    expect(cleanPlan({ slot: 'Bow', sockets: [] }).sockets).toEqual([null, null]);
  });
});

describe('detectSockets', () => {
  const armour = viewsFor('Body Armour');

  it('finds repeated and mixed augments from the socketed lines', () => {
    expect(detectSockets(['+28% to Fire Resistance'], armour, 2)).toEqual({
      sockets: ['RuneFire', 'RuneFire'],
      unknown: 0,
    });
    expect(detectSockets(['+18% to Fire Resistance', '+10% to Lightning Resistance'], armour, 3)).toEqual({
      sockets: ['RuneFireGreater', 'RuneLightningLesser', null],
      unknown: 0,
    });
  });

  it('takes a multi-line augment once', () => {
    expect(
      detectSockets(['Cannot be Ignited', '-10 Physical Damage taken from Attack Hits'], armour, 2),
    ).toEqual({ sockets: ['RuneOlrothsLegacyAshrend', null], unknown: 0 });
  });

  it('counts lines no single augment explains and never overfills', () => {
    expect(detectSockets(['+15% to Fire Resistance'], armour, 2)).toEqual({
      sockets: [null, null],
      unknown: 1,
    });
    expect(detectSockets(['+42% to Fire Resistance', '+10% to Lightning Resistance'], armour, 2)).toEqual({
      sockets: ['RuneFire', 'RuneFire'],
      unknown: 1,
    });
  });
});
