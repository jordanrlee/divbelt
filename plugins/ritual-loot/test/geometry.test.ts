import { describe, expect, it } from 'vitest';
import {
  cellSize,
  cellsBox,
  footprintBox,
  gridRect,
  isItemSize,
  toWindowUnits,
} from '../src/shared/geometry';

describe('grid position by game size', () => {
  it.each([
    [1280, 720, { x: 204, y: 177, width: 422, height: 352 }],
    [1920, 1080, { x: 306, y: 266, width: 633, height: 527 }],
    [2560, 1440, { x: 408, y: 355, width: 844, height: 703 }],
    [3440, 1440, { x: 845, y: 355, width: 844, height: 703 }],
    [3840, 2160, { x: 612, y: 532, width: 1266, height: 1055 }],
    [5120, 2880, { x: 819, y: 710, width: 1688, height: 1406 }],
  ])('places the grid in a %ix%i game', (w, h, rect) => {
    expect(gridRect(w, h)).toEqual(rect);
  });

  it('keeps a minimum size in a tiny window', () => {
    const r = gridRect(400, 300);
    expect(r.width).toBe(288);
    expect(r.height).toBe(240);
  });

  it('scales the cell with the game height only', () => {
    expect(cellSize(1080)).toBeCloseTo(52.74, 2);
    expect(cellSize(2160)).toBeCloseTo(105.48, 2);
    const g = gridRect(1920, 1080);
    expect(g.width / 12).toBeCloseTo(cellSize(1080), 0);
    expect(g.height / 10).toBeCloseTo(cellSize(1080), 0);
  });

  it('nudges the grid 2 px right on a 5K screen', () => {
    const base = gridRect(4999, 2880).x;
    expect(gridRect(5000, 2880).x - base).toBe(3);
  });
});

describe('footprints', () => {
  it('insets a footprint 3 px from its cell lines', () => {
    expect(footprintBox(600, 500, 1, 2, 2, 1)).toEqual({ x: 53, y: 103, width: 94, height: 44 });
  });

  it('clips at the grid edge and refuses tiny boxes', () => {
    expect(footprintBox(600, 500, 11, 9, 1, 1)).toEqual({ x: 553, y: 453, width: 44, height: 44 });
    expect(footprintBox(120, 100, 0, 0, 1, 1)).toBeNull();
  });

  it('gives whole cell boxes without the inset', () => {
    expect(cellsBox(600, 500, 1, 2, 2, 1)).toEqual({ x: 50, y: 100, width: 100, height: 50 });
  });

  it('knows the item sizes a grid holds', () => {
    expect(isItemSize(2, 4)).toBe(true);
    expect(isItemSize(1, 2)).toBe(true);
    expect(isItemSize(3, 1)).toBe(false);
  });

  it('converts capture pixels to game window units', () => {
    expect(toWindowUnits({ x: 125, y: 250, width: 50, height: 25 }, 1.25)).toEqual({
      x: 100,
      y: 200,
      width: 40,
      height: 20,
    });
    expect(toWindowUnits({ x: 10, y: 10, width: 10, height: 10 }, 0)).toEqual({
      x: 10,
      y: 10,
      width: 10,
      height: 10,
    });
  });
});
