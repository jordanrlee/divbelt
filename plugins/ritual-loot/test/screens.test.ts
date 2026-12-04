import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkGrid } from '../src/shared/cells';
import { gridRect } from '../src/shared/geometry';
import { crop } from '../src/shared/image';
import { readGrid } from '../src/shared/scan';
import { readPng } from './support/png';
import { candidatesOf, loadIcons } from './support/synth';

// each screen is a full game window PNG, the same file DIVBELT_FAKE_SCREEN takes in the e2e suite,
// with a JSON file of the same name: { "expect": [{ "name": "Mageblood", "col": 0, "row": 0 }] }
const DIR = fileURLToPath(new URL('./fixtures/screens', import.meta.url));
const screens = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.png')) : [];

interface Expectation {
  expect: Array<{ name: string; col: number; row: number }>;
}

describe('real screenshots', { timeout: 120_000 }, () => {
  it.skipIf(screens.length > 0)('has no screenshots yet', () => {
    expect(screens).toEqual([]);
  });

  it.each(screens)('reads %s', async (file) => {
    const want = JSON.parse(readFileSync(join(DIR, file.replace(/\.png$/, '.json')), 'utf8')) as Expectation;
    const game = readPng(join(DIR, file));
    const grid = crop(game, gridRect(game.width, game.height));
    expect(checkGrid(grid).columns).toBeGreaterThan(0.2);
    const r = await readGrid(grid, candidatesOf(loadIcons()));
    const sure = r.found.filter((f) => f.verdict.confident);
    for (const w of want.expect)
      expect(
        sure.some((f) => f.col === w.col && f.row === w.row && f.verdict.best.name === w.name),
        w.name,
      ).toBe(true);
  });
});
