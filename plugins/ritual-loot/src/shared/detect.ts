import { bySize, type Candidate } from './candidates';
import { backgroundKind, cellInterior, measureCell, measureGrid, rewardBackground } from './cells';
import { COLS, ITEM_SIZES, ROWS, footprintBox } from './geometry';
import { crop, type Pixels } from './image';
import { isOmen, largeMatches, omenMatches, quickMatches, type Match } from './match';
import { noYield, type Yield } from './yield';
import { similarity } from './signature';
import { rectMask, type Hypothesis } from './hypothesis';
import {
  mergeAcrossMissingLines,
  recoverBrynhandsMark,
  splitFalseTwoByFourSideStacks,
  splitFalseTwoByFourStacks,
  splitFalseTwoByThreeBucklerStacks,
} from './refine';

export { rectMask, type Hypothesis } from './hypothesis';

const area = (h: Hypothesis) => h.w * h.h;
const OMEN_BONUS = 4;

const maskOf = (h: Hypothesis) => rectMask(h.col, h.row, h.w, h.h);

export function acceptanceThreshold(a: number): number {
  return a >= 6 ? 0.59 : a >= 3 ? 0.62 : a >= 2 ? 0.65 : 0.76;
}

export function requiredMargin(a: number): number {
  return a >= 8 ? 0.016 : a >= 6 ? 0.018 : a >= 4 ? 0.02 : a >= 2 ? 0.02 : 0.035;
}

/** Whether a hypothesis is good enough to take part in the layout. */
export function strongEnough(h: Hypothesis): boolean {
  const a = area(h);
  let threshold = acceptanceThreshold(a);
  let margin = requiredMargin(a);
  if (isOmen(h.candidate)) return h.similarity >= 0.545 && h.margin >= 0.0015 && h.activity >= 0.008;
  if (a === 1) return h.similarity >= 0.6 && h.margin >= 0.006;
  if (h.w === 2 && h.h === 4) return h.similarity >= 0.535 && h.margin >= 0.0035 && h.activity >= 0.012;
  if (a >= 6) {
    threshold -= 0.02;
    margin = Math.max(0.01, margin - 0.006);
  }
  return h.similarity >= threshold && h.margin >= margin;
}

/** What placing a hypothesis adds to a layout: how far it clears the bar, its lead and its size. */
export function layoutScore(h: Hypothesis): number {
  const a = area(h);
  const threshold = acceptanceThreshold(a) - (a >= 6 ? 0.02 : 0);
  let s = Math.max(0, h.similarity - threshold) * 145 + h.margin * 78 + a * 1.95 + h.activity * 3.5 - 3.1;
  if (isOmen(h.candidate)) s += OMEN_BONUS;
  if (a >= 6) s += 1.5;
  if (h.w === 2 && h.h === 4) s += 9;
  if (a === 1) s -= 2.25;
  return s;
}

function rectActivity(activity: Float64Array, col: number, row: number, w: number, h: number): number {
  const v: number[] = [];
  for (let r = row; r < row + h; r++) for (let c = col; c < col + w; c++) v.push(activity[r * COLS + c]!);
  const mean = v.reduce((s, x) => s + x, 0) / v.length;
  const top = [...v].sort((a, b) => b - a).slice(0, Math.max(1, Math.trunc(v.length / 2)));
  return mean * 0.45 + (top.reduce((s, x) => s + x, 0) / top.length) * 0.55;
}

/** Signatures this close belong to recolors of one picture, which only the detailed pass tells apart. */
const LOOKALIKE = 0.9;

/**
 * A match's lead over the best listed match that looks different, or over the weakest listed
 * match when all of them look alike.
 */
export function marginOf(matches: readonly Match[], m: Match): number {
  const rivals = matches.filter(
    (x) =>
      x.candidate.id !== m.candidate.id &&
      similarity(x.candidate.signature, m.candidate.signature) < LOOKALIKE,
  );
  const floor = matches.length > 1 ? matches[matches.length - 1]!.score : 0;
  const rival = rivals.length ? Math.max(...rivals.map((x) => x.score)) : floor;
  return Math.max(0, m.score - rival);
}

/** Hypotheses for the first `keep` matches of a longer list. */
const withMargins = (
  matches: Match[],
  keep: number,
  hyp: (m: Match, margin: number) => Hypothesis,
): Hypothesis[] => matches.slice(0, keep).map((m) => hyp(m, marginOf(matches, m)));

interface GridMeasures {
  activity: Float64Array;
  coverage: Float64Array;
  background: Float64Array;
}

