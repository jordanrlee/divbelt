import type { Candidate } from './candidates';
import { horizontalSeparator, verticalSeparator } from './cells';
import { COLS, ROWS, footprintBox } from './geometry';
import { crop, type Pixels } from './image';
import { normalizedArtwork } from './precise';
import { compare, prepare } from './shape';
import { rectMask, type Hypothesis } from './hypothesis';

const maskOf = (h: Hypothesis) => rectMask(h.col, h.row, h.w, h.h);
const readingOrder = (a: Hypothesis, b: Hypothesis) => a.col - b.col || a.row - b.row;
const sumSelection = (list: readonly Hypothesis[]) => list.reduce((s, h) => s + h.selection, 0);

/** The hypothesis with the highest selection score for exactly this footprint, or null. */
export function bestAt(
  all: readonly Hypothesis[],
  col: number,
  row: number,
  w: number,
  h: number,
): Hypothesis | null {
  let best: Hypothesis | null = null;
  for (const x of all)
    if (x.col === col && x.row === row && x.w === w && x.h === h && (!best || x.selection > best.selection))
      best = x;
  return best;
}

/** Swaps one accepted item for the parts that explain it better, keeping parts already in the list once. */
function replace(list: Hypothesis[], whole: Hypothesis, parts: readonly Hypothesis[]): Hypothesis[] {
  const out = list.filter((h) => h !== whole);
  for (const p of parts)
    if (!out.some((h) => h.col === p.col && h.row === p.row && h.w === p.w && h.h === p.h)) out.push(p);
  return out;
}

/** The split with the higher total selection score, or null when neither exists. */
const better = (a: Hypothesis[] | null, b: Hypothesis[] | null): Hypothesis[] | null =>
  !a ? b : !b ? a : sumSelection(b) > sumSelection(a) ? b : a;

/**
 * Splits a 2x4 that is really two 1x1 items above or below a 2x3, where a cell line
 * runs between them.
 */
export function splitFalseTwoByFourStacks(
  img: Pixels,
  accepted: readonly Hypothesis[],
  all: readonly Hypothesis[],
): Hypothesis[] {
  const cw = img.width / COLS;
  const ch = img.height / ROWS;
  const tryStack = (src: Hypothesis, singlesRow: number, bodyRow: number, boundary: number) => {
    const a = bestAt(all, src.col, singlesRow, 1, 1);
    const b = bestAt(all, src.col + 1, singlesRow, 1, 1);
    const body = bestAt(all, src.col, bodyRow, 2, 3);
    if (!a || !b || !body) return null;
    if (a.similarity < 0.72 || b.similarity < 0.72 || body.similarity < 0.7) return null;
    if (a.activity < 0.2 || b.activity < 0.2 || body.activity < 0.2) return null;
    const line =
      (horizontalSeparator(img, src.col, boundary, cw, ch) +
        horizontalSeparator(img, src.col + 1, boundary, cw, ch)) /
      2;
    return line < 0.24 ? null : [a, b, body];
  };
  let list = [...accepted];
  for (const big of accepted.filter((h) => h.w === 2 && h.h === 4)) {
    const split = better(
      tryStack(big, big.row, big.row + 1, big.row + 1),
      tryStack(big, big.row + 3, big.row, big.row + 3),
    );
    if (split && sumSelection(split) >= big.selection + 105) list = replace(list, big, split);
  }
  return list.sort(readingOrder);
}

/** Splits a weak 2x4 that is really a 1x4 beside four 1x1 items. */
export function splitFalseTwoByFourSideStacks(
  accepted: readonly Hypothesis[],
  all: readonly Hypothesis[],
): Hypothesis[] {
  const trySide = (src: Hypothesis, tallCol: number, singlesCol: number) => {
    const tall = bestAt(all, tallCol, src.row, 1, 4);
    if (!tall) return null;
    const out = [tall];
    for (let i = 0; i < 4; i++) {
      const one = bestAt(all, singlesCol, src.row + i, 1, 1);
      if (!one) return null;
      out.push(one);
    }
    return out;
  };
  let list = [...accepted];
  for (const big of accepted.filter((h) => h.w === 2 && h.h === 4 && h.similarity < 0.68)) {
    const split = better(trySide(big, big.col, big.col + 1), trySide(big, big.col + 1, big.col));
    if (!split) continue;
    const tall = split.find((h) => h.w === 1 && h.h === 4)!;
    const singles = split.filter((h) => h.w === 1 && h.h === 1);
    if (tall.similarity < 0.64 || tall.margin < 0.025 || tall.activity < 0.12) continue;
    if (singles.length !== 4 || singles.some((h) => h.similarity < 0.74 || h.activity < 0.2)) continue;
    if (sumSelection(split) < big.selection + 250) continue;
    list = replace(list, big, split);
  }
  return list.sort(readingOrder);
}

