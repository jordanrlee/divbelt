import { describe, expect, it } from 'vitest';
import { checkRecipe, cleanCount, cleanOwned, cleanRecipes, comboKey, sortKeys } from '../src/shared/recipes';
import type { Recipe, RecipeView } from '../src/shared/types';
import { filterRecipes, statusText, statusTone } from '../src/shared/view';
import { fixtureSnapshot, keysByShort } from './helpers';

const snap = fixtureSnapshot();
const k = keysByShort(snap);
const notables = new Map(snap.notables.map((n) => [n.hash, n]));
const paragon = snap.notables.find((n) => n.name === 'Paragon')!;
const chrono = snap.notables.find((n) => n.name === 'Chronomancy')!;
let next = 0;
const newId = () => `r${++next}`;

describe('checkRecipe', () => {
  it('saves a recipe with its emotions in game order', () => {
    const res = checkRecipe(
      { notable: paragon.hash, emotions: [k.Envy, k.Ire, k.Melancholy] },
      [],
      notables,
      snap.emotions,
      newId,
    );
    expect(res).toEqual({
      ok: true,
      recipe: { id: 'r1', notable: paragon.hash, name: 'Paragon', emotions: [k.Ire, k.Envy, k.Melancholy] },
    });
  });

  it('asks for a notable and three known emotions', () => {
    expect(checkRecipe(null, [], notables, snap.emotions, newId)).toEqual({
      ok: false,
      problem: 'The recipe is not valid.',
    });
    expect(checkRecipe({ notable: 1, emotions: [] }, [], notables, snap.emotions, newId)).toEqual({
      ok: false,
      problem: 'Pick a notable.',
    });
    expect(
      checkRecipe({ notable: paragon.hash, emotions: [k.Ire, k.Ire] }, [], notables, snap.emotions, newId),
    ).toEqual({
      ok: false,
      problem: 'Pick three emotions.',
    });
    expect(
      checkRecipe(
        { notable: paragon.hash, emotions: [k.Ire, k.Ire, 'Nope'] },
        [],
        notables,
        snap.emotions,
        newId,
      ),
    ).toEqual({ ok: false, problem: 'Pick three emotions.' });
  });

  it('refuses a second recipe for a notable and the same emotions for two notables', () => {
    const saved: Recipe[] = [
      { id: 'a', notable: paragon.hash, name: 'Paragon', emotions: [k.Ire!, k.Guilt!, k.Greed!] },
    ];
    expect(
      checkRecipe(
        { notable: paragon.hash, emotions: [k.Envy, k.Envy, k.Envy] },
        saved,
        notables,
        snap.emotions,
        newId,
      ),
    ).toEqual({ ok: false, problem: 'Paragon already has a recipe.' });
    expect(
      checkRecipe(
        { notable: chrono.hash, emotions: [k.Greed, k.Ire, k.Guilt] },
        saved,
        notables,
        snap.emotions,
        newId,
      ),
    ).toEqual({ ok: false, problem: 'These emotions already give Paragon.' });
  });

  it('edits a recipe in place by id', () => {
    const saved: Recipe[] = [
      { id: 'a', notable: paragon.hash, name: 'Paragon', emotions: [k.Ire!, k.Guilt!, k.Greed!] },
    ];
    const res = checkRecipe(
      { id: 'a', notable: paragon.hash, emotions: [k.Ire, k.Guilt, k.Envy] },
      saved,
      notables,
      snap.emotions,
      newId,
    );
    expect(res.ok && res.recipe.id).toBe('a');
  });
});

describe('stored data', () => {
  it('keeps only well-formed recipes', () => {
    const good = { id: 'a', notable: 1, name: 'X', emotions: ['a', 'b', 'c'] };
    expect(cleanRecipes([good, { ...good, emotions: ['a'] }, { ...good, notable: '1' }, null, 4])).toEqual([
      good,
    ]);
    expect(cleanRecipes('nope')).toEqual([]);
  });

  it('keeps whole positive counts under the cap', () => {
    expect(cleanOwned({ a: 3, b: 0, c: -2, d: 2.7, e: 'x', f: 1e9 })).toEqual({ a: 3, d: 2, f: 99_999 });
    expect(cleanOwned([1, 2])).toEqual({});
    expect(cleanCount(Number.NaN)).toBe(0);
  });

  it('orders and compares emotion sets', () => {
    expect(sortKeys([k.Contempt!, k.Fear!, k.Ire!], snap.emotions)).toEqual([k.Ire, k.Fear, k.Contempt]);
    expect(comboKey(['b', 'a', 'a'])).toBe(comboKey(['a', 'b', 'a']));
  });
});

describe('view text', () => {
  const view = (over: Partial<RecipeView>): RecipeView => ({
    id: 'a',
    notable: paragon.hash,
    name: 'Paragon',
    lines: paragon.lines,
    emotions: [k.Ire!, k.Ire!, k.Envy!],
    status: 'ready',
    missing: [],
    upgrades: 0,
    cost: null,
    missingCost: null,
    stale: false,
    onBuild: false,
    ...over,
  });

  it('says what a recipe needs in one sentence', () => {
    expect(statusText(view({}), snap.emotions)).toBe('Ready');
    expect(statusText(view({ status: 'upgrade', upgrades: 1 }), snap.emotions)).toBe(
      'Ready after 1 bench upgrade',
    );
    expect(statusText(view({ status: 'upgrade', upgrades: 4 }), snap.emotions)).toBe(
      'Ready after 4 bench upgrades',
    );
    expect(
      statusText(
        view({
          status: 'missing',
          missing: [
            { key: k.Ire!, count: 2 },
            { key: k.Envy!, count: 1 },
          ],
        }),
        snap.emotions,
      ),
    ).toBe('Missing 2 Ire, 1 Envy');
    expect(statusTone(view({ status: 'missing' }))).toBe('dim');
  });

  it('filters by notable, effect and emotion words', () => {
    const list = [
      view({}),
      view({
        id: 'b',
        name: 'Chronomancy',
        lines: chrono.lines,
        emotions: [k.Fear!, k.Fear!, k.Fear!],
        status: 'missing',
      }),
    ];
    expect(filterRecipes(list, 'skill effect', snap.emotions, false).map((r) => r.id)).toEqual(['b']);
    expect(filterRecipes(list, 'concentrated', snap.emotions, false).map((r) => r.id)).toEqual(['b']);
    expect(filterRecipes(list, 'para', snap.emotions, false).map((r) => r.id)).toEqual(['a']);
    expect(filterRecipes(list, '', snap.emotions, true).map((r) => r.id)).toEqual(['a']);
  });
});
