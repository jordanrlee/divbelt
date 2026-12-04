import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildCandidate,
  type Candidate,
  type CandidateSpec,
  type Category,
} from '../../src/shared/candidates';
import { COLS, ROWS, gridRect } from '../../src/shared/geometry';
import { blank, blit, resample, type Box, type Pixels } from '../../src/shared/image';
import { readPng } from './png';

const DIR = fileURLToPath(new URL('../fixtures/icons', import.meta.url));

export interface IconFixture {
  name: string;
  file: string;
  width: number;
  height: number;
  category: Category;
  art: Pixels;
}

/** Real item icons, shrunk to 32 px per cell, with their footprints. */
export function loadIcons(): IconFixture[] {
  const index = JSON.parse(readFileSync(join(DIR, 'index.json'), 'utf8')) as Omit<IconFixture, 'art'>[];
  return index.map((i) => ({ ...i, art: readPng(join(DIR, i.file)) }));
}

export const specOf = (i: IconFixture, value: number | null = null): CandidateSpec => ({
  id: i.file,
  name: i.name,
  category: i.category,
  width: i.width,
  height: i.height,
  icon: `Art/2DItems/${i.file}`,
  value,
});

export function candidatesOf(icons: IconFixture[], prices: Record<string, number> = {}): Candidate[] {
  return icons.map((i) => buildCandidate(specOf(i, prices[i.name] ?? null), i.art)!);
}

/** A small seeded random source, so noise is the same on every run. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export interface Placement {
  name: string;
  col: number;
  row: number;
}

const fill = (img: Pixels, box: Box, bgr: readonly [number, number, number]) => {
  const x0 = Math.max(0, Math.round(box.x));
  const y0 = Math.max(0, Math.round(box.y));
  const x1 = Math.min(img.width, Math.round(box.x + box.width));
  const y1 = Math.min(img.height, Math.round(box.y + box.height));
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const o = (y * img.width + x) * 4;
      img.bgra[o] = bgr[0];
      img.bgra[o + 1] = bgr[1];
      img.bgra[o + 2] = bgr[2];
      img.bgra[o + 3] = 255;
    }
};

const SCENE = [16, 18, 20] as const;
const EMPTY = [8, 9, 10] as const;
const LINE = [24, 44, 62] as const;
const BLUE = [48, 20, 14] as const;

export interface Scene {
  image: Pixels;
  grid: Box;
}

/**
 * A game screen of the given size with the reward window drawn where the game puts it: dark cells,
 * brown cell lines, a blue tint under each reward, its art scaled to the footprint, then noise.
 */
export function drawScene(
  width: number,
  height: number,
  icons: IconFixture[],
  placements: Placement[],
  opts: { noise?: number; seed?: number; shift?: { x: number; y: number } } = {},
): Scene {
  const img = blank(width, height);
  fill(img, { x: 0, y: 0, width, height }, SCENE);
  const g = gridRect(width, height);
  const grid = { ...g, x: g.x + (opts.shift?.x ?? 0), y: g.y + (opts.shift?.y ?? 0) };
  const cw = grid.width / COLS;
  const ch = grid.height / ROWS;
  fill(img, grid, EMPTY);
  const t = Math.max(2, Math.round(cw / 26));
  for (let c = 0; c <= COLS; c++)
    fill(img, { x: grid.x + c * cw - t / 2, y: grid.y, width: t, height: grid.height }, LINE);
  for (let r = 0; r <= ROWS; r++)
    fill(img, { x: grid.x, y: grid.y + r * ch - t / 2, width: grid.width, height: t }, LINE);
  for (const p of placements) {
    const icon = icons.find((i) => i.name === p.name);
    if (!icon) throw new Error(`no icon fixture for ${p.name}`);
    const x0 = Math.round(grid.x + p.col * cw + t / 2);
    const y0 = Math.round(grid.y + p.row * ch + t / 2);
    const x1 = Math.round(grid.x + (p.col + icon.width) * cw - t / 2);
    const y1 = Math.round(grid.y + (p.row + icon.height) * ch - t / 2);
    fill(img, { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, BLUE);
    blit(img, resample(icon.art, x1 - x0, y1 - y0), x0, y0);
  }
  const noise = opts.noise ?? 0;
  if (noise > 0) {
    const rand = rng(opts.seed ?? 7);
    for (let i = 0; i < img.bgra.length; i += 4)
      for (let c = 0; c < 3; c++) {
        const v = img.bgra[i + c]! + Math.round((rand() * 2 - 1) * noise);
        img.bgra[i + c] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
  }
  return { image: img, grid };
}

/** Look-alike candidates: each real icon flipped, with its channels swapped and scaled, under a new name. */
export function decoys(icons: IconFixture[], perIcon: number): Candidate[] {
  const out: Candidate[] = [];
  const perms = [
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1],
    [0, 2, 1],
    [2, 1, 0],
    [1, 0, 2],
  ];
  for (const icon of icons) {
    for (let k = 0; k < perms.length * 2 && out.length < perIcon * icons.length; k++) {
      const perm = perms[k % perms.length]!;
      const flip = k >= perms.length;
      if (!flip && k === 0) continue;
      const art = blank(icon.art.width, icon.art.height);
      for (let y = 0; y < art.height; y++)
        for (let x = 0; x < art.width; x++) {
          const s = (y * art.width + (flip ? art.width - 1 - x : x)) * 4;
          const d = (y * art.width + x) * 4;
          for (let c = 0; c < 3; c++) art.bgra[d + c] = icon.art.bgra[s + perm[c]!]!;
          art.bgra[d + 3] = icon.art.bgra[s + 3]!;
        }
      const spec = { ...specOf(icon), id: `${icon.file}#${k}`, name: `${icon.name} decoy ${k}` };
      const c = buildCandidate(spec, art);
      if (c) out.push(c);
    }
  }
  return out;
}