function measure(img: Pixels): GridMeasures {
  const { activity, coverage } = measureGrid(img);
  const cw = img.width / COLS;
  const ch = img.height / ROWS;
  const background = new Float64Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) background[r * COLS + c] = rewardBackground(img, c, r, cw, ch);
  return { activity, coverage, background };
}

/** Tries every item size at every grid position that shows art in each of its cells, and ranks candidates there. */
export async function buildHypotheses(
  img: Pixels,
  sizes: Map<string, Candidate[]>,
  m: GridMeasures,
  tick: Yield,
): Promise<Hypothesis[]> {
  const out: Hypothesis[] = [];
  for (const [w, h] of ITEM_SIZES) {
    const list = sizes.get(`${w}x${h}`);
    if (!list?.length) continue;
    const a = w * h;
    const omens = a === 1 ? list.filter(isOmen) : [];
    const others = a === 1 ? list.filter((c) => !isOmen(c)) : list;
    const faint = a === 1 ? 0.00055 : 0.001;
    const empty = a === 1 ? 0.0002 : 0.00035;
    for (let row = 0; row <= ROWS - h; row++) {
      for (let col = 0; col <= COLS - w; col++) {
        await tick();
        const act = rectActivity(m.activity, col, row, w, h);
        let lo = Infinity;
        let hi = 0;
        let sum = 0;
        let faintCells = 0;
        let emptyCells = 0;
        let bgMin = Infinity;
        let bgSum = 0;
        for (let r = row; r < row + h; r++) {
          for (let c = col; c < col + w; c++) {
            const v = m.coverage[r * COLS + c]!;
            lo = Math.min(lo, v);
            hi = Math.max(hi, v);
            sum += v;
            if (v < faint) faintCells++;
            if (v < empty) emptyCells++;
            const bg = m.background[r * COLS + c]!;
            bgMin = Math.min(bgMin, bg);
            bgSum += bg;
          }
        }
        const mean = sum / a;
        if (w === 2 && h === 4) {
          const looksFilled = bgMin >= 0.12 && bgSum / a >= 0.22 && act >= 0.03 && hi >= 0.02;
          if (!looksFilled && (emptyCells > 2 || faintCells > 4)) continue;
        } else if (a >= 6) {
          if (emptyCells > 0 || faintCells > 1) continue;
        } else if (emptyCells > 0 || faintCells > 0) continue;
        const cover = mean * 0.55 + hi * 0.45;
        if (cover < 0.0009 && act < 0.015) continue;
        const box = footprintBox(img.width, img.height, col, row, w, h);
        if (!box) continue;
        const part = crop(img, box);
        const strength = Math.max(act, cover, mean, hi);
        const keep = w === 2 && h === 4 ? 8 : a === 1 ? 5 : 4;
        const ranked =
          w === 2 && h === 4 ? largeMatches(part, others, keep * 3) : quickMatches(part, others, keep * 3);
        out.push(
          ...withMargins(ranked, keep, (x, margin) => ({
            col,
            row,
            w,
            h,
            candidate: x.candidate,
            similarity: x.score,
            margin,
            activity: strength,
            selection: x.score * 100 + margin * 42 + Math.sqrt(a) * 2.8 + strength * 4,
          })),
        );
        if (omens.length) {
          out.push(
            ...withMargins(omenMatches(part, omens, 12), 4, (x, margin) => ({
              col,
              row,
              w,
              h,
              candidate: x.candidate,
              similarity: x.score,
              margin,
              activity: strength,
              selection: x.score * 100 + margin * 46 + strength * 4 + 6,
            })),
          );
        }
      }
    }
  }
  return out;
}

/** Whether a large hypothesis is clear enough to claim its cells before the layout search. */
export function isProtected(h: Hypothesis): boolean {
  const a = area(h);
  if (h.w === 2 && h.h === 4)
    return h.activity >= 0.04 && h.similarity >= 0.44 && (h.margin >= 0.014 || h.similarity >= 0.74);
  if (h.w === 2 && h.h === 2) return h.similarity >= 0.7 && (h.margin >= 0.015 || h.activity >= 0.85);
  if (h.w === 2 && h.h === 3) return h.activity >= 0.12 && h.similarity >= 0.66 && h.margin >= 0.01;
  if (h.w === 1 && h.h === 4) return h.activity >= 0.08 && h.similarity >= 0.7 && h.margin >= 0.04;
  if (a >= 2) return h.similarity >= 0.7 && h.margin >= 0.025;
  return false;
}

const protectedScore = (h: Hypothesis) =>
  h.similarity * 100 + h.margin * 120 + h.activity * 6 + area(h) * 2.6;
