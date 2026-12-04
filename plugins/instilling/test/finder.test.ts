import { describe, expect, it } from 'vitest';
import { parseTree } from '@divbelt/tree';
import { emotionFor, finderNotables, matchScore, searchNotables, spaced } from '../src/shared/finder';
import gggTree from './fixtures/ggg-tree.json';
import { fixtureSnapshot } from './helpers';

// cut from GGG's tree export: the nodes around Tribal Fury, and Split the Earth with its neighbours
const tree = parseTree(gggTree);
const notables = finderNotables(tree);
const names = (q: string) => searchNotables(notables, q).map((n) => n.name);

describe('notable finder', () => {
  it('lists main tree notables with stat text and recipe', () => {
    const fury = notables.find((n) => n.name === 'Tribal Fury')!;
    expect(fury).toEqual({
      hash: 750,
      name: 'Tribal Fury',
      lines: ['Strikes deal Splash Damage'],
      recipe: ['ConcentratedLiquidIsolation', 'DilutedLiquidIre', 'ConcentratedLiquidIsolation'],
    });
    expect(notables.every((n) => tree.nodes.get(n.hash)!.kind === 'notable')).toBe(true);
    expect(notables.every((n) => n.name === n.name.trim())).toBe(true);
  });

  it('finds Tribal Fury by its name and by its stat text, first', () => {
    expect(names('Tribal Fury')[0]).toBe('Tribal Fury');
    expect(names('tribal')[0]).toBe('Tribal Fury');
    expect(names('TRIBAL   fury')).toEqual(['Tribal Fury']);
    expect(names('Strikes deal splash damage')).toEqual(['Tribal Fury', 'Split the Earth']);
    expect(names('splash')).toEqual(['Split the Earth', 'Tribal Fury']);
    expect(names('no such notable')).toEqual([]);
    expect(names('   ')).toEqual([]);
  });

  it('ranks exact names over starts, parts of names, then stat text', () => {
    const n = (name: string, lines: string[] = []) => ({ name, lines });
    const q = 'fury';
    expect(matchScore(n('Fury'), q)).toBeGreaterThan(matchScore(n('Fury Unbound'), q));
    expect(matchScore(n('Fury Unbound'), q)).toBeGreaterThan(matchScore(n('Tribal Fury'), q));
    expect(matchScore(n('Tribal Fury'), q)).toBeGreaterThan(matchScore(n('Other', ['Gain Fury']), q));
    expect(matchScore(n('Other', ['Gain Fury on hit']), 'gain fury')).toBeGreaterThan(
      matchScore(n('Other', ['Fury: gain it']), 'gain fury'),
    );
    expect(matchScore(n('Other', ['Strike Skills deal more']), 'strikes')).toBeGreaterThan(0);
  });

  it('puts notables with a recipe first among equal matches and caps the list', () => {
    const list = [
      { hash: 1, name: 'Alpha Fury', lines: [], recipe: null },
      { hash: 2, name: 'Beta Fury', lines: [], recipe: ['LiquidEnvy', 'LiquidEnvy', 'LiquidEnvy'] },
    ];
    expect(searchNotables(list, 'fury').map((n) => n.hash)).toEqual([2, 1]);
    expect(searchNotables(list, 'fury', 1)).toHaveLength(1);
  });

  it('maps recipe tokens to emotions', () => {
    const emotions = fixtureSnapshot().emotions;
    expect(emotionFor('ConcentratedLiquidIsolation', emotions)!.name).toBe('Concentrated Liquid Isolation');
    expect(emotionFor('DilutedLiquidIre', emotions)!.name).toBe('Diluted Liquid Ire');
    expect(emotionFor('NewLiquidJoy', emotions)).toBeUndefined();
    expect(spaced('NewLiquidJoy')).toBe('New Liquid Joy');
  });
});
