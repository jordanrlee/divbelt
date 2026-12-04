import { describe, expect, it } from 'vitest';
import {
  cellBox,
  clampArea,
  defaultArea,
  dragCorner,
  fromFrac,
  gridLines,
  hairline,
  MIN_AREA,
  resizeRect,
  sizeKey,
  slotAt,
  slotBox,
  snap,
  sortSlots,
  spanRect,
  toFrac,
  uiScale,
} from '../src/shared/geometry';

const onDevicePixel = (v: number, dpr: number) => Math.abs(v * dpr - Math.round(v * dpr)) < 1e-9;

describe('default tab area', () => {
  it('sits at the left of a 1080p window as a square', () => {
    expect(defaultArea({ width: 1920, height: 1080 })).toEqual({ x: 17, y: 161, width: 632, height: 632 });
  });

  it('scales with the height on 16:9 and wider windows', () => {
    const qhd = defaultArea({ width: 2560, height: 1440 });
    expect(qhd.width).toBeCloseTo((632 * 4) / 3, 1);
    expect(defaultArea({ width: 3440, height: 1440 })).toEqual(qhd);
    expect(uiScale({ width: 3840, height: 2160 })).toBe(2);
  });

  it('scales with the width on windows narrower than 16:9', () => {
    expect(uiScale({ width: 1280, height: 1024 })).toBeCloseTo(720 / 1080);
    const a = defaultArea({ width: 1280, height: 1024 });
    expect(a.x + a.width).toBeLessThan(1280);
  });

  it('keys calibrations by whole window size', () => {
    expect(sizeKey({ width: 1919.6, height: 1080.2 })).toBe('1920x1080');
  });
});

describe('calibration math', () => {
  const size = { width: 1920, height: 1080 };

  it('keeps the area inside the window and above the minimum size', () => {
    expect(clampArea({ x: -20, y: 1000, width: 10, height: 50 }, size)).toEqual({
      x: 0,
      y: 1080 - MIN_AREA,
      width: MIN_AREA,
      height: MIN_AREA,
    });
    expect(clampArea({ x: 100, y: 0, width: 5000, height: 300 }, size)).toEqual({
      x: 0,
      y: 0,
      width: 1920,
      height: 300,
    });
  });

  it('moves one corner while the opposite corner stays', () => {
    const r = { x: 100, y: 100, width: 400, height: 400 };
    expect(dragCorner(r, 'tl', 10, -20)).toEqual({ x: 110, y: 80, width: 390, height: 420 });
    expect(dragCorner(r, 'tr', 10, 5)).toEqual({ x: 100, y: 105, width: 410, height: 395 });
    expect(dragCorner(r, 'bl', -10, 5)).toEqual({ x: 90, y: 100, width: 410, height: 405 });
    expect(dragCorner(r, 'br', 3, 4)).toEqual({ x: 100, y: 100, width: 403, height: 404 });
  });

  it('never drags a corner past the minimum size', () => {
    const r = { x: 100, y: 100, width: 400, height: 400 };
    expect(dragCorner(r, 'br', -1000, -1000)).toEqual({ x: 100, y: 100, width: MIN_AREA, height: MIN_AREA });
    const tl = dragCorner(r, 'tl', 1000, 1000);
    expect(tl).toEqual({ x: 500 - MIN_AREA, y: 500 - MIN_AREA, width: MIN_AREA, height: MIN_AREA });
    expect(resizeRect(r, -1000, 2)).toEqual({ x: 100, y: 100, width: MIN_AREA, height: 402 });
  });

  it('spans a rect between two points in any direction', () => {
    expect(spanRect({ x: 50, y: 10 }, { x: 20, y: 40 })).toEqual({ x: 20, y: 10, width: 30, height: 30 });
  });
});

describe('crisp grid lines', () => {
  const area = { x: 17.3, y: 161.4, width: 632.2, height: 631.9 };

  it.each([1, 1.25, 1.5, 2])('lands every line on a device pixel at %sx', (dpr) => {
    for (const n of [12, 24]) {
      const { xs, ys } = gridLines(area, n, dpr);
      expect(xs).toHaveLength(n + 1);
      expect(ys).toHaveLength(n + 1);
      for (const v of [...xs, ...ys]) expect(onDevicePixel(v, dpr)).toBe(true);
    }
    expect(onDevicePixel(hairline(dpr), dpr)).toBe(true);
    expect(hairline(dpr) * dpr).toBeGreaterThanOrEqual(1);
  });

  it('puts cell edges on the grid lines', () => {
    const dpr = 1.25;
    const { xs, ys } = gridLines(area, 12, dpr);
    const b = cellBox(area, 12, { x: 3, y: 5, w: 2, h: 3 }, dpr);
    expect(b.x).toBe(xs[3]);
    expect(b.y).toBe(ys[5]);
    expect(b.x + b.width).toBeCloseTo(xs[5]!, 9);
    expect(b.y + b.height).toBeCloseTo(ys[8]!, 9);
    const one = cellBox(area, 24, { x: 23, y: 23 }, dpr);
    expect(one.x + one.width).toBeCloseTo(gridLines(area, 24, dpr).xs[24]!, 9);
  });

  it('snaps to the nearest device pixel', () => {
    expect(snap(10.3, 1)).toBe(10);
    expect(snap(10.3, 2)).toBe(10.5);
  });
});

describe('special slots', () => {
  const area = { x: 100, y: 200, width: 400, height: 400 };

  it('converts between px and fractions of the area', () => {
    const px = { x: 140, y: 240, width: 40, height: 80 };
    const f = toFrac(px, area);
    expect(f).toEqual({ x: 0.1, y: 0.1, width: 0.1, height: 0.2 });
    expect(fromFrac(f, area)).toEqual(px);
    expect(slotBox(area, f, 1)).toEqual(px);
  });

  it('keeps a slot inside the area', () => {
    expect(toFrac({ x: 0, y: 590, width: 40, height: 40 }, area)).toEqual({
      x: 0,
      y: 0.9,
      width: 0.1,
      height: 0.1,
    });
  });

  it('orders slots in reading order with a tolerance for uneven rows', () => {
    const s = (x: number, y: number) => ({ x, y, width: 0.1, height: 0.1 });
    const sorted = sortSlots([s(0.5, 0.52), s(0.1, 0.5), s(0.3, 0.1), s(0.1, 0.12), s(0.8, 0.49)]);
    expect(sorted).toEqual([s(0.1, 0.12), s(0.3, 0.1), s(0.1, 0.5), s(0.5, 0.52), s(0.8, 0.49)]);
  });

  it('finds the slot under a point', () => {
    const slots = [
      { x: 0, y: 0, width: 0.1, height: 0.1 },
      { x: 0.5, y: 0.5, width: 0.1, height: 0.1 },
    ];
    expect(slotAt(slots, area, { x: 105, y: 205 })).toBe(0);
    expect(slotAt(slots, area, { x: 310, y: 410 })).toBe(1);
    expect(slotAt(slots, area, { x: 200, y: 300 })).toBe(-1);
  });
});
