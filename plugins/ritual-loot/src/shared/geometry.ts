import type { Box } from './image';

/** The reward window is a grid of 12 columns and 10 rows of inventory cells. */
export const COLS = 12;
export const ROWS = 10;

/** Item footprints in cells, largest first. */
export const ITEM_SIZES: ReadonlyArray<readonly [number, number]> = [
  [2, 4],
  [2, 3],
  [2, 2],
  [2, 1],
  [1, 4],
  [1, 3],
  [1, 2],
  [1, 1],
];

export const isItemSize = (w: number, h: number): boolean =>
  ITEM_SIZES.some(([iw, ih]) => iw === w && ih === h);

const CELL_BY_HEIGHT = 0.04883333333333333;
const GRID_WIDTH_BY_HEIGHT = 0.586;
const GRID_HEIGHT_BY_HEIGHT = 293 / 600;
const GRID_TOP_BY_HEIGHT = 0.2465;
const INVENTORY_WIDTH_BY_HEIGHT = 493 / 800;
const INVENTORY_MAX_WIDTH = 0.49;
const LEFT_BIAS = 0.0036;

/** One inventory cell in pixels for a game window of the given height. */
export const cellSize = (gameHeight: number): number => gameHeight * CELL_BY_HEIGHT;

/**
 * Where the reward grid sits in a game image of the given size, in its pixels. The grid centers
 * in the space left of the inventory panel, a little left of the middle, and scales with height.
 */
export function gridRect(gameWidth: number, gameHeight: number): Box {
  const width = Math.max(288, Math.round(gameHeight * GRID_WIDTH_BY_HEIGHT));
  const height = Math.max(240, Math.round(gameHeight * GRID_HEIGHT_BY_HEIGHT));
  const inventory = Math.min(gameHeight * INVENTORY_WIDTH_BY_HEIGHT, gameWidth * INVENTORY_MAX_WIDTH);
  const slack = Math.max(0, gameWidth - inventory);
  let center = slack / 2 - slack * LEFT_BIAS;
  if (gameWidth >= 5000 && gameHeight >= 2800) center += 2;
  return {
    x: Math.round(center - width / 2),
    y: Math.round(gameHeight * GRID_TOP_BY_HEIGHT),
    width,
    height,
  };
}

/** The pixel box of an item footprint inside a grid image, inset 3 px from the cell lines; null when too small. */
export function footprintBox(
  gridWidth: number,
  gridHeight: number,
  col: number,
  row: number,
  w: number,
  h: number,
): Box | null {
  const cw = gridWidth / COLS;
  const ch = gridHeight / ROWS;
  const x0 = Math.max(0, Math.round(col * cw + 3));
  const y0 = Math.max(0, Math.round(row * ch + 3));
  const x1 = Math.min(gridWidth, Math.round((col + w) * cw - 3));
  const y1 = Math.min(gridHeight, Math.round((row + h) * ch - 3));
  if (x1 - x0 < 18 || y1 - y0 < 18) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** The box of whole cells, without the inset, in grid pixels. */
export function cellsBox(
  gridWidth: number,
  gridHeight: number,
  col: number,
  row: number,
  w: number,
  h: number,
): Box {
  const cw = gridWidth / COLS;
  const ch = gridHeight / ROWS;
  return { x: col * cw, y: row * ch, width: w * cw, height: h * ch };
}

/** Converts a box in physical pixels to game window units. */
export const toWindowUnits = (b: Box, scale: number): Box => {
  const s = scale > 0 ? scale : 1;
  return { x: b.x / s, y: b.y / s, width: b.width / s, height: b.height / s };
};
