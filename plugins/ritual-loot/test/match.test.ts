import { describe, expect, it } from 'vitest';
import { estimateAnchor } from '../src/shared/anchor';
import { sizeFromAspect, sizeOfClass } from '../src/shared/candidates';
import { artworkCoverage, checkGrid, isForeground, rewardBackground } from '../src/shared/cells';
import { footprintBox, gridRect } from '../src/shared/geometry';
import { blank, crop, resample } from '../src/shared/image';
import { identify, verdict, type Match } from '../src/shared/match';
import { fingerprint, fingerprintSimilarity, normalizedArtwork } from '../src/shared/precise';
import { compare, huMoments, prepare, shapeSimilarity } from '../src/shared/shape';
import { signature, similarity } from '../src/shared/signature';
import { candidatesOf, drawScene, loadIcons } from './support/synth';

const icons = loadIcons();
const cands = candidatesOf(icons);
const byName = (n: string) => cands.find((c) => c.name === n)!;

describe('cell measures', () => {
  const scene = drawScene(1920, 1080, icons, [{ name: 'Death Articulated', col: 0, row: 0 }]);
  const grid = crop(scene.image, gridRect(1920, 1080));
  const cw = grid.width / 12;
  const ch = grid.height / 10;

  it('sees art and the blue reward tint in an occupied cell only', () => {
    expect(artworkCoverage(grid, 0, 0, cw, ch)).toBeGreaterThan(0.1);
    expect(artworkCoverage(grid, 5, 5, cw, ch)).toBe(0);
    expect(rewardBackground(grid, 1, 1, cw, ch)).toBeGreaterThan(0.05);
    expect(rewardBackground(grid, 5, 5, cw, ch)).toBe(0);
  });

  it('finds the cell lines of an empty window and none in a blank image', () => {
    const empty = crop(drawScene(1920, 1080, icons, []).image, gridRect(1920, 1080));
    expect(checkGrid(empty)).toMatchObject({ found: true, strongColumns: 11, strongRows: 9 });
    expect(checkGrid(blank(633, 527)).found).toBe(false);
  });

  it('tells item art from the window colors', () => {
    expect(isForeground(200, 160, 90, 165, 110)).toBe(true);
    expect(isForeground(14, 20, 48, 21, 34)).toBe(false);
    expect(isForeground(62, 44, 24, 46, 38)).toBe(false);
    expect(isForeground(5, 5, 5, 5, 0)).toBe(false);
  });
});

describe('anchor estimate', () => {
  it('reports no offset when the grid sits where expected', () => {
    const s = drawScene(1920, 1080, icons, []);
    expect(estimateAnchor(s.image, gridRect(1920, 1080))).toMatchObject({ dx: 0, dy: 0 });
  });

  it('reports the offset of a shifted window', () => {
    const s = drawScene(2560, 1440, icons, [], { shift: { x: 4, y: -3 } });
    const a = estimateAnchor(s.image, gridRect(2560, 1440));
    expect([a.dx, a.dy]).toEqual([4, -3]);
    expect(a.best).toBeGreaterThan(a.base);
  });
});

describe('signatures and fingerprints', () => {
  it('scores an icon against itself near 1 and against another icon lower', () => {
    const a = byName('Tabula Rasa');
    const b = byName('Death Articulated');
    expect(similarity(a.signature, a.signature)).toBeGreaterThan(0.99);
    expect(similarity(a.signature, b.signature)).toBeLessThan(0.75);
    expect(fingerprintSimilarity(a.fingerprint, a.fingerprint)).toBeGreaterThan(0.99);
    expect(fingerprintSimilarity(a.fingerprint, b.fingerprint)).toBeLessThan(0.8);
  });

  it('keeps a resized icon close to the original', () => {
    const art = icons.find((i) => i.name === 'Mageblood')!.art;
    const big = resample(art, art.width * 3, art.height * 3);
    expect(similarity(signature(big), byName('Mageblood').signature)).toBeGreaterThan(0.9);
    const fp = fingerprint(big, false, 2, 1);
    expect(fingerprintSimilarity(fp, byName('Mageblood').fingerprint)).toBeGreaterThan(0.85);
  });

  it('fits art into the 48 by 64 canvas, centered', () => {
    const art = normalizedArtwork(icons.find((i) => i.name === 'The Ordained')!.art, false, 1, 4);
    let minX = 48;
    let maxX = 0;
    for (let i = 0; i < art.mask.length; i++)
      if (art.mask[i]) {
        minX = Math.min(minX, i % 48);
        maxX = Math.max(maxX, i % 48);
      }
    expect(Math.abs(minX - (47 - maxX))).toBeLessThanOrEqual(1);
  });
});

