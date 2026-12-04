import { COLS, ROWS } from './geometry';
import { clamp, luma, spread, type Box, type Pixels } from './image';

export interface CellMetrics {
  bright: number;
  color: number;
  edge: number;
  blueBias: number;
  redBias: number;
}

export type Background = 'empty' | 'blue' | 'red';

/** Item art over the reward window: not too dark, not the blue or red cell tint, not the brown frame. */
export function isForeground(r: number, g: number, b: number, lum: number, sat: number): boolean {
  if (lum < 11) return false;
  const blueTint = b >= r + 8 && b >= g + 7 && b <= 95 && lum <= 58;
  const redTint = r >= g + 14 && r >= b + 14 && r <= 125 && lum <= 68;
  if (blueTint || redTint) return false;
  if (r >= 20 && r <= 92 && g >= 14 && g <= 72 && b <= 42 && lum <= 58 && sat <= 65) return false;
  return lum >= 24 || sat >= 30;
}

/** The middle of a cell, 12% in from each side. */
export function cellInterior(img: Pixels, col: number, row: number, cw: number, ch: number): Box {
  const x0 = clamp(Math.round(col * cw + cw * 0.12), 0, img.width - 1);
  const y0 = clamp(Math.round(row * ch + ch * 0.12), 0, img.height - 1);
  const x1 = clamp(Math.round((col + 1) * cw - cw * 0.12), x0 + 1, img.width);
  const y1 = clamp(Math.round((row + 1) * ch - ch * 0.12), y0 + 1, img.height);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

export function measureCell(img: Pixels, box: Box): CellMetrics {
  const d = img.bgra;
  let bright = 0;
  let color = 0;
  let n = 0;
  let edge = 0;
  let blue = 0;
  let red = 0;
  const sx = Math.max(1, Math.trunc(box.width / 18));
  const sy = Math.max(1, Math.trunc(box.height / 18));
  for (let y = box.y; y < box.y + box.height; y += sy) {
    let pr = -1;
    let pg = 0;
    let pb = 0;
    for (let x = box.x; x < box.x + box.width; x += sx) {
      const o = (y * img.width + x) * 4;
      const b = d[o]!;
      const g = d[o + 1]!;
      const r = d[o + 2]!;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (max >= 68) bright++;
      if (max - min >= 24 && max >= 35) color++;
      blue += b - (r + g) / 2;
      red += r - (g + b) / 2;
      if (pr >= 0) edge += Math.abs(r - pr) + Math.abs(g - pg) + Math.abs(b - pb);
      pr = r;
      pg = g;
      pb = b;
      n++;
    }
  }
  if (n === 0) return { bright: 0, color: 0, edge: 0, blueBias: 0, redBias: 0 };
  return {
    bright: bright / n,
    color: color / n,
    edge: edge / Math.max(1, n - 1),
    blueBias: blue / n,
    redBias: red / n,
  };
}

/** How busy a cell looks, 0 to 1, from bright, colored and edge pixels. */
export function cellActivity(img: Pixels, col: number, row: number, cw: number, ch: number): number {
  const m = measureCell(img, cellInterior(img, col, row, cw, ch));
  return clamp(m.bright * 0.58 + m.color * 0.76 + Math.min(1, m.edge / 90) * 0.28, 0, 1);
}

/** Share of sampled pixels in a cell, 3 px in from its lines, that look like item art. */
export function artworkCoverage(img: Pixels, col: number, row: number, cw: number, ch: number): number {
  const d = img.bgra;
  const x0 = clamp(Math.round(col * cw + 3), 0, img.width - 1);
  const y0 = clamp(Math.round(row * ch + 3), 0, img.height - 1);
  const x1 = clamp(Math.round((col + 1) * cw - 3), x0 + 1, img.width);
  const y1 = clamp(Math.round((row + 1) * ch - 3), y0 + 1, img.height);
  const sx = Math.max(1, Math.trunc((x1 - x0) / 28));
  const sy = Math.max(1, Math.trunc((y1 - y0) / 28));
  let hit = 0;
  let n = 0;
  for (let y = y0; y < y1; y += sy) {
    for (let x = x0; x < x1; x += sx) {
      const o = (y * img.width + x) * 4;
      const b = d[o]!;
      const g = d[o + 1]!;
      const r = d[o + 2]!;
      if (isForeground(r, g, b, luma(r, g, b), spread(r, g, b))) hit++;
      n++;
    }
  }
  return n ? hit / n : 0;
}

/** Share of a cell, 10% in from its sides, tinted blue or red like a reward cell. */
export function rewardBackground(img: Pixels, col: number, row: number, cw: number, ch: number): number {
  const d = img.bgra;
  const x0 = clamp(Math.round(col * cw + cw * 0.1), 0, img.width - 1);
  const y0 = clamp(Math.round(row * ch + ch * 0.1), 0, img.height - 1);
  const x1 = clamp(Math.round((col + 1) * cw - cw * 0.1), x0 + 1, img.width);
  const y1 = clamp(Math.round((row + 1) * ch - ch * 0.1), y0 + 1, img.height);
  const sx = Math.max(1, Math.trunc((x1 - x0) / 24));
  const sy = Math.max(1, Math.trunc((y1 - y0) / 24));
  let hit = 0;
  let n = 0;
  for (let y = y0; y < y1; y += sy) {
    for (let x = x0; x < x1; x += sx) {
      const o = (y * img.width + x) * 4;
      const b = d[o]!;
      const g = d[o + 1]!;
      const r = d[o + 2]!;
      const l = luma(r, g, b);
      const blue = l >= 6 && l <= 58 && b >= r + 7 && b >= g + 6 && b >= 16;
      const red = l >= 8 && l <= 64 && r >= g + 12 && r >= b + 12 && r >= 24;
      if (blue || red) hit++;
      n++;
    }
  }
  return n ? hit / n : 0;
}

/** The tint of a cell from the median of its dark pixels. */
export function backgroundKind(img: Pixels, box: Box, m: CellMetrics): Background {
  const d = img.bgra;
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const sx = Math.max(1, Math.trunc(box.width / 16));
  const sy = Math.max(1, Math.trunc(box.height / 16));
  for (let y = box.y; y < box.y + box.height; y += sy) {
    for (let x = box.x; x < box.x + box.width; x += sx) {
      const o = (y * img.width + x) * 4;
      const b = d[o]!;
      const g = d[o + 1]!;
      const r = d[o + 2]!;
      const l = luma(r, g, b);
      if (l >= 5 && l <= 48) {
        rs.push(r);
        gs.push(g);
        bs.push(b);
      }
    }
  }
  if (rs.length === 0) return 'empty';
  const mid = (a: number[]) => a.sort((p, q) => p - q)[Math.trunc(a.length / 2)]!;
  const r = mid(rs);
  const g = mid(gs);
  const b = mid(bs);
  if (b >= r + 10 && b >= g + 10 && b >= 20) return 'blue';
  if (r >= g + 16 && r >= b + 16 && r >= 28) return 'red';
  if (m.bright >= 0.13 || m.color >= 0.18) return m.redBias > m.blueBias ? 'red' : 'blue';
  return 'empty';
}

/** How much a thin band looks like the window's dark brown cell lines, 0 to 1. */
function separatorBand(img: Pixels, box: Box): number {
  const d = img.bgra;
  let n = 0;
  let brown = 0;
  let dark = 0;
  const sx = Math.max(1, Math.trunc(box.width / 22));
  const sy = Math.max(1, Math.trunc(box.height / 22));
  for (let y = box.y; y < box.y + box.height; y += sy) {
    for (let x = box.x; x < box.x + box.width; x += sx) {
      const o = (y * img.width + x) * 4;
      const b = d[o]!;
      const g = d[o + 1]!;
      const r = d[o + 2]!;
      if (luma(r, g, b) < 22) dark++;
      if (r >= 22 && g >= 15 && b <= 52 && r >= b * 1.18 && g >= b * 1.02) brown++;
      n++;
    }
  }
  if (n === 0) return 0;
  return clamp((brown / n) * 0.78 + (dark / n) * 0.22, 0, 1);
}

/** The strongest line between two columns along one row, searched 4 px either side. */
export function verticalSeparator(
  img: Pixels,
  boundary: number,
  row: number,
  cw: number,
  ch: number,
): number {
  const x = boundary * cw;
  const top = Math.round(row * ch + ch * 0.1);
  const bottom = Math.round((row + 1) * ch - ch * 0.1);
  let best = 0;
  for (let i = -4; i <= 4; i++) {
    const cx = clamp(Math.round(x + i) - 1, 0, img.width - 1);
    const cy = clamp(top, 0, img.height - 1);
    const box = {
      x: cx,
      y: cy,
      width: Math.min(3, img.width - cx),
      height: Math.max(1, Math.min(img.height, bottom) - cy),
    };
    best = Math.max(best, separatorBand(img, box));
  }
  return best;
}

/** The strongest line between two rows along one column, searched 4 px either side. */
export function horizontalSeparator(
  img: Pixels,
  col: number,
  boundary: number,
  cw: number,
  ch: number,
): number {
  const y = boundary * ch;
  const left = Math.round(col * cw + cw * 0.1);
  const right = Math.round((col + 1) * cw - cw * 0.1);
  let best = 0;
  for (let i = -4; i <= 4; i++) {
    const cy = clamp(Math.round(y + i) - 1, 0, img.height - 1);
    const cx = clamp(left, 0, img.width - 1);
    const box = {
      x: cx,
      y: cy,
      width: Math.max(1, Math.min(img.width, right) - cx),
      height: Math.min(3, img.height - cy),
    };
    best = Math.max(best, separatorBand(img, box));
  }
  return best;
}

export interface GridCheck {
  /** True when the image shows the cell lines of the reward window where they belong. */
  found: boolean;
  /** Average line strength of the inner columns and rows, 0 to 1. */
  columns: number;
  rows: number;
  /** Inner lines that are clearly present. */
  strongColumns: number;
  strongRows: number;
}

/** Checks that a grid image shows the reward window's cell lines. */
export function checkGrid(img: Pixels): GridCheck {
  const cw = img.width / COLS;
  const ch = img.height / ROWS;
  let strongColumns = 0;
  let strongRows = 0;
  let colSum = 0;
  let rowSum = 0;
  for (let c = 1; c < COLS; c++) {
    let hits = 0;
    let sum = 0;
    for (let r = 0; r < ROWS; r++) {
      const v = verticalSeparator(img, c, r, cw, ch);
      sum += v;
      if (v >= 0.34) hits++;
    }
    colSum += sum / ROWS;
    if (hits >= 7 && sum / ROWS >= 0.3) strongColumns++;
  }
  for (let r = 1; r < ROWS; r++) {
    let hits = 0;
    let sum = 0;
    for (let c = 0; c < COLS; c++) {
      const v = horizontalSeparator(img, c, r, cw, ch);
      sum += v;
      if (v >= 0.34) hits++;
    }
    rowSum += sum / COLS;
    if (hits >= 10 && sum / COLS >= 0.3) strongRows++;
  }
  const columns = colSum / (COLS - 1);
  const rows = rowSum / (ROWS - 1);
  let leftEdge = 0;
  let rightEdge = 0;
  for (let r = 0; r < ROWS; r++) {
    leftEdge += verticalSeparator(img, 0, r, cw, ch);
    rightEdge += verticalSeparator(img, COLS, r, cw, ch);
  }
  leftEdge /= ROWS;
  rightEdge /= ROWS;
  const found =
    strongColumns >= 9 &&
    strongRows >= 7 &&
    columns >= 0.29 &&
    rows >= 0.29 &&
    leftEdge >= 0.22 &&
    rightEdge >= 0.22;
  return { found, columns, rows, strongColumns, strongRows };
}

/** Per-cell activity and art coverage, indexed row * COLS + col. */
export function measureGrid(img: Pixels): { activity: Float64Array; coverage: Float64Array } {
  const cw = img.width / COLS;
  const ch = img.height / ROWS;
  const activity = new Float64Array(COLS * ROWS);
  const coverage = new Float64Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      activity[r * COLS + c] = cellActivity(img, c, r, cw, ch);
      coverage[r * COLS + c] = artworkCoverage(img, c, r, cw, ch);
    }
  }
  return { activity, coverage };
}
