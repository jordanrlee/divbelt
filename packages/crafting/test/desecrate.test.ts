import { describe, expect, it } from 'vitest';
import { applyAction, chooseReveal, revealOptions } from '../src/apply';
import { actionOdds } from '../src/odds';
import { seededRng } from '../src/rng';
import type { ItemMod } from '../src/types';
import { data, item, makeData, mod, pOf } from './fixtures';

/** RePoE weights only: every mod has weight 1, so reveal chances count mods. */
const repoe = makeData({ weights: null });
const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 10);
const hidden = (affix: 'prefix' | 'suffix', minLevel = 0): ItemMod => ({
  modId: null,
  affix,
  values: [],
  desecrated: true,
  hidden: { bone: 'preserved', minLevel },
});

describe('desecration', () => {
  // An ilvl 1 rare Iron Ring with IncreasedLife1 and FireResist1 has 7 open prefixes and 11 open suffixes.
  const rare = () => item('Iron Ring', 1, 'rare', [mod('IncreasedLife1'), mod('FireResist1')]);
  const strength = { family: data.mod('Strength1')!.family, minLevel: 1 };

  it('the hidden side follows pool weight: prefixes 6300 - 1000 = 5300, suffixes 10900 - 1000 = 9900', () => {
    const o = actionOdds(data, rare(), { action: 'bone-preserved-collarbone' });
    expect(o.allowed).toBe(true);
    close(o.sides.prefix, 5300 / 15200);
    close(o.sides.suffix, 9900 / 15200);
    expect(o.estimate).toBe(true);
  });

  it('with RePoE weights the side counts mods: prefix 7/18, suffix 11/18', () => {
    const o = actionOdds(repoe, rare(), { action: 'bone-preserved-collarbone' });
    close(o.sides.prefix, 7 / 18);
    close(o.sides.suffix, 11 / 18);
  });

  it('necromancy forces the side', () => {
    const o = actionOdds(data, rare(), {
      action: 'bone-preserved-collarbone',
      omens: ['dextral-necromancy'],
    });
    close(o.sides.suffix, 1);
  });

  it('target through the reveal with RePoE weights: 11/18 suffix x 3 options of 11 = 1/6', () => {
    const o = actionOdds(repoe, rare(), { action: 'bone-preserved-collarbone' }, [strength]);
    close(o.target!.progress, (11 / 18) * (3 / 11));
  });

  it('bones fit their item class, gnawed bones need ilvl 64 or less, one desecrated mod per item', () => {
    expect(actionOdds(data, rare(), { action: 'bone-preserved-jawbone' }).reasons).toEqual([
      'Preserved Jawbone does not fit this item class.',
    ]);
    const high = item('Gold Ring', 82, 'rare', [mod('IncreasedLife1')]);
    expect(actionOdds(data, high, { action: 'bone-gnawed-collarbone' }).reasons).toEqual([
      'Gnawed Collarbone needs item level 64 or less.',
    ]);
    const twice = item('Iron Ring', 1, 'rare', [mod('IncreasedLife1'), hidden('suffix')]);
    expect(actionOdds(data, twice, { action: 'bone-preserved-collarbone' }).reasons).toEqual([
      'The item already has a desecrated mod.',
    ]);
  });
});

