import { describe, expect, it } from 'vitest';
import {
  crop,
  cropRatio,
  enlarge,
  hasRevealedColour,
  isTextPixel,
  OCR_MAX_SIDE,
  prepare,
  shrink,
  threshold,
} from '../src/main/image';
import { lineBox, locateRows, overviewFactor, scaleRows } from '../src/main/locator';
import { DARK, line, paint, panelScene, REVEALED, solid, WHITE } from './fixtures';

const px = (img: { width: number; bgra: Uint8Array }, x: number, y: number) => {
  const i = (y * img.width + x) * 4;
  return [img.bgra[i + 2], img.bgra[i + 1], img.bgra[i]];
};

describe('image preprocessing', () => {
  it('crops inside the image and clips a box that runs past the edge', () => {
    const img = solid(10, 6, [1, 2, 3]);
    paint(img, 8, 4, 2, 2, [200, 100, 50]);
    const c = crop(img, { x: 7, y: 3, width: 10, height: 10 });
    expect([c.width, c.height]).toEqual([3, 3]);
    expect(px(c, 1, 1)).toEqual([200, 100, 50]);
    expect(px(c, 0, 0)).toEqual([1, 2, 3]);
  });

  it('crops by fractions of the frame, as the item tooltip region does', () => {
    const c = cropRatio(solid(1000, 500, DARK), 0.445, 0, 0.5, 0.205);
    expect([c.width, c.height]).toEqual([500, 103]);
  });

  it('enlarges with bicubic filtering: sizes scale, flat colour stays flat, edges stay ordered', () => {
    const img = solid(4, 2, [10, 10, 10]);
    paint(img, 2, 0, 2, 2, [250, 250, 250]);
    const big = enlarge(img, 4);
    expect([big.width, big.height, big.scale]).toEqual([16, 8, 4]);
    expect(px(big, 0, 0)).toEqual([10, 10, 10]);
    expect(px(big, 15, 7)).toEqual([250, 250, 250]);
    const row = Array.from({ length: 16 }, (_, x) => px(big, x, 3)[0]!);
    expect(row[6]).toBeLessThan(row[9]!);
  });

  it('shrinks by averaging the covered pixels', () => {
    const img = solid(4, 2, [0, 0, 0]);
    paint(img, 0, 0, 1, 2, [200, 100, 40]);
    const s = shrink(img, 0.5);
    expect([s.width, s.height]).toEqual([2, 1]);
    expect(px(s, 0, 0)).toEqual([100, 50, 20]);
    expect(shrink(img, 1)).toBe(img);
  });

  it('marks bright or green-lit pixels as text and the dark background as paper', () => {
    expect(isTextPixel(150, 190, 130)).toBe(true);
    expect(isTextPixel(220, 220, 215)).toBe(true);
    expect(isTextPixel(18, 14, 12)).toBe(false);
    // a dim green that is not bright enough
    expect(isTextPixel(40, 60, 40)).toBe(false);
    const img = solid(2, 1, DARK);
    paint(img, 1, 0, 1, 1, REVEALED);
    const t = threshold(img);
    expect(px(t, 0, 0)).toEqual([255, 255, 255]);
    expect(px(t, 1, 0)).toEqual([0, 0, 0]);
  });

  it('keeps a prepared image within the size the OCR engine reads', () => {
    const p = prepare(solid(3000, 10, DARK), 4, true);
    expect(p.width).toBeLessThanOrEqual(OCR_MAX_SIDE);
    expect(p.width).toBe(Math.round(3000 * (OCR_MAX_SIDE / 3000)));
    expect(prepare(solid(10, 10, DARK), 3.2, false).width).toBe(32);
  });

  it('finds the revealed colour only where enough pixels have it', () => {
    const img = solid(100, 40, DARK);
    paint(img, 10, 10, 30, 12, REVEALED);
    paint(img, 60, 10, 30, 12, WHITE);
    expect(hasRevealedColour(img, { x: 5, y: 5, width: 40, height: 20 })).toBe(true);
    expect(hasRevealedColour(img, { x: 55, y: 5, width: 40, height: 20 })).toBe(false);
    expect(hasRevealedColour(img, { x: 0, y: 30, width: 100, height: 10 })).toBe(false);
  });
});

describe('panel locator', () => {
  it('finds the three revealed rows and joins the wrapped second choice', () => {
    const { image, lines } = panelScene();
    const rows = locateRows(image, lines);
    expect(rows).toHaveLength(3);
    const [a, b, c] = rows;
    expect(a!.y).toBeLessThan(413);
    expect(a!.y + a!.height).toBeGreaterThan(433);
    // the wrapped row spans both of its lines
    expect(b!.y).toBeLessThan(482);
    expect(b!.y + b!.height).toBeGreaterThan(526);
    expect(c!.y + c!.height).toBeGreaterThan(595);
    // all rows share one left and right edge with padding
    expect(new Set(rows.map((r) => r.x)).size).toBe(1);
    expect(a!.x).toBeLessThan(520);
    expect(a!.x + a!.width).toBeGreaterThan(864);
  });

  it('finds nothing when only two choices are visible', () => {
    const { image, lines } = panelScene();
    expect(
      locateRows(
        image,
        lines.filter((l) => !l.text.startsWith('+12')),
      ),
    ).toEqual([]);
  });

  it('ignores lines in other colours and rows without a number', () => {
    const { image } = panelScene();
    const words = [
      line('Fire Resistance', 580, 413),
      line('Spirit Reservation', 580, 494),
      line('Dexterity', 580, 575),
    ];
    for (const l of words)
      for (const w of l.words) paint(image, w.x, w.y + 4, w.width, w.height - 8, REVEALED);
    expect(locateRows(image, words)).toEqual([]);
  });

  it('keeps a wrapped line the colour check misses, as near-white text on a sharp capture', () => {
    const { lines } = panelScene();
    const image = solid(1600, 900, DARK);
    for (const l of lines.filter((x) => !x.text.startsWith('38%')))
      for (const w of l.words) paint(image, w.x, w.y + 4, w.width, w.height - 8, REVEALED);
    const b = locateRows(image, lines)[1]!;
    expect(b.y).toBeLessThan(482);
    expect(b.y + b.height).toBeGreaterThan(526);
  });

  it('finds white rows by the Confirm button below them, and nothing without it', () => {
    const plain = solid(1600, 900, DARK);
    const { lines } = panelScene();
    const rows = locateRows(plain, lines);
    expect(rows).toHaveLength(3);
    expect(rows[1]!.y + rows[1]!.height).toBeGreaterThan(526);
    expect(
      locateRows(
        plain,
        lines.filter((l) => l.text !== 'CONFIRM'),
      ),
    ).toEqual([]);
    // a Confirm far off to the side is not the panel's button
    const aside = lines.map((l) => (l.text === 'CONFIRM' ? line('CONFIRM', 100, 660) : l));
    expect(locateRows(plain, aside)).toEqual([]);
  });

  it('uses the box around all words of a line', () => {
    expect(lineBox(line('ab cd', 10, 20, 10))).toEqual({ x: 10, y: 20, width: 40, height: 10 });
    expect(lineBox({ text: '', words: [] })).toBeNull();
  });

  it('maps rows from the shrunk overview back to capture pixels', () => {
    expect(overviewFactor(3200, 1800)).toBe(0.5);
    expect(overviewFactor(1280, 720)).toBe(1);
    expect(
      scaleRows([{ x: 10.2, y: 20.6, width: 100, height: 30 }], 0.5, { width: 3200, height: 1800 }),
    ).toEqual([{ x: 20, y: 41, width: 201, height: 61 }]);
  });
});
