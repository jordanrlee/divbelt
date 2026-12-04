import { describe, expect, it } from 'vitest';
import { ASCENDANCY_CLASS } from '@divbelt/characters';
import { filterByLeague, groupByClass, inLeague, leaguesOf, updatedText } from '../src/shared/characters';
import { buildsUrl, checkNinjaUrl, CLASSES, isAscendancy, leagueSlug } from '../src/shared/classes';
import { character } from './fakes';

describe('classes and links', () => {
  it('lists every class once with all its ascendancies', () => {
    expect(CLASSES.map((c) => c.name)).toEqual([
      'Warrior',
      'Mercenary',
      'Monk',
      'Ranger',
      'Witch',
      'Sorceress',
      'Huntress',
      'Druid',
    ]);
    expect(CLASSES.flatMap((c) => c.ascendancies).sort()).toEqual(Object.keys(ASCENDANCY_CLASS).sort());
    expect(CLASSES.find((c) => c.name === 'Witch')!.ascendancies).toEqual([
      'Infernalist',
      'Blood Mage',
      'Lich',
    ]);
  });

  it('knows ascendancies and nothing else', () => {
    expect(isAscendancy('Lich')).toBe(true);
    expect(isAscendancy('Witch')).toBe(false);
    expect(isAscendancy('toString')).toBe(false);
  });

  it('turns a league name into its poe.ninja slug', () => {
    expect(leagueSlug('Runes of Aldur')).toBe('runesofaldur');
    expect(leagueSlug('Standard')).toBe('standard');
    expect(leagueSlug('  Hardcore  Runes of Aldur ')).toBe('hardcorerunesofaldur');
  });

  it('builds the builds page link for an ascendancy', () => {
    expect(buildsUrl('Runes of Aldur', 'Titan')).toBe(
      'https://poe.ninja/poe2/builds/runesofaldur?class=Titan',
    );
    expect(buildsUrl('Runes of Aldur', 'Smith of Kitava')).toBe(
      'https://poe.ninja/poe2/builds/runesofaldur?class=Smith%20of%20Kitava',
    );
    expect(buildsUrl('a/b?c', 'Lich')).toBe('https://poe.ninja/poe2/builds/a%2Fb%3Fc?class=Lich');
  });

  it('accepts only https poe.ninja links', () => {
    const good = buildsUrl('Standard', 'Lich');
    expect(checkNinjaUrl(good)).toEqual({ ok: true, value: good });
    for (const bad of [
      'http://poe.ninja/poe2/builds/standard',
      'https://poe.ninja.evil.com/poe2',
      'https://evil.com/?poe.ninja',
      'https://user@poe.ninja/poe2',
      'javascript:alert(1)',
      'not a link',
    ])
      expect(checkNinjaUrl(bad).ok).toBe(false);
  });
});

describe('character lists', () => {
  const chars = [
    character('Shield', { className: 'Warbringer', level: 80 }),
    character('Spark', { className: 'Stormweaver', level: 92, league: 'Standard', leagueSlug: 'standard' }),
    character('Fresh', { className: 'Warrior', level: 3, league: 'Standard', leagueSlug: 'standard' }),
    character('Big', { className: 'Titan', level: 95 }),
    character('Odd', { className: 'Mystery', level: 10 }),
    character('Blank', { className: '', level: 1 }),
  ];

  it('groups characters under their base class in class order, highest level first', () => {
    const groups = groupByClass(chars);
    expect(groups.map((g) => [g.baseClass, g.characters.map((c) => c.name)])).toEqual([
      ['Warrior', ['Big', 'Shield', 'Fresh']],
      ['Sorceress', ['Spark']],
      ['Mystery', ['Odd']],
      ['Unknown class', ['Blank']],
    ]);
    expect(groupByClass([])).toEqual([]);
  });

  it('lists leagues and filters by one', () => {
    expect(leaguesOf(chars)).toEqual(['Runes of Aldur', 'Standard']);
    expect(filterByLeague(chars, 'Standard').map((c) => c.name)).toEqual(['Spark', 'Fresh']);
    expect(filterByLeague(chars, '')).toHaveLength(chars.length);
  });

  it('matches the app league by name or slug', () => {
    expect(inLeague(chars[0]!, 'Runes of Aldur')).toBe(true);
    expect(
      inLeague(
        character('X', { league: 'Runes of Aldur (PL1)', leagueSlug: 'runesofaldur' }),
        'Runes of Aldur',
      ),
    ).toBe(true);
    expect(inLeague(chars[1]!, 'Runes of Aldur')).toBe(false);
    expect(inLeague(chars[0]!, '')).toBe(false);
  });

  it('says how old the list is', () => {
    const now = 10 * 86_400_000;
    expect(updatedText(null, now)).toBe('Not loaded yet');
    expect(updatedText(now - 10_000, now)).toBe('Updated just now');
    expect(updatedText(now - 5 * 60_000, now)).toBe('Updated 5 min ago');
    expect(updatedText(now - 3 * 3_600_000, now)).toBe('Updated 3 h ago');
    expect(updatedText(now - 3 * 86_400_000, now)).toBe('Updated 3 d ago');
  });
});
