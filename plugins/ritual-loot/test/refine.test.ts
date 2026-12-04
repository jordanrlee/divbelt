import { describe, expect, it } from 'vitest';
import { solveLayout, strongEnough, type Hypothesis } from '../src/shared/detect';
import { gridRect } from '../src/shared/geometry';
import { crop, type Pixels } from '../src/shared/image';
import {
  bestAt,
  mergeAcrossMissingLines,
  noInnerLines,
  recoverBrynhandsMark,
  splitFalseTwoByFourSideStacks,
  splitFalseTwoByFourStacks,
  splitFalseTwoByThreeBucklerStacks,
} from '../src/shared/refine';
import { candidatesOf, drawScene, loadIcons, type Placement } from './support/synth';

const icons = loadIcons();
const cands = candidatesOf(icons);
const byName = (n: string) => cands.find((c) => c.name === n)!;

const hyp = (
  name: string,
  col: number,
  row: number,
  w: number,
  h: number,
  similarity: number,
  margin = 0.05,
  activity = 0.5,
  selection = similarity * 100 + margin * 42 + activity * 4,
): Hypothesis => ({ col, row, w, h, candidate: byName(name), similarity, margin, activity, selection });

const ids = (list: Hypothesis[]) => list.map((h) => `${h.candidate.name}@${h.col},${h.row} ${h.w}x${h.h}`);

/** The reward grid of a 1920x1080 window with the given rewards. */
const grid = (placements: Placement[]): Pixels =>
  crop(drawScene(1920, 1080, icons, placements, { noise: 4 }).image, gridRect(1920, 1080));

describe('layout claims', () => {
  it('never lets a weak large claim swallow a clearly better item inside it', () => {
    // a lone 2x4 candidate gets its whole score as lead, which once beat a far better 2x3
    const tall = hyp('Quill Rain', 0, 0, 2, 4, 0.485, 0.485, 0.64);
    const armour = hyp('Tabula Rasa', 0, 0, 2, 3, 0.871, 0.197, 0.72);
    expect(ids(solveLayout([tall, armour]))).toEqual(['Tabula Rasa@0,0 2x3']);
  });
});

describe('false stack splits', () => {
  it('picks the best hypothesis for an exact footprint', () => {
    const a = hyp('The Taming', 3, 2, 1, 1, 0.6);
    const b = hyp("Kalandra's Touch", 3, 2, 1, 1, 0.8);
    expect(bestAt([a, b, hyp('Death Articulated', 3, 2, 2, 2, 0.9)], 3, 2, 1, 1)).toBe(b);
    expect(bestAt([a], 0, 0, 1, 1)).toBeNull();
  });

  it('splits a weak 2x4 into a 1x4 beside four clear singles', () => {
    const big = hyp('Quill Rain', 2, 1, 2, 4, 0.6);
    const tall = hyp('The Ordained', 2, 1, 1, 4, 0.8, 0.05, 0.5);
    const singles = [0, 1, 2, 3].map((i) => hyp('The Taming', 3, 1 + i, 1, 1, 0.8));
    const out = splitFalseTwoByFourSideStacks([big], [big, tall, ...singles]);
    expect(ids(out)).toEqual([
      'The Ordained@2,1 1x4',
      'The Taming@3,1 1x1',
      'The Taming@3,2 1x1',
      'The Taming@3,3 1x1',
      'The Taming@3,4 1x1',
    ]);
    // a strong 2x4 stays whole
    const sure = { ...big, similarity: 0.7 };
    expect(splitFalseTwoByFourSideStacks([sure], [sure, tall, ...singles])).toEqual([sure]);
    // one weak single keeps it whole too
    const weak = [...singles.slice(0, 3), hyp('The Taming', 3, 4, 1, 1, 0.7)];
    expect(splitFalseTwoByFourSideStacks([big], [big, tall, ...weak])).toEqual([big]);
  });

  it('splits a weak 2x3 into a buckler and two clear singles', () => {
    const big = hyp('Tabula Rasa', 0, 0, 2, 3, 0.65);
    const buckler = hyp('Rondel de Ezo', 0, 1, 2, 2, 0.8);
    const a = hyp('The Taming', 0, 0, 1, 1, 0.8);
    const b = hyp("Kalandra's Touch", 1, 0, 1, 1, 0.8);
    expect(ids(splitFalseTwoByThreeBucklerStacks([big], [big, buckler, a, b]))).toEqual([
      'The Taming@0,0 1x1',
      'Rondel de Ezo@0,1 2x2',
      "Kalandra's Touch@1,0 1x1",
    ]);
    expect(splitFalseTwoByThreeBucklerStacks([big], [big, buckler, a])).toEqual([big]);
  });

  it('splits a 2x4 into two singles above a 2x3 only where a cell line runs between them', () => {
    const img = grid([
      { name: 'The Taming', col: 0, row: 0 },
      { name: "Kalandra's Touch", col: 1, row: 0 },
      { name: 'Tabula Rasa', col: 0, row: 1 },
    ]);
    const big = hyp('Quill Rain', 0, 0, 2, 4, 0.6, 0.05, 0.5, 60);
    const parts = [
      hyp('The Taming', 0, 0, 1, 1, 0.8),
      hyp("Kalandra's Touch", 1, 0, 1, 1, 0.8),
      hyp('Tabula Rasa', 0, 1, 2, 3, 0.8),
    ];
    expect(ids(splitFalseTwoByFourStacks(img, [big], [big, ...parts]))).toEqual([
      'The Taming@0,0 1x1',
      'Tabula Rasa@0,1 2x3',
      "Kalandra's Touch@1,0 1x1",
    ]);
    // one tall bow: no line under the top row, so the 2x4 stays
    const bow = grid([{ name: 'Quill Rain', col: 0, row: 0 }]);
    expect(splitFalseTwoByFourStacks(bow, [big], [big, ...parts])).toEqual([big]);
  });
});

