import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseFilter } from '@divbelt/filter';
import { reviewDiff } from '../src/shared/diff';
import { applyProfile, baseFilter } from '../src/shared/layers';
import { emptyProfile } from '../src/shared/profiles';
import { mergeMoves, proposeMoves, tierFamilies, toUnit } from '../src/shared/tiers';
import type { Profile, TierMove, TierRule } from '../src/shared/types';
import { rulesIn } from '../src/shared/views';

const TIERS = readFileSync(join(__dirname, 'fixtures', 'tiers.filter'), 'utf8');
const base = baseFilter('Tiers.filter', parseFilter(TIERS));
const layer = (p: Profile) => applyProfile(base, p, () => null);
const RATES = { exalted: 100, chaos: 20 };
const PRICES: Record<string, number> = {
  'Divine Orb': 1,
  'Mirror of Kalandra': 500,
  'Exalted Orb': 0.01,
  'Chaos Orb': 0.06,
  'Orb of Transmutation': 0.0005,
  'Orb of Augmentation': 0.08,
};
const currency = () =>
  tierFamilies(base, layer(emptyProfile('d', 'D'))).find((f) => f.key === 'type:currency')!;
const rule = (unit: TierRule['unit'], t1: number, t2: number, t3: number | null): TierRule => {
  const [a, b, c] = currency().tiers;
  return { unit, thresholds: { [a!.ref.hash]: t1, [b!.ref.hash]: t2, [c!.ref.hash]: t3 } };
};
const asMoves = (p: ReturnType<typeof proposeMoves>): TierMove[] =>
  p.proposals.map((x) => ({ baseType: x.baseType, from: x.from.ref, to: x.to.ref }));

describe('tier families', () => {
  it('finds categories with two or more base lists', () => {
    const fams = tierFamilies(base, layer(emptyProfile('d', 'D')));
    expect(fams.map((f) => [f.key, f.tiers.length, f.unique])).toEqual([
      ['type:currency', 3, false],
      ['type:uniques', 2, true],
    ]);
    expect(fams[0]!.tiers.map((t) => t.bases)).toEqual([
      ['Divine Orb', 'Mirror of Kalandra'],
      ['Exalted Orb', 'Chaos Orb'],
      ['Orb of Transmutation', 'Orb of Augmentation'],
    ]);
  });
});

describe('proposeMoves', () => {
  it('moves each priced base to the highest tier it reaches, sorted by name', () => {
    const r = proposeMoves(currency(), rule('exalted', 50, 2, 0), (b) => PRICES[b], RATES);
    expect(r.proposals.map((p) => [p.baseType, p.from.label, p.to.label, Math.round(p.price)])).toEqual([
      ['Exalted Orb', 'T2', 'T3', 1],
      ['Orb of Augmentation', 'T3', 'T2', 8],
    ]);
    expect(r.unpriced).toEqual([]);
  });

  it('converts prices to the chosen currency', () => {
    expect(toUnit(2, 'divine', RATES)).toBe(2);
    expect(toUnit(2, 'exalted', RATES)).toBe(200);
    expect(toUnit(2, 'chaos', RATES)).toBe(40);
    const r = proposeMoves(currency(), rule('divine', 2, 0.05, 0), (b) => PRICES[b], RATES);
    expect(r.proposals.map((p) => `${p.baseType}>${p.to.label}`)).toEqual([
      'Divine Orb>T2',
      'Exalted Orb>T3',
      'Orb of Augmentation>T2',
    ]);
  });

  it('leaves out unpriced bases, tiers without a threshold and bases in several tiers', () => {
    const fam = currency();
    const doubled = {
      ...fam,
      tiers: fam.tiers.map((t, i) => (i === 2 ? { ...t, bases: [...t.bases, 'Chaos Orb'] } : t)),
    };
    const r = proposeMoves(
      doubled,
      rule('exalted', 50, 2, null),
      (b) => (b === 'Exalted Orb' ? undefined : PRICES[b]),
      RATES,
    );
    expect(r.ambiguous).toEqual([]);
    expect(r.unpriced).toEqual(['Exalted Orb']);
    expect(r.proposals).toEqual([]);
    const all = proposeMoves(doubled, rule('exalted', 50, 2, 0), (b) => PRICES[b], RATES);
    expect(all.ambiguous).toEqual(['Chaos Orb']);
  });
});

describe('tier moves in the managed filter', () => {
  const propose = () => proposeMoves(currency(), rule('exalted', 50, 2, 0), (b) => PRICES[b], RATES);

  it('changes only base list lines, and the same prices give the same text', () => {
    const moves = mergeMoves([], asMoves(propose()));
    const once = layer({ ...emptyProfile('d', 'D'), moves }).text;
    const again = layer({
      ...emptyProfile('d', 'D'),
      moves: mergeMoves([], [...asMoves(propose())].reverse()),
    }).text;
    expect(again).toBe(once);
    const changes = reviewDiff(TIERS, once.split('\n').slice(2).join('\n'));
    expect(changes.filter((c) => c.kind === 'added').map((c) => c.text)).toEqual([
      '\tBaseType == "Chaos Orb" "Orb of Augmentation" # common but useful',
      '\tBaseType == "Orb of Transmutation" "Exalted Orb"',
    ]);
    expect(changes.filter((c) => c.kind === 'removed')).toHaveLength(2);
  });

  it('collapses chained moves and cancels a move back home', () => {
    const [t1, t2, t3] = currency().tiers.map((t) => t.ref);
    const first = mergeMoves([], [{ baseType: 'Chaos Orb', from: t2!, to: t1! }]);
    const chained = mergeMoves(first, [{ baseType: 'Chaos Orb', from: t1!, to: t3! }]);
    expect(chained).toEqual([{ baseType: 'Chaos Orb', from: t2, to: t3 }]);
    expect(mergeMoves(chained, [{ baseType: 'Chaos Orb', from: t3!, to: t2! }])).toEqual([]);
  });

  it('comments out a tier that loses every base and counts moves on each rule', () => {
    const [t1, t2] = currency().tiers.map((t) => t.ref);
    const moves: TierMove[] = [
      { baseType: 'Divine Orb', from: t1!, to: t2! },
      { baseType: 'Mirror of Kalandra', from: t1!, to: t2! },
    ];
    const out = layer({ ...emptyProfile('d', 'D'), moves });
    expect(out.heads[0]).toBeNull();
    expect(out.text).toContain('#Show # $type->currency $tier->t1');
    expect(out.text).toContain('#\tSetFontSize 45');
    const rules = rulesIn(base, out, 'type:currency');
    expect(rules.map((r) => [r.disabled, r.movedIn, r.movedOut])).toEqual([
      [true, 0, 2],
      [false, 2, 0],
      [false, 0, 0],
    ]);
    const fam = tierFamilies(base, out).find((f) => f.key === 'type:currency')!;
    expect(fam.tiers[1]!.bases).toEqual(['Exalted Orb', 'Chaos Orb', 'Divine Orb', 'Mirror of Kalandra']);
  });

  it('counts a move whose base is no longer in its tier as stale', () => {
    const [t1, t2] = currency().tiers.map((t) => t.ref);
    const out = layer({ ...emptyProfile('d', 'D'), moves: [{ baseType: 'Gone Orb', from: t1!, to: t2! }] });
    expect(out.stale).toBe(1);
  });
});
