import { describe, expect, it } from 'vitest';
import { benchChain, benchUpgrades, planRecipe, priceOf, tally } from '../src/shared/plan';
import { fixtureSnapshot, keysByShort } from './helpers';

const { emotions } = fixtureSnapshot();
const k = keysByShort();

describe('planRecipe', () => {
  it('is ready when the owned counts cover the recipe', () => {
    const plan = planRecipe([k.Ire!, k.Ire!, k.Envy!], { [k.Ire!]: 2, [k.Envy!]: 1 }, emotions, true);
    expect(plan).toEqual({ status: 'ready', missing: [], upgrades: 0 });
  });

  it('lists what is missing without bench upgrades', () => {
    const plan = planRecipe([k.Ire!, k.Ire!, k.Envy!], { [k.Ire!]: 1 }, emotions, false);
    expect(plan.status).toBe('missing');
    expect(plan.missing).toEqual([
      { key: k.Ire, count: 1 },
      { key: k.Envy, count: 1 },
    ]);
  });

  it('covers a shortfall with bench upgrades from the emotion below', () => {
    const plan = planRecipe(
      [k.Guilt!, k.Greed!, k.Greed!],
      { [k.Ire!]: 3, [k.Guilt!]: 4, [k.Greed!]: 1 },
      emotions,
      true,
    );
    expect(plan).toEqual({ status: 'upgrade', missing: [], upgrades: 1 });
  });

  it('chains upgrades through several ranks and keeps the recipe needs', () => {
    // one Greed from three Guilt, two of those Guilt from six Ire
    const owned = { [k.Ire!]: 6, [k.Guilt!]: 1 };
    expect(planRecipe([k.Greed!, k.Ire!, k.Ire!], owned, emotions, true).status).toBe('missing');
    expect(planRecipe([k.Greed!], { ...owned, [k.Ire!]: 6 }, emotions, true)).toEqual({
      status: 'upgrade',
      missing: [],
      upgrades: 3,
    });
  });

  it('never makes potent emotions or crosses into them on the bench', () => {
    const lots = Object.fromEntries(emotions.filter((e) => e.family === 'regular').map((e) => [e.key, 99]));
    const plan = planRecipe([k.Melancholy!, k.Isolation!, k.Isolation!], lots, emotions, true);
    expect(plan.status).toBe('missing');
    expect(plan.missing).toEqual([{ key: k.Melancholy, count: 1 }]);
    expect(
      planRecipe([k.Melancholy!, k.Isolation!], { ...lots, [k.Melancholy!]: 1 }, emotions, true).status,
    ).toBe('ready');
  });

  it('treats negative or missing counts as zero', () => {
    expect(planRecipe([k.Ire!], { [k.Ire!]: -4 }, emotions, true).missing).toEqual([
      { key: k.Ire, count: 1 },
    ]);
  });
});

describe('benchUpgrades', () => {
  it('works top down through the chain', () => {
    const chain = benchChain(emotions);
    expect(chain.map((e) => e.short)).toEqual([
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
    ]);
    expect(benchUpgrades(tally([k.Paranoia!]), { [k.Ire!]: 27 }, chain)).toBe(13);
    expect(benchUpgrades(tally([k.Paranoia!]), { [k.Ire!]: 26 }, chain)).toBeNull();
  });
});

describe('priceOf', () => {
  it('adds unit prices and gives null when one is unknown or the list is empty', () => {
    const price = (key: string) => (key === 'a' ? 0.5 : key === 'b' ? 2 : null);
    expect(
      priceOf(
        [
          { key: 'a', count: 2 },
          { key: 'b', count: 1 },
        ],
        price,
      ),
    ).toBe(3);
    expect(
      priceOf(
        [
          { key: 'a', count: 1 },
          { key: 'c', count: 1 },
        ],
        price,
      ),
    ).toBeNull();
    expect(priceOf([], price)).toBeNull();
  });
});
