import { describe, expect, it } from 'vitest';
import { atLeast, between, digitClass } from '../src/shared/numbers';

describe('digitClass', () => {
  it('writes the shortest class', () => {
    expect(digitClass(5, 9)).toBe('[5-9]');
    expect(digitClass(8, 9)).toBe('[89]');
    expect(digitClass(7, 7)).toBe('7');
    expect(digitClass(0, 9)).toBe('\\d');
    expect(() => digitClass(5, 3)).toThrow(RangeError);
  });
});

describe('atLeast', () => {
  it('builds the known shapes for 1, 2 and 3 digit numbers', () => {
    expect(atLeast(5)).toBe('([5-9]|\\d\\d)');
    expect(atLeast(9)).toBe('(9|\\d\\d)');
    expect(atLeast(20)).toBe('([2-9]\\d|\\d\\d\\d)');
    expect(atLeast(25)).toBe('(2[5-9]|[3-9]\\d|\\d\\d\\d)');
    expect(atLeast(99)).toBe('(99|\\d\\d\\d)');
    expect(atLeast(90)).toBe('(9\\d|\\d\\d\\d)');
    expect(atLeast(100)).toBe('([1-9]\\d\\d|\\d\\d\\d\\d)');
    expect(atLeast(150)).toBe('(1[5-9]\\d|[2-9]\\d\\d|\\d\\d\\d\\d)');
    expect(atLeast(105)).toBe('(10[5-9]|1[1-9]\\d|[2-9]\\d\\d|\\d\\d\\d\\d)');
  });

  it('means any number for 0, negatives and junk', () => {
    expect(atLeast(0)).toBe('');
    expect(atLeast(-4)).toBe('');
    expect(atLeast(Number.NaN)).toBe('');
  });

  it('rounds a fraction down', () => {
    expect(atLeast(20.9)).toBe(atLeast(20));
  });

  it('matches exactly the numbers at or above n inside mod text', () => {
    for (let n = 1; n <= 1100; n += n < 200 ? 1 : 7) {
      const re = new RegExp(atLeast(n));
      for (let m = 0; m <= 2500; m += m < 300 ? 1 : 3) {
        const hit = re.test(`+${m}% to Fire Resistance`);
        if (hit !== m >= n) throw new Error(`atLeast(${n}) on ${m}: ${hit}`);
      }
    }
  });
});

describe('between', () => {
  it('builds compact ranges', () => {
    expect(between(5, 9)).toBe('[5-9]');
    expect(between(15, 30)).toBe('(1[5-9]|2\\d|30)');
    expect(between(1, 16)).toBe('([1-9]|1[0-6])');
    expect(between(10, 19)).toBe('1\\d');
    expect(between(7, 7)).toBe('7');
    expect(between(9, 3)).toBe('');
  });

  it('matches exactly min to max after a fixed character', () => {
    for (let lo = 0; lo <= 130; lo += 3) {
      for (let hi = lo; hi <= 260; hi += 11) {
        const re = new RegExp(` ${between(lo, hi)}%`);
        for (let m = 0; m <= 400; m++) {
          const hit = re.test(`Gain ${m}% more`);
          if (hit !== (m >= lo && m <= hi)) throw new Error(`between(${lo}, ${hi}) on ${m}: ${hit}`);
        }
      }
    }
  });
});