describe('shape matching', () => {
  it('gives the same Hu moments to a shape and its mirror image', () => {
    const a = new Uint8Array(48 * 64);
    const b = new Uint8Array(48 * 64);
    for (let y = 10; y < 50; y++)
      for (let x = 10; x < 10 + Math.round((y - 10) / 2) + 4; x++) {
        a[y * 48 + x] = 1;
        b[y * 48 + (47 - x)] = 1;
      }
    const ha = huMoments(a);
    const hb = huMoments(b);
    for (let i = 0; i < 6; i++) expect(ha[i]).toBeCloseTo(hb[i]!, 10);
    expect(ha[6]).toBeCloseTo(-hb[6]!, 10);
  });

  it('ranks the right template first', () => {
    const q = prepare(byName('Quill Rain').artwork);
    expect(compare(q, q).score).toBeGreaterThan(0.95);
    expect(shapeSimilarity(q, q)).toBeCloseTo(1, 6);
    expect(compare(q, byName('Quill Rain').prepared).score).toBeGreaterThan(
      compare(q, byName('The Ordained').prepared).score,
    );
  });
});

describe('naming one item', () => {
  it.each(['Tabula Rasa', 'Headhunter', 'Omen of Light', 'The Taming', 'Quill Rain'])(
    'names %s from a screen crop',
    async (name) => {
      const icon = icons.find((i) => i.name === name)!;
      const scene = drawScene(2560, 1440, icons, [{ name, col: 3, row: 2 }], { noise: 8 });
      const rect = gridRect(2560, 1440);
      const grid = crop(scene.image, rect);
      const box = footprintBox(grid.width, grid.height, 3, 2, icon.width, icon.height)!;
      const same = cands.filter((c) => c.width === icon.width && c.height === icon.height);
      const v = verdict(await identify(crop(grid, box), same, icon.width, icon.height))!;
      expect(v.best.name).toBe(name);
      expect(v.confident).toBe(true);
    },
  );

  it('turns a close race into an unsure verdict with alternatives', () => {
    const m = (name: string, score: number): Match => ({ candidate: byName(name), score });
    const close = verdict([m('Tabula Rasa', 0.6), m('Death Articulated', 0.58), m('Mageblood', 0.57)])!;
    expect(close.confident).toBe(false);
    expect(close.alternatives).toEqual(['Death Articulated', 'Mageblood']);
    const clear = verdict([m('Tabula Rasa', 0.8), m('Death Articulated', 0.6)])!;
    expect(clear.confident).toBe(true);
    expect(clear.confidence).toBeCloseTo(0.8 * 0.78 + 0.14 + 0.08 * 1, 6);
    expect(verdict([])).toBeNull();
  });
});

describe('sizes', () => {
  it('reads footprints from item classes and icon shapes', () => {
    expect(sizeOfClass('Belt')).toEqual([2, 1]);
    expect(sizeOfClass('Body Armour')).toEqual([2, 3]);
    expect(sizeOfClass('Two Hand Mace')).toEqual([2, 4]);
    expect(sizeOfClass('Spear')).toEqual([1, 4]);
    expect(sizeOfClass('Shield')).toBeNull();
    expect(sizeFromAspect(47, 188)).toEqual([1, 4]);
    expect(sizeFromAspect(94, 188)).toEqual([2, 4]);
    expect(sizeFromAspect(94, 141)).toEqual([2, 3]);
    expect(sizeFromAspect(94, 94)).toEqual([2, 2]);
    expect(sizeFromAspect(94, 47)).toEqual([1, 1]);
  });
});