describe('reveal', () => {
  it('with RePoE weights three different suffix groups of 12: each suffix is offered with 3/12', () => {
    const it = item('Iron Ring', 1, 'rare', [mod('IncreasedLife1'), hidden('suffix')]);
    const o = actionOdds(repoe, it, { action: 'reveal' });
    expect(o.offers).toHaveLength(12);
    close(pOf(o.offers, 'Strength1'), 3 / 12);
  });

  it('abyssal echoes gives a second look: 1 - (1 - p)^2 for one target', () => {
    const it = item('Iron Ring', 1, 'rare', [mod('IncreasedLife1'), hidden('suffix')]);
    const strength = { family: data.mod('Strength1')!.family, minLevel: 1 };
    close(actionOdds(repoe, it, { action: 'reveal' }, [strength]).target!.progress, 1 / 4);
    close(
      actionOdds(repoe, it, { action: 'reveal', omens: ['abyssal-echoes'] }, [strength]).target!.progress,
      1 - (3 / 4) ** 2,
    );
    const p = actionOdds(data, it, { action: 'reveal' }, [strength]).target!.progress;
    close(
      actionOdds(data, it, { action: 'reveal', omens: ['abyssal-echoes'] }, [strength]).target!.progress,
      1 - (1 - p) ** 2,
    );
  });

  it('with no desecrated mod open at ilvl 1 every option comes from the base pool: 3 offers in all', () => {
    const it = item('Iron Ring', 1, 'rare', [mod('IncreasedLife1'), hidden('suffix')]);
    const o = actionOdds(data, it, { action: 'reveal' });
    close(
      o.offers.reduce((a, c) => a + c.p, 0),
      3,
    );
    expect(o.offers.every((c) => data.mod(c.modId)!.domain === 'item')).toBe(true);
  });

  it('the first option is desecrated, each later one with 1/6: 1 + 2/6 = 4/3 desecrated offers, 5/3 base', () => {
    const it = item('Gold Ring', 82, 'rare', [mod('IncreasedLife1'), hidden('suffix')]);
    const o = actionOdds(data, it, { action: 'reveal' });
    const sum = (domain: string) =>
      o.offers.filter((c) => data.mod(c.modId)!.domain === domain).reduce((a, c) => a + c.p, 0);
    close(sum('desecrated'), 4 / 3);
    close(sum('item'), 5 / 3);
    // the 15 ring desecrated suffixes share weight 1, so the first option alone gives each 1/15
    const desecrated = o.offers.filter((c) => data.mod(c.modId)!.domain === 'desecrated');
    expect(desecrated).toHaveLength(15);
    for (const c of desecrated) expect(c.p).toBeGreaterThan(1 / 15);
  });

  it('a lord omen makes the first offer a mod of that lord, so its offers add up to 1 or more', () => {
    const it = item('Gold Ring', 82, 'rare', [mod('IncreasedLife1'), hidden('suffix')]);
    const o = actionOdds(data, it, { action: 'reveal', omens: ['sovereign'] });
    const ulaman = o.offers.filter((c) => data.mod(c.modId)!.lord === 'ulaman').reduce((a, c) => a + c.p, 0);
    expect(ulaman).toBeGreaterThanOrEqual(1 - 1e-9);
    const plain = actionOdds(data, it, { action: 'reveal' });
    const before = plain.offers
      .filter((c) => data.mod(c.modId)!.lord === 'ulaman')
      .reduce((a, c) => a + c.p, 0);
    expect(before).toBeLessThan(1);
  });

  it('an ancient bone reveal offers only mods of level 40 or more', () => {
    const it = item('Gold Ring', 82, 'rare', [mod('IncreasedLife1'), hidden('prefix', 40)]);
    const o = actionOdds(data, it, { action: 'reveal' });
    expect(o.offers.length).toBeGreaterThan(3);
    expect(o.offers.every((c) => data.mod(c.modId)!.level >= 40)).toBe(true);
  });

  it('bone, reveal options and the pick give a revealed desecrated mod', () => {
    const start = item('Gold Ring', 82, 'rare', [mod('IncreasedLife1'), mod('FireResist1')]);
    const rng = seededRng(7);
    const used = applyAction(data, start, { action: 'bone-ancient-collarbone' }, rng);
    if (!used.ok) throw new Error(used.reasons.join());
    const h = used.result.state.mods.find((m) => m.hidden)!;
    expect(h.hidden).toEqual({ bone: 'ancient', minLevel: 40 });
    const offered = revealOptions(data, used.result.state, [], rng);
    if (!offered.ok) throw new Error(offered.reasons.join());
    expect(offered.options).toHaveLength(3);
    const groups = offered.options.flatMap((id) => data.mod(id)!.groups);
    expect(new Set(groups).size).toBe(groups.length);
    expect(offered.options.every((id) => data.mod(id)!.affix === h.affix)).toBe(true);
    const done = chooseReveal(data, used.result.state, offered.options[1]!, rng);
    if (!done.ok) throw new Error(done.reasons.join());
    const revealed = done.state.mods.find((m) => m.modId === offered.options[1]);
    expect(revealed).toMatchObject({ desecrated: true, affix: h.affix });
    expect(done.state.mods.some((m) => m.hidden)).toBe(false);
  });
});