describe('cell lines', () => {
  it('sees no line inside one item and a line between two', () => {
    const img = grid([
      { name: 'Mageblood', col: 4, row: 0 },
      { name: 'Omen of Light', col: 4, row: 2 },
      { name: 'Omen of Chance', col: 5, row: 2 },
    ]);
    expect(noInnerLines(img, hyp('Mageblood', 4, 0, 2, 1, 0.7))).toBe(true);
    expect(noInnerLines(img, hyp('Mageblood', 4, 2, 2, 1, 0.7))).toBe(false);
  });

  it('joins small items that fill a strong item with no line between them', () => {
    const img = grid([
      { name: 'Mageblood', col: 4, row: 0 },
      { name: 'Omen of Light', col: 4, row: 2 },
      { name: 'Omen of Chance', col: 5, row: 2 },
    ]);
    const belt = hyp('Mageblood', 4, 0, 2, 1, 0.69, 0.17);
    const halves = [
      hyp('Omen of Sinistral Exaltation', 4, 0, 1, 1, 0.67),
      hyp('Omen of Chance', 5, 0, 1, 1, 0.78),
    ];
    expect(ids(mergeAcrossMissingLines(img, halves, [belt, ...halves], strongEnough))).toEqual([
      'Mageblood@4,0 2x1',
    ]);
    // two real omens side by side have a line between them and stay two
    const pair = [hyp('Omen of Light', 4, 2, 1, 1, 0.8), hyp('Omen of Chance', 5, 2, 1, 1, 0.8)];
    const fake = hyp('Mageblood', 4, 2, 2, 1, 0.69, 0.17);
    expect(mergeAcrossMissingLines(img, pair, [fake, ...pair], strongEnough)).toEqual(pair);
  });
});

describe("Brynhand's Mark", () => {
  it('recovers the mace from small items that exactly fill its footprint', () => {
    const img = grid([{ name: "Brynhand's Mark", col: 3, row: 4 }]);
    const pieces = [
      hyp('The Taming', 3, 4, 1, 1, 0.6),
      hyp('Mageblood', 3, 5, 2, 1, 0.6),
      hyp('The Taming', 4, 4, 1, 1, 0.6),
      hyp('Headhunter', 3, 6, 2, 1, 0.6),
    ];
    const out = recoverBrynhandsMark(img, pieces, cands, 0.56, 3);
    expect(ids(out)).toEqual(["Brynhand's Mark@3,4 2x3"]);
    // too few pieces, or a piece that runs outside the footprint, leaves them alone
    expect(recoverBrynhandsMark(img, pieces, cands, 0.56, 5)).toEqual(pieces);
    const spill = [...pieces.slice(0, 3), hyp('Headhunter', 2, 6, 2, 1, 0.6)];
    expect(recoverBrynhandsMark(img, spill, cands, 0.56, 3)).toEqual(spill);
  });
});