const readingOrder = (a: Hypothesis, b: Hypothesis) => a.col - b.col || a.row - b.row;

/** Most hypotheses one cell may carry into the layout search, which keeps the search small. */
const PER_CELL = 16;

/** The set of non-overlapping hypotheses with the highest total layout score. */
export function bestLayout(hypotheses: readonly Hypothesis[]): Hypothesis[] {
  const strong = hypotheses.filter(strongEnough).sort((a, b) => b.selection - a.selection);
  if (strong.length === 0) return [];
  const byCell = new Map<number, Hypothesis[]>();
  let occupied = 0n;
  for (const h of strong) {
    occupied |= maskOf(h);
    for (let r = h.row; r < h.row + h.h; r++)
      for (let c = h.col; c < h.col + h.w; c++) {
        const k = r * COLS + c;
        const list = byCell.get(k);
        if (!list) byCell.set(k, [h]);
        else if (list.length < PER_CELL) list.push(h);
      }
  }
  const masks = new Map<Hypothesis, bigint>(strong.map((h) => [h, maskOf(h)]));
  const memo = new Map<bigint, { score: number; items: Hypothesis[] }>();
  const solve = (resolved: bigint): { score: number; items: Hypothesis[] } => {
    const open = occupied & ~resolved;
    if (open === 0n) return { score: 0, items: [] };
    const hit = memo.get(resolved);
    if (hit) return hit;
    let cell = 0;
    while (!((open >> BigInt(cell)) & 1n)) cell++;
    const bit = 1n << BigInt(cell);
    let best = solve(resolved | bit);
    for (const h of byCell.get(cell) ?? []) {
      const mask = masks.get(h)!;
      if (mask & resolved) continue;
      const rest = solve(resolved | mask);
      const score = layoutScore(h) + rest.score;
      if (score > best.score) best = { score, items: [h, ...rest.items] };
    }
    memo.set(resolved, best);
    return best;
  };
  return solve(0n).items;
}

/** Claims clear large items first, then searches the best layout for the cells that remain. */
export function solveLayout(hypotheses: readonly Hypothesis[]): Hypothesis[] {
  const bestPerRect = new Map<string, Hypothesis>();
  for (const h of hypotheses) {
    if (area(h) <= 1) continue;
    const k = `${h.col},${h.row},${h.w},${h.h}`;
    const cur = bestPerRect.get(k);
    if (
      !cur ||
      protectedScore(h) > protectedScore(cur) ||
      (protectedScore(h) === protectedScore(cur) && h.similarity > cur.similarity)
    )
      bestPerRect.set(k, h);
  }
  const claims = [...bestPerRect.values()]
    .filter(isProtected)
    .sort((a, b) => protectedScore(b) - protectedScore(a) || area(b) - area(a) || readingOrder(a, b));
  const kept: Hypothesis[] = [];
  let claimed = 0n;
  for (const h of claims) {
    const m = maskOf(h);
    if (m & claimed) continue;
    // a large claim never swallows a clearly better item that lies wholly inside it
    const swallows = claims.some(
      (x) => area(x) < area(h) && (maskOf(x) & ~m) === 0n && x.similarity >= h.similarity + 0.15,
    );
    if (swallows) continue;
    // smaller items that fill the footprint and explain it better win, so the layout search decides
    const inner = bestLayout(hypotheses.filter((x) => area(x) < area(h) && (maskOf(x) & ~m) === 0n));
    const innerMask = inner.reduce((acc, x) => acc | maskOf(x), 0n);
    if (innerMask === m && inner.reduce((s, x) => s + layoutScore(x), 0) > layoutScore(h)) continue;
    kept.push(h);
    claimed |= m;
  }
  const rest = bestLayout(hypotheses.filter((h) => (maskOf(h) & claimed) === 0n));
  return [...kept, ...rest].sort(readingOrder);
}

