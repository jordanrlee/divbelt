import { describe, expect, it } from 'vitest';
import {
  HISTORY_LIMIT,
  addStroke,
  appendPoint,
  canRedo,
  canUndo,
  clearStrokes,
  createHistory,
  eraseStrokes,
  hitStrokes,
  newStrokeId,
  parseStrokes,
  redo,
  serializeStrokes,
  smoothPath,
  strokeBounds,
  undo,
  type Stroke,
} from '../src/shared/model';

const s = (id: string, points: number[], width = 4): Stroke => ({ id, color: 'bone', width, points });

describe('history', () => {
  it('adds strokes and undoes and redoes them in order', () => {
    let h = createHistory();
    h = addStroke(h, s('a', [0, 0, 10, 0]));
    h = addStroke(h, s('b', [0, 10, 10, 10]));
    expect(h.strokes.map((x) => x.id)).toEqual(['a', 'b']);
    h = undo(h);
    expect(h.strokes.map((x) => x.id)).toEqual(['a']);
    expect(canRedo(h)).toBe(true);
    h = undo(h);
    expect(h.strokes).toEqual([]);
    expect(canUndo(h)).toBe(false);
    expect(undo(h)).toBe(h);
    h = redo(redo(h));
    expect(h.strokes.map((x) => x.id)).toEqual(['a', 'b']);
    expect(redo(h)).toBe(h);
  });

  it('drops the redo stack on a new change', () => {
    let h = addStroke(addStroke(createHistory(), s('a', [0, 0])), s('b', [1, 1]));
    h = addStroke(undo(h), s('c', [2, 2]));
    expect(canRedo(h)).toBe(false);
    expect(h.strokes.map((x) => x.id)).toEqual(['a', 'c']);
  });

  it('ignores a stroke without points', () => {
    const h = createHistory();
    expect(addStroke(h, s('a', []))).toBe(h);
  });

  it('erases several strokes as one step and ignores unknown ids', () => {
    let h = [s('a', [0, 0]), s('b', [5, 5]), s('c', [9, 9])].reduce(addStroke, createHistory());
    expect(eraseStrokes(h, ['zz'])).toBe(h);
    h = eraseStrokes(h, ['a', 'c']);
    expect(h.strokes.map((x) => x.id)).toEqual(['b']);
    h = undo(h);
    expect(h.strokes.map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });

  it('clears as one undoable step and does nothing on an empty board', () => {
    const empty = createHistory();
    expect(clearStrokes(empty)).toBe(empty);
    let h = addStroke(addStroke(empty, s('a', [0, 0])), s('b', [1, 1]));
    h = clearStrokes(h);
    expect(h.strokes).toEqual([]);
    expect(undo(h).strokes.map((x) => x.id)).toEqual(['a', 'b']);
  });

  it('keeps a bounded undo stack', () => {
    let h = createHistory();
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) h = addStroke(h, s(`s${i}`, [i, i]));
    expect(h.past.length).toBe(HISTORY_LIMIT);
  });

  it('starts from loaded strokes with empty stacks', () => {
    const h = createHistory([s('a', [0, 0])]);
    expect(canUndo(h)).toBe(false);
    expect(h.strokes).toHaveLength(1);
  });
});

describe('points and hits', () => {
  it('skips points closer than the gap and rounds to half pixels', () => {
    const p: number[] = [];
    expect(appendPoint(p, 1.26, 2.74)).toBe(true);
    expect(appendPoint(p, 1.5, 3)).toBe(false);
    expect(appendPoint(p, 10, 3)).toBe(true);
    expect(p).toEqual([1.5, 2.5, 10, 3]);
  });

  it('hits a stroke within the eraser radius plus half the line width', () => {
    const line = s('a', [0, 0, 100, 0], 10);
    expect(hitStrokes([line], 50, 14, 10)).toEqual(['a']);
    expect(hitStrokes([line], 50, 16, 10)).toEqual([]);
    expect(hitStrokes([line], 112, 0, 10)).toEqual(['a']);
    expect(hitStrokes([s('dot', [5, 5], 2)], 5, 14, 10)).toEqual(['dot']);
    expect(hitStrokes([s('dot', [5, 5], 2)], 5, 17, 10)).toEqual([]);
  });

  it('measures bounds including the line width', () => {
    expect(strokeBounds([])).toBeNull();
    expect(strokeBounds([s('a', [10, 20, 30, 40], 4), s('b', [0, 50], 2)])).toEqual({
      x: -1,
      y: 18,
      width: 33,
      height: 33,
    });
  });

  it('builds a smooth path through segment midpoints', () => {
    expect(smoothPath([])).toEqual([]);
    expect(smoothPath([1, 2])).toEqual([
      { op: 'move', x: 1, y: 2 },
      { op: 'line', x: 1, y: 2 },
    ]);
    expect(smoothPath([0, 0, 10, 0])).toEqual([
      { op: 'move', x: 0, y: 0 },
      { op: 'line', x: 10, y: 0 },
    ]);
    expect(smoothPath([0, 0, 10, 0, 10, 10])).toEqual([
      { op: 'move', x: 0, y: 0 },
      { op: 'quad', cx: 10, cy: 0, x: 10, y: 5 },
      { op: 'line', x: 10, y: 10 },
    ]);
  });

  it('makes unique stroke ids', () => {
    const ids = new Set(Array.from({ length: 500 }, () => newStrokeId(1000)));
    expect(ids.size).toBe(500);
  });
});

describe('serialize', () => {
  it('round-trips strokes exactly', () => {
    const strokes = [s('a', [0.5, 1, 2, 3.5]), { ...s('b', [4, 4], 12), color: 'magic' as const }];
    expect(parseStrokes(serializeStrokes(strokes))).toEqual(strokes);
  });

  it('drops malformed strokes and bad input', () => {
    expect(parseStrokes('not json')).toEqual([]);
    expect(parseStrokes('{"a":1}')).toEqual([]);
    expect(parseStrokes(null)).toEqual([]);
    const good = s('ok', [1, 2]);
    expect(
      parseStrokes([
        good,
        { ...good, id: 1 },
        { ...good, color: 'pink' },
        { ...good, width: 0 },
        { ...good, points: [1, 2, 3] },
        { ...good, points: [] },
        { ...good, points: [1, 'x'] },
        { ...good, points: [1, Number.NaN] },
      ]),
    ).toEqual([good]);
  });

  it('copies points so later edits do not leak', () => {
    const input = [s('a', [1, 2])];
    const out = parseStrokes(input);
    out[0]!.points.push(3, 4);
    expect(input[0]!.points).toEqual([1, 2]);
  });
});
