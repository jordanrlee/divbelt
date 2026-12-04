import { describe, expect, it } from 'vitest';
import {
  bestFlip,
  keep,
  liquidityOf,
  liquidityScore,
  pairValues,
  perDivine,
  roundTrip,
  SUSPECT_RATIO,
} from '../src/shared/flip';
import { amountText, parseAmount, pctText, ratioText } from '../src/shared/format';
import { readPairs } from '../src/shared/ninja';
import { DETAILS } from './fixtures';

const RATES = { exalted: 100, chaos: 10 };

describe('flip math', () => {
  it('values each market in divine orbs through the core rates', () => {
    expect(perDivine('divine', RATES)).toBe(1);
    expect(perDivine('exalted', RATES)).toBe(100);
    expect(perDivine('mirror', RATES)).toBeNull();
    const v = pairValues(
      [
        { currency: 'exalted', rate: 110, volume: 5 },
        { currency: 'divine', rate: 1, volume: 10 },
        { currency: 'chaos', rate: 0, volume: 3 },
      ],
      RATES,
    );
    expect(v.map((p) => [p.currency, p.value])).toEqual([
      ['divine', 1],
      ['exalted', 1.1],
    ]);
  });

  it('buys in the cheapest market and sells in the dearest, after three trades', () => {
    // 1 div buys one item; one item sells for 110 ex = 1.1 div; 0.99^3 = 0.970299
    const f = bestFlip(
      [
        { currency: 'divine', rate: 1, volume: 10 },
        { currency: 'exalted', rate: 110, volume: 5 },
      ],
      RATES,
      1,
    )!;
    expect(f.buy.currency).toBe('divine');
    expect(f.sell.currency).toBe('exalted');
    expect(f.gross).toBeCloseTo(0.1, 10);
    expect(f.net).toBeCloseTo(0.0673289, 7);
    expect(f.volume).toBe(5);
    expect(bestFlip([{ currency: 'divine', rate: 1, volume: 10 }], RATES, 1)).toBeNull();
    expect(
      bestFlip(
        [
          { currency: 'divine', rate: 1, volume: 10 },
          { currency: 'exalted', rate: 110, volume: 0 },
        ],
        RATES,
        1,
      ),
    ).toBeNull();
  });

  it('marks a flip whose markets disagree by more than half as not real', () => {
    const at = (ex: number) =>
      bestFlip(
        [
          { currency: 'divine', rate: 1, volume: 10 },
          { currency: 'exalted', rate: ex, volume: 5 },
        ],
        RATES,
        1,
      )!;
    // 150 ex = 1.5 div: sell over buy is exactly the limit, still plausible
    expect(SUSPECT_RATIO).toBe(1.5);
    expect(at(150).gross).toBeCloseTo(0.5, 10);
    expect(at(150).suspect).toBe(false);
    // 151 ex = 1.51 div: implies 151 ex per divine against the core 100
    expect(at(151).suspect).toBe(true);
    expect(at(110).suspect).toBe(false);
  });

  it('follows a stake through the round trip', () => {
    const f = bestFlip(
      [
        { currency: 'divine', rate: 1, volume: 10 },
        { currency: 'exalted', rate: 110, volume: 5 },
      ],
      RATES,
      1,
    )!;
    // 10 div -> 9.9 items -> 1078.11 ex -> 10.673289 div
    const r = roundTrip(10, f, RATES, 1)!;
    expect(r.items).toBeCloseTo(9.9, 10);
    expect(r.proceeds).toBeCloseTo(1078.11, 8);
    expect(r.back).toBeCloseTo(10.673289, 8);
    expect(r.profit).toBeCloseTo(0.673289, 8);
    expect(r.ratio).toBeCloseTo(f.net, 10);
    expect(roundTrip(0, f, RATES, 1)).toBeNull();
    expect(keep(0)).toBe(1);
    expect(keep(-3)).toBe(1);
  });

  it('reads a recorded details answer and finds its flip', () => {
    const pairs = readPairs(DETAILS['perfect-chaos-orb']!);
    expect(pairs.map((p) => p.currency)).toEqual(['divine', 'exalted', 'chaos']);
    expect(pairs[0]!.history).toHaveLength(187);
    expect(pairs[0]!.history[0]!.day).toBeLessThan(pairs[0]!.history[186]!.day);
    // chaos market: 15 c = 1.9634 div; divine market: 5.59 div; 5.59 * 7.64 / 15 = 2.847173
    const f = bestFlip(pairs, { exalted: 468.5, chaos: 7.64 }, 1)!;
    expect([f.buy.currency, f.sell.currency]).toEqual(['chaos', 'divine']);
    expect(f.gross).toBeCloseTo(1.8471733, 6);
    expect(f.net).toBeCloseTo(1.7626094, 6);
    expect(f.volume).toBeCloseTo(0.3272, 6);
    // the chaos market implies 2.68 c per divine against the core 7.64: a factor 2.85
    expect(f.suspect).toBe(true);
    const r = roundTrip(30, f, { exalted: 468.5, chaos: 7.64 }, 1)!;
    expect(r.items).toBeCloseTo(1.98, 10);
    expect(r.proceeds).toBeCloseTo(10.957518, 6);
    expect(r.back).toBeCloseTo(82.8782831, 6);
  });

  it('skips markets without a current rate', () => {
    const pairs = readPairs(DETAILS['aldurs-legacy']!);
    expect(pairs.filter((p) => p.rate > 0).map((p) => p.currency)).toEqual(['divine']);
    expect(bestFlip(pairs, { exalted: 468.5, chaos: 7.64 }, 1)).toBeNull();
  });

  it('rates liquidity on a log scale', () => {
    expect(liquidityScore(0)).toBe(0);
    expect(liquidityScore(9)).toBeCloseTo(25, 10);
    expect(liquidityScore(99)).toBeCloseTo(50, 10);
    expect(liquidityScore(999)).toBeCloseTo(75, 10);
    expect(liquidityScore(1e9)).toBe(100);
    expect([2, 9, 99, 999].map((v) => liquidityOf(liquidityScore(v)))).toEqual([
      'thin',
      'low',
      'medium',
      'high',
    ]);
  });
});

describe('format', () => {
  it('writes percents, amounts and parses typed amounts', () => {
    expect(pctText(4.23)).toBe('+4.2%');
    expect(pctText(-123.4)).toBe('-123%');
    expect(pctText(999)).toBe('+999%');
    expect(pctText(17170)).toBe('+999%+');
    expect(pctText(-1500)).toBe('-999%+');
    expect(pctText(0.01)).toBe('0%');
    expect(pctText(null)).toBe('-');
    expect(ratioText(0.0673)).toBe('+6.7%');
    expect(amountText(0.003409)).toBe('0.003409');
    expect(amountText(5.59)).toBe('5.59');
    expect(amountText(1800)).toBe('1800');
    expect(amountText(12345)).toBe('12.3k');
    expect(parseAmount('1,5')).toBe(1.5);
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('0')).toBeNull();
  });
});
