import { describe, expect, it } from 'vitest';
import { badgeBox, cardPlace, LIST, listHeight } from '../src/shared/layout';
import {
  clampRegion,
  cornerAt,
  defaultRegion,
  dragCorner,
  MIN_REGION,
  resizeRect,
  rowHeights,
  sizeKey,
  toPixels,
} from '../src/shared/region';
import { detectRows, rowText } from '../src/shared/rows';
import { line } from './fixtures/panels';

describe('region math', () => {
  it('places the default regions from the game height', () => {
    expect(defaultRegion({ width: 1920, height: 1080 }, 'keyboard')).toEqual({
      x: 253,
      y: 149,
      width: 293,
      height: 562,
    });
    expect(defaultRegion({ width: 1920, height: 1080 }, 'controller')).toEqual({
      x: 171,
      y: 259,
      width: 375,
      height: 562,
    });
    expect(defaultRegion({ width: 3840, height: 2160 }, 'keyboard')).toEqual({
      x: 506,
      y: 297,
      width: 585,
      height: 1123,
    });
  });

  it('keeps a region inside the window and above the minimum size', () => {
    const s = { width: 800, height: 600 };
    expect(clampRegion({ x: -20, y: 590, width: 10, height: 10 }, s)).toEqual({
      x: 0,
      y: 600 - MIN_REGION,
      width: MIN_REGION,
      height: MIN_REGION,
    });
    expect(clampRegion({ x: 700, y: 0, width: 2000, height: 100 }, s)).toEqual({
      x: 0,
      y: 0,
      width: 800,
      height: 100,
    });
  });

  it('sets row heights from the game height', () => {
    expect(rowHeights(1080)).toEqual({ normal: 48, high: 81 });
    expect(rowHeights(1440)).toEqual({ normal: 64, high: 108 });
    expect(rowHeights(400)).toEqual({ normal: 24, high: 32 });
  });

  it('converts window units to capture pixels at display scaling', () => {
    expect(toPixels({ x: 10.2, y: 20, width: 100, height: 50 }, 1.25, { width: 2400, height: 1350 })).toEqual(
      {
        x: 13,
        y: 25,
        width: 125,
        height: 63,
      },
    );
    expect(toPixels({ x: 90, y: 0, width: 50, height: 50 }, 1, { width: 100, height: 100 }).width).toBe(10);
  });

  it('moves corners and resizes without going below the minimum', () => {
    const r = { x: 100, y: 100, width: 200, height: 300 };
    expect(dragCorner(r, 'br', 10, 20)).toEqual({ x: 100, y: 100, width: 210, height: 320 });
    expect(dragCorner(r, 'tl', 500, 0)).toEqual({
      x: 300 - MIN_REGION,
      y: 100,
      width: MIN_REGION,
      height: 300,
    });
    expect(resizeRect(r, -1000, 0).width).toBe(MIN_REGION);
    expect(cornerAt(r, { x: 305, y: 395 }, 12)).toBe('br');
    expect(cornerAt(r, { x: 200, y: 200 }, 12)).toBeNull();
    expect(sizeKey({ width: 1920.4, height: 1080 })).toBe('1920x1080');
  });
});

describe('overlay layout', () => {
  it('centers a badge on its row, right of the region', () => {
    expect(badgeBox({ x: 253, y: 149, width: 293, height: 48 }, 0)).toEqual({
      x: 554,
      y: 157,
      width: 104,
      height: 32,
    });
    expect(badgeBox({ x: 0, y: 0, width: 100, height: 48 }, 1).x).toBe(100 + 8 + 108);
  });

  it('puts the list right of the badges, else left of the region, else inside', () => {
    const region = { x: 253, y: 149, width: 293, height: 562 };
    expect(cardPlace(region, { width: 1920, height: 1080 }, LIST.width, 200)).toEqual({
      left: 674,
      top: 149,
    });
    const right = { x: 1500, y: 900, width: 293, height: 100 };
    expect(cardPlace(right, { width: 1920, height: 1080 }, LIST.width, 200)).toEqual({
      left: 1184,
      top: 864,
    });
    expect(
      cardPlace({ x: 10, y: 0, width: 700, height: 100 }, { width: 800, height: 600 }, 300, 100).left,
    ).toBe(484);
    expect(listHeight(0)).toBe(listHeight(1));
  });
});

describe('detectRows', () => {
  const h = rowHeights(1080);

  it('groups lines on one row and orders their words left to right', () => {
    const rows = detectRows([line('Greater Exalted Orb', 25, 60), line('3x', 24, 12)], h);
    expect(rows).toEqual([{ y: 1, height: 48, highTier: false, text: '3x Greater Exalted Orb' }]);
  });

  it('marks a row whose text sits low in a taller slot as high tier', () => {
    const rows = detectRows([line('2x Divine Orb', 24), line('Masterwork Rune', 48 + 61)], h);
    expect(rows.map((r) => r.highTier)).toEqual([false, true]);
    expect(rows[1]).toMatchObject({ height: 81 });
  });

  it('skips short noise and stops at a gap taller than a high tier row', () => {
    const rows = detectRows(
      [line('2x Divine Orb', 24), line('@ .', 72), line('4x Regal Orb', 120), line('Confirm selection', 400)],
      h,
    );
    expect(rows.map((r) => r.text)).toEqual(['2x Divine Orb', '4x Regal Orb']);
  });

  it('ignores lines without word boxes and keeps at most 16 rows', () => {
    expect(detectRows([{ text: 'Divine Orb', words: [] }], h)).toEqual([]);
    const many = Array.from({ length: 20 }, (_, i) => line(`${i + 1}x Divine Orb`, 24 + i * 48));
    expect(detectRows(many, h)).toHaveLength(16);
  });

  it('cleans row text', () => {
    expect(rowText(' 3×\tUhtred’s  Omen ')).toBe("3x Uhtred's Omen");
  });
});
