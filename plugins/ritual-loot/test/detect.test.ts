import { describe, expect, it } from 'vitest';
import { timeSlicer } from '../src/main/index';
import type { Candidate } from '../src/shared/candidates';
import { gridRect } from '../src/shared/geometry';
import { crop } from '../src/shared/image';
import { readGrid, type GridResult } from '../src/shared/scan';
import { candidatesOf, decoys, drawScene, loadIcons, type Placement } from './support/synth';

const icons = loadIcons();
const candidates = candidatesOf(icons);

/** Every fixture icon, packed into one reward window. */
const FULL: Placement[] = [
  { name: 'Tabula Rasa', col: 0, row: 0 },
  { name: 'Death Articulated', col: 2, row: 0 },
  { name: 'Mageblood', col: 4, row: 0 },
  { name: 'Bursting Decay', col: 6, row: 0 },
  { name: 'Omen of Light', col: 7, row: 0 },
  { name: 'Quill Rain', col: 8, row: 0 },
  { name: 'The Ordained', col: 10, row: 0 },
  { name: "Runeseeker's Call", col: 11, row: 0 },
  { name: 'Omen of Chance', col: 0, row: 5 },
  { name: 'The Taming', col: 1, row: 5 },
  { name: 'Headhunter', col: 2, row: 5 },
  { name: 'Rathpith Globe', col: 4, row: 5 },
  { name: "Kalandra's Touch", col: 6, row: 5 },
  { name: 'Omen of Refreshment', col: 7, row: 5 },
  { name: 'Omen of Sinistral Exaltation', col: 7, row: 6 },
];

async function scan(width: number, height: number, placements: Placement[], opts = {}, list = candidates) {
  const scene = drawScene(width, height, icons, placements, opts);
  return readGrid(crop(scene.image, gridRect(width, height)), list);
}

const named = (r: GridResult) =>
  r.found
    .filter((f) => f.verdict.confident)
    .map((f) => ({ name: f.verdict.best.name, col: f.col, row: f.row }))
    .sort((a, b) => a.col - b.col || a.row - b.row);

const expected = (p: Placement[]) => [...p].sort((a, b) => a.col - b.col || a.row - b.row);

describe('reading a reward grid', { timeout: 30_000 }, () => {
  it.each([
    [1920, 1080, 6, 0],
    [2560, 1440, 12, 2],
    [3840, 2160, 10, -3],
    [1280, 720, 8, 1],
    [3440, 1440, 8, 0],
  ])('finds and names every reward at %ix%i with noise %i and a %i px offset', async (w, h, noise, shift) => {
    const r = await scan(w, h, FULL, { noise, shift: { x: shift, y: -shift } });
    expect(named(r)).toEqual(expected(FULL));
    expect(r.found).toHaveLength(FULL.length);
  });

  it('gives each found reward its footprint and a box inside the grid', async () => {
    const r = await scan(1920, 1080, [{ name: 'Quill Rain', col: 3, row: 4 }]);
    expect(r.found).toHaveLength(1);
    const f = r.found[0]!;
    expect(f).toMatchObject({ col: 3, row: 4, w: 2, h: 4 });
    // cells are 633 / 12 = 52.75 px wide; the box sits 3 px inside the cell lines
    expect(f.box).toEqual({ x: 161, y: 214, width: 100, height: 205 });
  });

  it('finds nothing in an empty reward window', async () => {
    const r = await scan(1920, 1080, [], { noise: 8 });
    expect(r.found).toEqual([]);
  });

  it('finds a lone omen in the corner', async () => {
    const r = await scan(2560, 1440, [{ name: 'Omen of Refreshment', col: 11, row: 9 }], { noise: 6 });
    expect(named(r)).toEqual([{ name: 'Omen of Refreshment', col: 11, row: 9 }]);
  });

  it('keeps naming right among many look-alike candidates', async () => {
    const crowd = [...candidates, ...decoys(icons, 12)];
    expect(crowd.length).toBeGreaterThan(150);
    const r = await scan(1920, 1080, FULL, { noise: 6 }, crowd);
    // a near-gray ring and its channel-swapped copy look the same, so that one is only marked as unsure
    const sure = named(r);
    const missing = expected(FULL).filter((p) => !sure.some((s) => s.name === p.name && s.col === p.col));
    expect(missing.map((m) => m.name)).toEqual(['Bursting Decay']);
    const ring = r.found.find((f) => f.col === 6 && f.row === 0)!;
    expect(ring.verdict.confident).toBe(false);
    expect(sure.every((s) => FULL.some((p) => p.name === s.name && p.col === s.col && p.row === s.row))).toBe(
      true,
    );
  });
});

describe('timing', () => {
  it('reads a full window against 500 candidates in slices that keep the event loop free', async () => {
    const big: Candidate[] = [...candidates];
    for (let k = 0; big.length < 500; k++)
      for (const c of candidates) big.push({ ...c, id: `${c.id}#${k}`, name: `${c.name} ${k}` });
    const grid = crop(drawScene(2560, 1440, icons, FULL, { noise: 6 }).image, gridRect(2560, 1440));
    let maxGap = 0;
    let last = performance.now();
    const timer = setInterval(() => {
      const t = performance.now();
      maxGap = Math.max(maxGap, t - last);
      last = t;
    }, 2);
    const r = await readGrid(grid, big.slice(0, 500), timeSlicer(12));
    clearInterval(timer);
    expect(r.found.length).toBeGreaterThan(0);
    expect(r.detectMs + r.identifyMs).toBeGreaterThan(0);
    // slices of 12 ms keep stalls well under this bound even on a busy machine
    expect(maxGap).toBeLessThan(250);
  }, 60_000);
});
