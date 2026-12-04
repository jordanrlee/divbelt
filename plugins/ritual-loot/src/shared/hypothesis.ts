import type { Candidate } from './candidates';
import { COLS } from './geometry';

/** One possible item: a footprint in the grid and the candidate that fits it best there. */
export interface Hypothesis {
  col: number;
  row: number;
  w: number;
  h: number;
  candidate: Candidate;
  similarity: number;
  margin: number;
  activity: number;
  selection: number;
}

/** The bit mask of a footprint's cells, indexed row * COLS + col. */
export function rectMask(col: number, row: number, w: number, h: number): bigint {
  let m = 0n;
  for (let r = row; r < row + h; r++) for (let c = col; c < col + w; c++) m |= 1n << BigInt(r * COLS + c);
  return m;
}
