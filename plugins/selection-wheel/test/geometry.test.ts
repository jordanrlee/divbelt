import { describe, expect, it } from 'vitest';
import {
  labelWidth,
  polar,
  sliceAngles,
  sliceCenter,
  slicePath,
  WHEEL,
  type Point,
  type WheelGeometry,
} from '../src/shared/geometry';

/** Reads the four corner points and the arc flags out of a slice path. */
function parse(d: string) {
  const m =
    /^M (\S+) (\S+) A (\S+) (\S+) 0 ([01]) 1 (\S+) (\S+) L (\S+) (\S+) A (\S+) (\S+) 0 ([01]) 0 (\S+) (\S+) Z$/.exec(
      d,
    );
  if (!m) throw new Error(`unexpected path: ${d}`);
  const n = m.slice(1).map(Number);
  const pt = (i: number): Point => ({ x: n[i]!, y: n[i + 1]! });
  return {
    o1: pt(0),
    outerR: n[2]!,
    outerLarge: n[4]!,
    o2: pt(5),
    i2: pt(7),
    innerR: n[9]!,
    innerLarge: n[11]!,
    i1: pt(12),
  };
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const angleOf = (p: Point, g: WheelGeometry = WHEEL) => {
  const deg = (Math.atan2(p.x - g.cx, -(p.y - g.cy)) * 180) / Math.PI;
  return (deg + 360) % 360;
};

describe('polar', () => {
  it('measures clockwise from straight up', () => {
    const p = (deg: number) => polar(100, 100, 10, deg);
    expect(p(0).x).toBeCloseTo(100);
    expect(p(0).y).toBeCloseTo(90);
    expect(p(90).x).toBeCloseTo(110);
    expect(p(90).y).toBeCloseTo(100);
    expect(p(180).y).toBeCloseTo(110);
    expect(p(270).x).toBeCloseTo(90);
  });
});

describe('sliceAngles', () => {
  it('centers slice 0 at the top and goes clockwise in equal spans', () => {
    expect(sliceAngles(0, 4)).toEqual({ start: -45, mid: 0, end: 45 });
    expect(sliceAngles(1, 4)).toEqual({ start: 45, mid: 90, end: 135 });
    expect(sliceAngles(1, 2)).toEqual({ start: 90, mid: 180, end: 270 });
    expect(sliceAngles(7, 8)).toEqual({ start: 292.5, mid: 315, end: 337.5 });
  });

  it('refuses fewer than two slices and indexes out of range', () => {
    expect(() => sliceAngles(0, 1)).toThrow(RangeError);
    expect(() => sliceAngles(4, 4)).toThrow(RangeError);
    expect(() => sliceAngles(-1, 4)).toThrow(RangeError);
    expect(() => sliceAngles(0.5, 4)).toThrow(RangeError);
  });
});

describe('slicePath', () => {
  for (const count of [2, 3, 5, 8]) {
    it(`puts the corners of ${count} slices on the two circles inside each slice`, () => {
      for (let i = 0; i < count; i++) {
        const p = parse(slicePath(i, count));
        expect(p.outerR).toBe(WHEEL.outer);
        expect(p.innerR).toBe(WHEEL.inner);
        expect(p.outerLarge).toBe(0);
        expect(p.innerLarge).toBe(0);
        for (const o of [p.o1, p.o2])
          expect(dist(o, { x: WHEEL.cx, y: WHEEL.cy })).toBeCloseTo(WHEEL.outer, 1);
        for (const q of [p.i1, p.i2])
          expect(dist(q, { x: WHEEL.cx, y: WHEEL.cy })).toBeCloseTo(WHEEL.inner, 1);
        const { start, end } = sliceAngles(i, count);
        for (const c of [p.o1, p.o2, p.i1, p.i2]) {
          const a = angleOf(c);
          const rel = (a - ((start + 360) % 360) + 360) % 360;
          expect(rel).toBeGreaterThan(0);
          expect(rel).toBeLessThan(end - start);
        }
      }
    });

    it(`keeps an even gap between ${count} neighbour slices at both circles`, () => {
      for (let i = 0; i < count; i++) {
        const a = parse(slicePath(i, count));
        const b = parse(slicePath((i + 1) % count, count));
        expect(dist(a.o2, b.o1)).toBeCloseTo(WHEEL.gap, 1);
        expect(dist(a.i2, b.i1)).toBeCloseTo(WHEEL.gap, 1);
      }
    });
  }

  it('uses the large arc flag only when a slice spans more than half the circle', () => {
    const wide: WheelGeometry = { cx: 0, cy: 0, outer: 100, inner: 50, gap: 0 };
    expect(parse(slicePath(0, 2, wide)).outerLarge).toBe(0);
    expect(() => slicePath(0, 1, wide)).toThrow(RangeError);
  });

  it('rounds numbers to two decimals', () => {
    for (const n of slicePath(2, 7).match(/-?\d+\.?\d*/g)!)
      expect(n.split('.')[1]?.length ?? 0).toBeLessThanOrEqual(2);
  });
});

describe('sliceCenter and labelWidth', () => {
  it('puts the label halfway between the circles on the middle angle', () => {
    const mid = (WHEEL.outer + WHEEL.inner) / 2;
    expect(sliceCenter(0, 4)).toEqual({ x: WHEEL.cx, y: WHEEL.cy - mid });
    expect(sliceCenter(1, 4)).toEqual({ x: WHEEL.cx + mid, y: WHEEL.cy });
    expect(angleOf(sliceCenter(3, 8))).toBeCloseTo(135, 0);
  });

  it('narrows labels as slices get thinner, within fixed bounds', () => {
    expect(labelWidth(2)).toBe(108);
    expect(labelWidth(8)).toBeLessThan(labelWidth(4));
    expect(labelWidth(8)).toBeGreaterThanOrEqual(56);
  });
});