/** Splits a weak 2x3 that is really a 2x2, such as a buckler, above or below two 1x1 items. */
export function splitFalseTwoByThreeBucklerStacks(
  accepted: readonly Hypothesis[],
  all: readonly Hypothesis[],
): Hypothesis[] {
  const tryBuckler = (src: Hypothesis, bucklerRow: number, singlesRow: number) => {
    const buckler = bestAt(all, src.col, bucklerRow, 2, 2);
    const a = bestAt(all, src.col, singlesRow, 1, 1);
    const b = bestAt(all, src.col + 1, singlesRow, 1, 1);
    return buckler && a && b ? [a, b, buckler] : null;
  };
  let list = [...accepted];
  for (const big of accepted.filter((h) => h.w === 2 && h.h === 3 && h.similarity < 0.71)) {
    const split = better(tryBuckler(big, big.row + 1, big.row), tryBuckler(big, big.row, big.row + 2));
    if (!split) continue;
    const buckler = split.find((h) => h.w === 2 && h.h === 2)!;
    const singles = split.filter((h) => h.w === 1 && h.h === 1);
    if (buckler.similarity < 0.69 || buckler.activity < 0.2) continue;
    if (singles.length !== 2 || singles.some((h) => h.similarity < 0.76 || h.activity < 0.2)) continue;
    if (sumSelection(split) < big.selection + 150) continue;
    list = replace(list, big, split);
  }
  return list.sort(readingOrder);
}

/** Below this a cell line is absent: the bar for a hard edge between two items. */
export const NO_LINE = 0.33;

/** True when no cell line runs inside the footprint, so its cells belong to one item. */
export function noInnerLines(img: Pixels, h: Hypothesis): boolean {
  const cw = img.width / COLS;
  const ch = img.height / ROWS;
  for (let c = h.col + 1; c < h.col + h.w; c++)
    for (let r = h.row; r < h.row + h.h; r++)
      if (verticalSeparator(img, c, r, cw, ch) >= NO_LINE) return false;
  for (let r = h.row + 1; r < h.row + h.h; r++)
    for (let c = h.col; c < h.col + h.w; c++)
      if (horizontalSeparator(img, c, r, cw, ch) >= NO_LINE) return false;
  return true;
}

/**
 * Joins small items that exactly fill the footprint of a strong larger item when no cell line
 * runs between them: the game draws one background across a multi-cell item.
 */
export function mergeAcrossMissingLines(
  img: Pixels,
  accepted: readonly Hypothesis[],
  all: readonly Hypothesis[],
  strong: (h: Hypothesis) => boolean,
): Hypothesis[] {
  let list = [...accepted];
  const wholes = all
    .filter((h) => h.w * h.h > 1 && h.candidate.category !== 'Omen' && strong(h))
    .sort((a, b) => b.selection - a.selection);
  for (const whole of wholes) {
    const target = maskOf(whole);
    const covered = list.filter((h) => maskOf(h) & target);
    if (covered.length < 2 || covered.some((h) => h.w * h.h >= whole.w * whole.h)) continue;
    if (!covered.every((h) => (maskOf(h) & ~target) === 0n)) continue;
    if (covered.reduce((m, h) => m | maskOf(h), 0n) !== target) continue;
    if (!noInnerLines(img, whole)) continue;
    list = [...list.filter((h) => !covered.includes(h)), whole];
  }
  return list.sort(readingOrder);
}

export const BRYNHAND = "Brynhand's Mark";

/** Joins at least `minItems` items that exactly fill a 2x3 area into Brynhand's Mark, whose sparse art reads as several items, when it matches the area by `minScore`. */
export function recoverBrynhandsMark(
  img: Pixels,
  accepted: readonly Hypothesis[],
  candidates: readonly Candidate[],
  minScore: number,
  minItems: number,
): Hypothesis[] {
  const mace = candidates.find((c) => c.name === BRYNHAND && c.width === 2 && c.height === 3);
  if (!mace) return [...accepted];
  let best: { score: number; area: Hypothesis; covered: Hypothesis[] } | null = null;
  for (let row = 0; row <= ROWS - 3; row++) {
    for (let col = 0; col <= COLS - 2; col++) {
      const target = rectMask(col, row, 2, 3);
      const covered = accepted.filter((h) => maskOf(h) & target);
      if (covered.length < minItems) continue;
      if (!covered.every((h) => (maskOf(h) & ~target) === 0n)) continue;
      if (covered.reduce((m, h) => m | maskOf(h), 0n) !== target) continue;
      if (covered.some((h) => h.w === 2 && h.h === 3)) continue;
      const box = footprintBox(img.width, img.height, col, row, 2, 3);
      if (!box) continue;
      const query = prepare(normalizedArtwork(crop(img, box), true, 2, 3));
      const score = compare(query, mace.prepared).score;
      if (score < minScore || (best && score <= best.score)) continue;
      best = {
        score,
        covered,
        area: {
          col,
          row,
          w: 2,
          h: 3,
          candidate: mace,
          similarity: score,
          margin: score,
          activity: 1,
          selection: score * 100 + 500,
        },
      };
    }
  }
  if (!best) return [...accepted];
  const { covered, area } = best;
  return [...accepted.filter((h) => !covered.includes(h)), area].sort(readingOrder);
}
