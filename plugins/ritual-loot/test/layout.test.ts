import { describe, expect, it } from 'vitest';
import type { Candidate } from '../src/shared/candidates';
import {
  bestLayout,
  isProtected,
  layoutScore,
  marginOf,
  preferTallItems,
  rectMask,
  solveLayout,
  strongEnough,
  type Hypothesis,
} from '../src/shared/detect';
import { candidatesOf, decoys, loadIcons } from './support/synth';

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
): Hypothesis => ({
  col,
  row,
  w,
  h,
  candidate: byName(name),
  similarity,
  margin,
  activity,
  selection: similarity * 100 + margin * 42 + activity * 4,
});

const ids = (list: Hypothesis[]) => list.map((h) => `${h.candidate.name}@${h.col},${h.row}`);

describe('hypothesis checks', () => {
  it('asks more of a one-cell item than of a large one', () => {
    expect(strongEnough(hyp('The Taming', 0, 0, 1, 1, 0.59))).toBe(false);
    expect(strongEnough(hyp('The Taming', 0, 0, 1, 1, 0.61))).toBe(true);
    expect(strongEnough(hyp('Death Articulated', 0, 0, 2, 2, 0.61))).toBe(false);
    expect(strongEnough(hyp('Death Articulated', 0, 0, 2, 2, 0.63))).toBe(true);
    expect(strongEnough(hyp('Tabula Rasa', 0, 0, 2, 3, 0.58))).toBe(true);
    expect(strongEnough(hyp('Quill Rain', 0, 0, 2, 4, 0.54, 0.004, 0.02))).toBe(true);
  });

  it('lets omens through with a small lead', () => {
    expect(strongEnough(hyp('Omen of Light', 0, 0, 1, 1, 0.55, 0.002, 0.01))).toBe(true);
    expect(strongEnough(hyp('Omen of Light', 0, 0, 1, 1, 0.55, 0.001, 0.01))).toBe(false);
  });

  it('protects clear large items before the layout search', () => {
    expect(isProtected(hyp('Quill Rain', 0, 0, 2, 4, 0.5, 0.02, 0.05))).toBe(true);
    expect(isProtected(hyp('Death Articulated', 0, 0, 2, 2, 0.72, 0.02))).toBe(true);
    expect(isProtected(hyp('Death Articulated', 0, 0, 2, 2, 0.68, 0.02))).toBe(false);
    expect(isProtected(hyp('The Taming', 0, 0, 1, 1, 0.99, 0.5))).toBe(false);
  });

  it('scores a two by four item well above the same fit on one cell', () => {
    expect(layoutScore(hyp('Quill Rain', 0, 0, 2, 4, 0.7))).toBeGreaterThan(
      layoutScore(hyp('The Taming', 0, 0, 1, 1, 0.9)),
    );
  });
});

describe('margins', () => {
  it('measures the lead over the best match that looks different', () => {
    const tabula = byName('Tabula Rasa');
    const recolor = decoys(icons, 12).find((d) => d.name === 'Tabula Rasa decoy 1')!;
    const other = byName('Rathpith Globe');
    const list = [
      { candidate: tabula, score: 0.8 },
      { candidate: recolor, score: 0.79 },
      { candidate: other, score: 0.6 },
    ];
    expect(marginOf(list, list[0]!)).toBeCloseTo(0.2, 6);
  });

  it('falls back to the weakest listed match when all of them look alike', () => {
    const tabula = byName('Tabula Rasa');
    const copies: Candidate[] = [1, 2].map((k) => ({ ...tabula, id: `copy${k}` }));
    const list = [
      { candidate: tabula, score: 0.8 },
      { candidate: copies[0]!, score: 0.79 },
      { candidate: copies[1]!, score: 0.7 },
    ];
    expect(marginOf(list, list[0]!)).toBeCloseTo(0.1, 6);
  });
});

describe('layout search', () => {
  it('picks the non-overlapping set with the best total', () => {
    const big = hyp('Death Articulated', 0, 0, 2, 2, 0.66, 0.03);
    const singles = [
      hyp('The Taming', 0, 0, 1, 1, 0.9, 0.2),
      hyp('Bursting Decay', 1, 0, 1, 1, 0.9, 0.2),
      hyp("Kalandra's Touch", 0, 1, 1, 1, 0.9, 0.2),
      hyp('Omen of Light', 1, 1, 1, 1, 0.9, 0.2),
    ];
    expect(ids(bestLayout([big, ...singles]))).toEqual(ids(singles));
    const faint = hyp('The Taming', 0, 0, 1, 1, 0.77, 0.04);
    expect(ids(bestLayout([big, faint]))).toEqual(ids([big]));
  });

  it('leaves weak hypotheses out', () => {
    expect(bestLayout([hyp('The Taming', 3, 3, 1, 1, 0.5, 0.2)])).toEqual([]);
  });

  it('does not let a protected footprint swallow two clear single items', () => {
    const belt = hyp('Headhunter', 0, 5, 2, 1, 0.701, 0.065, 0.76);
    expect(isProtected(belt)).toBe(true);
    const omen = hyp('Omen of Chance', 0, 5, 1, 1, 0.855, 0.077, 0.67);
    const ring = hyp('The Taming', 1, 5, 1, 1, 0.803, 0.154, 0.79);
    expect(ids(solveLayout([belt, omen, ring]))).toEqual(ids([omen, ring]));
    expect(ids(solveLayout([belt, omen]))).toEqual(ids([belt]));
  });

  it('prefers one strong tall item over the small ones inside it', () => {
    const tall = hyp('The Ordained', 4, 0, 1, 4, 0.8, 0.05, 0.2);
    const parts = [0, 1, 2, 3].map((r) => hyp('The Taming', 4, r, 1, 1, 0.62, 0.01, 0.2));
    expect(ids(preferTallItems(parts, [tall, ...parts]))).toEqual(ids([tall]));
  });

  it('builds cell masks row by row', () => {
    expect(rectMask(0, 0, 1, 1)).toBe(1n);
    expect(rectMask(1, 1, 2, 1)).toBe((1n << 13n) | (1n << 14n));
  });
});
