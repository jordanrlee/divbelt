import { describe, expect, it } from 'vitest';
import { CLASSES, heatmapUrl, isValidPick, leagueSlug, parseBuildLeagues, pickFor } from '../src/shared/url';

// The shape of poe.ninja's index state, cut to the fields the tool reads.
const indexState = {
  economyLeagues: [{ name: 'Runes of Aldur', url: 'runesofaldur' }],
  buildLeagues: [
    { name: 'Runes of Aldur', url: 'runesofaldur', isPrivate: false },
    { name: 'HC Runes of Aldur', url: 'runesofaldurhc', isPrivate: false },
    { name: 'SSF Forbidden Rites', url: 'forbiddenritesssf', isPrivate: false },
    { name: 'Hidden', url: 'hidden', isPrivate: true },
    { name: 'Bad', url: '../x' },
    { url: 'noname' },
  ],
};

describe('heatmap URL', () => {
  it('opens the builds page of a league filtered to an ascendancy with the heatmap', () => {
    expect(heatmapUrl('runesofaldur', { className: 'Witch', ascendancy: 'Blood Mage' })).toBe(
      'https://poe.ninja/poe2/builds/runesofaldur?class=Blood+Mage&heatmap=true',
    );
  });

  it('uses the base class when any ascendancy is picked', () => {
    expect(heatmapUrl('standard', { className: 'Monk', ascendancy: '' })).toBe(
      'https://poe.ninja/poe2/builds/standard?class=Monk&heatmap=true',
    );
  });

  it('escapes the league slug and the class', () => {
    expect(heatmapUrl('a b', { className: 'X&Y', ascendancy: '' })).toBe(
      'https://poe.ninja/poe2/builds/a%20b?class=X%26Y&heatmap=true',
    );
  });
});

describe('leagues', () => {
  it('reads the public build leagues with safe slugs', () => {
    expect(parseBuildLeagues(indexState)).toEqual([
      { name: 'Runes of Aldur', slug: 'runesofaldur' },
      { name: 'HC Runes of Aldur', slug: 'runesofaldurhc' },
      { name: 'SSF Forbidden Rites', slug: 'forbiddenritesssf' },
    ]);
    expect(parseBuildLeagues(null)).toEqual([]);
    expect(parseBuildLeagues({ buildLeagues: 'x' })).toEqual([]);
  });

  it('uses the listed slug, which differs from the name for hardcore and SSF leagues', () => {
    const list = parseBuildLeagues(indexState);
    expect(leagueSlug('HC Runes of Aldur', list)).toBe('runesofaldurhc');
    expect(leagueSlug('ssf forbidden rites', list)).toBe('forbiddenritesssf');
    expect(leagueSlug('runesofaldur', list)).toBe('runesofaldur');
  });

  it('falls back to the name in lower case without spaces', () => {
    expect(leagueSlug('Runes of Aldur', [])).toBe('runesofaldur');
    expect(leagueSlug('Standard', [])).toBe('standard');
  });
});

describe('class picks', () => {
  it('lists the eight classes with every ascendancy', () => {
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
    expect(CLASSES.flatMap((c) => c.ascendancies)).toHaveLength(20);
  });

  it('accepts a class with any or one of its own ascendancies', () => {
    expect(isValidPick({ className: 'Witch', ascendancy: '' })).toBe(true);
    expect(isValidPick({ className: 'Witch', ascendancy: 'Lich' })).toBe(true);
    expect(isValidPick({ className: 'Witch', ascendancy: 'Titan' })).toBe(false);
    expect(isValidPick({ className: 'Nope', ascendancy: '' })).toBe(false);
    expect(isValidPick({ className: 'Witch' })).toBe(false);
    expect(isValidPick(null)).toBe(false);
  });

  it('reads a build class that holds a base class or an ascendancy', () => {
    expect(pickFor('Warrior', 'Titan')).toEqual({ className: 'Warrior', ascendancy: 'Titan' });
    expect(pickFor('Titan')).toEqual({ className: 'Warrior', ascendancy: 'Titan' });
    expect(pickFor('Ranger')).toEqual({ className: 'Ranger', ascendancy: '' });
    expect(pickFor('Unknown')).toBeNull();
    expect(pickFor('constructor')).toBeNull();
  });
});
