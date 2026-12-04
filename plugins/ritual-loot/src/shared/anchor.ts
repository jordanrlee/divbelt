import { COLS, ROWS } from './geometry';
import { clamp, type Box, type Pixels } from './image';

export interface AnchorEstimate {
  /** Offset in pixels where the cell lines fit best, relative to the computed grid. */
  dx: number;
  dy: number;
  /** Line fit at the computed grid and at the best offset, 0 to 1. */
  base: number;
  best: number;
}

const isLine = (r: number, g: number, b: number) =>
  r >= 22 && g >= 15 && b <= 52 && r >= b * 1.18 && g >= b * 1.02;

/** Searches a few pixels around the computed grid for the offset where the brown cell lines line up best. */
export function estimateAnchor(
  game: Pixels,
  grid: Box,
  radius = Math.max(2, Math.round(grid.height / ROWS / 5)),
): AnchorEstimate {
  const x0 = clamp(Math.round(grid.x) - radius - 1, 0, game.width);
  const x1 = clamp(Math.round(grid.x + grid.width) + radius + 2, 0, game.width);
  const y0 = clamp(Math.round(grid.y) - radius - 1, 0, game.height);
  const y1 = clamp(Math.round(grid.y + grid.height) + radius + 2, 0, game.height);
  const cols = new Float64Array(game.width);
  const rows = new Float64Array(game.height);
  const gy0 = clamp(Math.round(grid.y), 0, game.height);
  const gy1 = clamp(Math.round(grid.y + grid.height), 0, game.height);
  const gx0 = clamp(Math.round(grid.x), 0, game.width);
  const gx1 = clamp(Math.round(grid.x + grid.width), 0, game.width);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const o = (y * game.width + x) * 4;
      if (!isLine(game.bgra[o + 2]!, game.bgra[o + 1]!, game.bgra[o]!)) continue;
      if (y >= gy0 && y < gy1) cols[x]! += 1 / Math.max(1, gy1 - gy0);
      if (x >= gx0 && x < gx1) rows[y]! += 1 / Math.max(1, gx1 - gx0);
    }
  }
  // the center pixel counts fully and its neighbors half, so a thick line peaks at its middle
  const peak = (p: Float64Array, at: number) => {
    const v = (i: number) => (i >= 0 && i < p.length ? p[i]! : 0);
    return (v(at) + (v(at - 1) + v(at + 1)) / 2) / 2;
  };
  const fit = (p: Float64Array, start: number, step: number, count: number, d: number) => {
    let s = 0;
    for (let i = 0; i <= count; i++) s += peak(p, Math.round(start + d + i * step));
    return s / (count + 1);
  };
  const cw = grid.width / COLS;
  const ch = grid.height / ROWS;
  let dx = 0;
  let bx = -1;
  let dy = 0;
  let by = -1;
  for (let d = -radius; d <= radius; d++) {
    const fx = fit(cols, grid.x, cw, COLS, d);
    if (fx > bx + 1e-9 || (Math.abs(fx - bx) <= 1e-9 && Math.abs(d) < Math.abs(dx))) [bx, dx] = [fx, d];
    const fy = fit(rows, grid.y, ch, ROWS, d);
    if (fy > by + 1e-9 || (Math.abs(fy - by) <= 1e-9 && Math.abs(d) < Math.abs(dy))) [by, dy] = [fy, d];
  }
  const base = (fit(cols, grid.x, cw, COLS, 0) + fit(rows, grid.y, ch, ROWS, 0)) / 2;
  return { dx, dy, base, best: (bx + by) / 2 };
}