/** Replaces small items inside a footprint with one strong tall item when it explains them better. */
export function preferTallItems(accepted: readonly Hypothesis[], all: readonly Hypothesis[]): Hypothesis[] {
  let list = [...accepted];
  const wide = all
    .filter((h) => h.w === 2 && h.h === 4 && !isOmen(h.candidate))
    .filter((h) => h.similarity >= 0.535 && h.margin >= 0.0035 && h.activity >= 0.012)
    .sort((a, b) => b.selection - a.selection || b.similarity - a.similarity);
  for (const big of wide) {
    const m = maskOf(big);
    const inside = list.filter((h) => maskOf(h) & m);
    if (inside.length === 0) {
      list.push(big);
      continue;
    }
    if (inside.some((h) => isOmen(h.candidate) || area(h) >= 6)) continue;
    if (!inside.every((h) => (maskOf(h) & ~m) === 0n)) continue;
    const theirs = inside.reduce((s, h) => s + layoutScore(h), 0);
    if (layoutScore(big) + 2.5 < theirs) continue;
    list = list.filter((h) => !inside.includes(h));
    list.push(big);
  }
  const tall = all
    .filter((h) => h.w === 1 && h.h === 4 && !isOmen(h.candidate))
    .filter((h) => h.similarity >= 0.68 && h.margin >= 0.018 && h.activity >= 0.075)
    .sort((a, b) => b.selection - a.selection || b.similarity - a.similarity);
  for (const big of tall) {
    const m = maskOf(big);
    const inside = list.filter((h) => maskOf(h) & m);
    if (inside.length === 0) {
      list.push(big);
      continue;
    }
    if (!inside.every((h) => (maskOf(h) & ~m) === 0n)) continue;
    if (inside.some((h) => h.w !== 1 || h.h !== 1)) continue;
    if (inside.reduce((acc, h) => acc | maskOf(h), 0n) !== m) continue;
    const clear = big.similarity >= 0.72 && big.margin >= 0.04 && big.activity >= 0.1;
    if (!clear && layoutScore(big) + 3 < inside.reduce((s, h) => s + layoutScore(h), 0)) continue;
    list = list.filter((h) => !inside.includes(h));
    list.push(big);
  }
  return list.sort(readingOrder);
}

/** Looks once more at each free cell that shows a reward tint or art, for omens the first pass missed. */
export async function omenPass(
  img: Pixels,
  accepted: readonly Hypothesis[],
  omens: readonly Candidate[],
  m: GridMeasures,
  tick: Yield,
): Promise<Hypothesis[]> {
  if (omens.length === 0) return [...accepted];
  const cw = img.width / COLS;
  const ch = img.height / ROWS;
  let taken = 0n;
  for (const h of accepted) taken |= maskOf(h);
  const out = [...accepted];
  for (let col = 0; col < COLS; col++) {
    for (let row = 0; row < ROWS; row++) {
      const i = row * COLS + col;
      if ((taken >> BigInt(i)) & 1n) continue;
      await tick();
      const inner = cellInterior(img, col, row, cw, ch);
      const metrics = measureCell(img, inner);
      const tinted = backgroundKind(img, inner, metrics) !== 'empty' && m.background[i]! >= 0.085;
      const busy =
        m.coverage[i]! >= 0.0045 ||
        m.activity[i]! >= 0.095 ||
        metrics.bright >= 0.065 ||
        metrics.color >= 0.075;
      if (!tinted && !busy) continue;
      const box = footprintBox(img.width, img.height, col, row, 1, 1);
      if (!box) continue;
      const ranked = omenMatches(crop(img, box), omens, 9);
      const best = ranked[0];
      if (!best) continue;
      const margin = marginOf(ranked, best);
      if (best.score < 0.505 || (margin < 0.0005 && best.score < 0.545)) continue;
      out.push({
        col,
        row,
        w: 1,
        h: 1,
        candidate: best.candidate,
        similarity: best.score,
        margin,
        activity: Math.max(m.activity[i]!, m.coverage[i]!),
        selection: best.score * 100 + margin * 50 + 6,
      });
      taken |= 1n << BigInt(i);
    }
  }
  return out.sort(readingOrder);
}

/** Finds the occupied item footprints of a grid image. */
export async function detectItems(
  img: Pixels,
  candidates: readonly Candidate[],
  tick: Yield = noYield,
): Promise<Hypothesis[]> {
  const sizes = bySize(candidates);
  const m = measure(img);
  await tick();
  const all = await buildHypotheses(img, sizes, m, tick);
  await tick();
  let layout = solveLayout(all);
  layout = splitFalseTwoByFourStacks(img, layout, all);
  layout = splitFalseTwoByFourSideStacks(layout, all);
  layout = splitFalseTwoByThreeBucklerStacks(layout, all);
  layout = preferTallItems(layout, all);
  layout = recoverBrynhandsMark(img, layout, candidates, 0.72, 2);
  await tick();
  layout = await omenPass(img, layout, (sizes.get('1x1') ?? []).filter(isOmen), m, tick);
  layout = mergeAcrossMissingLines(img, layout, all, strongEnough);
  return recoverBrynhandsMark(img, layout, candidates, 0.56, 3);
}
