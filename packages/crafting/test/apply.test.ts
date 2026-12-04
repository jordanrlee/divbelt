import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/apply';
import { actionOdds } from '../src/odds';
import { families, simulatePlan } from '../src/plan';
import { pickWeighted, rollSlot, seededRng } from '../src/rng';
import { data, item, mod } from './fixtures';

const must = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => {
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r as Extract<T, { ok: true }>;
};

describe('seeded random source', () => {
  it('repeats for a seed and stays in range', () => {
    const a = seededRng(42);
    const b = seededRng(42);
    const xs = Array.from({ length: 5 }, () => a.next());
    expect(xs).toEqual(Array.from({ length: 5 }, () => b.next()));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it('picks by weight and rolls on the decimal grid', () => {
    const rng = seededRng(1);
    expect(pickWeighted(rng, [0, 0])).toBe(-1);
    expect(pickWeighted(rng, [0, 5])).toBe(1);
    const v = rollSlot(rng, 2.1, 3, 1);
    expect(v).toBeGreaterThanOrEqual(2.1);
    expect(v).toBeLessThanOrEqual(3);
    expect(Math.round(v * 10)).toBeCloseTo(v * 10, 9);
  });
});

describe('applying actions', () => {
  it('transmutation makes a magic item with one mod whose values sit in its ranges', () => {
    const r = must(
      applyAction(data, item('Iron Ring', 1, 'normal'), { action: 'transmute' }, seededRng(3)),
    ).result;
    expect(r.state.rarity).toBe('magic');
    expect(r.state.mods).toHaveLength(1);
    const m = data.mod(r.state.mods[0]!.modId!)!;
    const slots = m.lines.flatMap((l) => l.slots);
    r.state.mods[0]!.values.forEach((v, i) => {
      expect(v).toBeGreaterThanOrEqual(slots[i]!.min);
      expect(v).toBeLessThanOrEqual(slots[i]!.max);
    });
  });

  it('gives the same item for the same seed and leaves the input alone', () => {
    const start = item('Iron Ring', 30, 'rare', [mod('IncreasedLife1'), mod('FireResist1')]);
    const copy = JSON.parse(JSON.stringify(start));
    const a = must(applyAction(data, start, { action: 'chaos' }, seededRng(9))).result.state;
    const b = must(applyAction(data, start, { action: 'chaos' }, seededRng(9))).result.state;
    expect(a).toEqual(b);
    expect(start).toEqual(copy);
    expect(a.mods).toHaveLength(2);
  });

  it('transmutation over 20000 seeded uses lands near the exact 6300/17200 prefix share', () => {
    const rng = seededRng(2024);
    let prefixes = 0;
    for (let i = 0; i < 20000; i++) {
      const r = must(applyAction(data, item('Iron Ring', 1, 'normal'), { action: 'transmute' }, rng)).result;
      if (r.state.mods[0]!.affix === 'prefix') prefixes++;
    }
    expect(Math.abs(prefixes / 20000 - 6300 / 17200)).toBeLessThan(0.015);
  });

  it('divine rerolls values and keeps fractured values', () => {
    const start = item('Iron Ring', 30, 'rare', [
      mod('IncreasedLife2', { fractured: true }),
      mod('FireResist2'),
      mod('Strength2'),
    ]);
    const seen = new Set<number>();
    const rng = seededRng(5);
    for (let i = 0; i < 20; i++) {
      const s = must(applyAction(data, start, { action: 'divine' }, rng)).result.state;
      expect(s.mods[0]!.values).toEqual([20]);
      seen.add(s.mods[1]!.values[0]!);
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('fracturing marks one mod and annulment then leaves it alone', () => {
    const start = item('Iron Ring', 1, 'rare', [
      mod('IncreasedLife1'),
      mod('IncreasedMana1'),
      mod('FireResist1'),
      mod('Strength1'),
    ]);
    const f = must(applyAction(data, start, { action: 'fracture' }, seededRng(11))).result;
    expect(f.state.mods.filter((m) => m.fractured)).toHaveLength(1);
    let s = f.state;
    const rng = seededRng(12);
    for (let i = 0; i < 3; i++) s = must(applyAction(data, s, { action: 'annul' }, rng)).result.state;
    expect(s.mods).toEqual([f.state.mods[f.fractured!]]);
  });

  it('refuses with the reasons when the action does not fit', () => {
    expect(applyAction(data, item('Iron Ring', 1, 'normal'), { action: 'exalt' }, seededRng(1))).toEqual({
      ok: false,
      reasons: ['Exalted Orb needs a rare item.'],
    });
  });
});

describe('plans', () => {
  // Exact: transmute gives Strength1 with 1000/17200; a prefix (6300/17200) leaves augment 1000/10900.
  // (1000/17200)(1 + 6300/10900) = (1000/17200)(17200/10900) = 1000/10900.
  const strength = { family: data.mod('Strength1')!.family, minLevel: 1 };
  const steps = [{ action: 'transmute' }, { action: 'augment' }];

  it('Monte Carlo of transmute then augment lands near the exact 1000/10900', () => {
    const r = simulatePlan(data, item('Iron Ring', 1, 'normal'), steps, [strength], {
      runs: 20000,
      seed: 77,
    });
    expect(Math.abs(r.success - 1000 / 10900)).toBeLessThan(0.01);
    expect(r.steps[0]).toMatchObject({ reached: 1, blocked: 0 });
    expect(Math.abs(r.steps[0]!.progress - 1000 / 17200)).toBeLessThan(0.008);
  });

  it('is reproducible for a seed', () => {
    const a = simulatePlan(data, item('Iron Ring', 1, 'normal'), steps, [strength], { runs: 500, seed: 5 });
    const b = simulatePlan(data, item('Iron Ring', 1, 'normal'), steps, [strength], { runs: 500, seed: 5 });
    expect(a).toEqual(b);
  });

  it('stops a run at a step that cannot be used', () => {
    const r = simulatePlan(data, item('Iron Ring', 1, 'normal'), [{ action: 'exalt' }], [strength], {
      runs: 10,
      seed: 1,
    });
    expect(r.steps[0]).toEqual({ reached: 1, blocked: 1, progress: 0 });
    expect(r.success).toBe(0);
  });

  it('a plan through a reveal picks the target when offered, near the exact chance of the odds', () => {
    const start = item('Iron Ring', 1, 'rare', [mod('IncreasedLife1'), mod('FireResist1')]);
    const exact = actionOdds(data, start, { action: 'bone-preserved-collarbone' }, [strength]).target!
      .progress;
    const r = simulatePlan(
      data,
      start,
      [{ action: 'bone-preserved-collarbone' }, { action: 'reveal' }],
      [strength],
      { runs: 20000, seed: 3 },
    );
    expect(Math.abs(r.success - exact)).toBeLessThan(0.012);
  });
});

describe('families', () => {
  it('groups tiers best first and lists prefixes before suffixes', () => {
    const base = data.base('Gold Ring')!;
    const fams = families(data, base);
    const life = fams.find((f) => f.key === data.mod('IncreasedLife1')!.family)!;
    expect(life.label).toBe('+# to maximum Life');
    expect(life.tiers[0]!.level).toBeGreaterThan(life.tiers.at(-1)!.level);
    expect(life.tiers.at(-1)!.modId).toBe('IncreasedLife1');
    const firstSuffix = fams.findIndex((f) => f.affix === 'suffix');
    expect(fams.slice(firstSuffix).every((f) => f.affix === 'suffix')).toBe(true);
    expect(fams.some((f) => f.desecrated)).toBe(true);
  });
});
