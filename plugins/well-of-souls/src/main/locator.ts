import type { GameImage, OcrLine } from '@divbelt/plugin-api';
import { hasRevealedColour, type Box } from './image';

/** The overview read to find the panel fits in this size. */
export const OVERVIEW = { width: 1600, height: 1200 };

/** The box around every word of a line; null for a line without words. */
export function lineBox(line: OcrLine): Box | null {
  if (!line.words.length) return null;
  const x0 = Math.min(...line.words.map((w) => w.x));
  const y0 = Math.min(...line.words.map((w) => w.y));
  const x1 = Math.max(...line.words.map((w) => w.x + w.width));
  const y1 = Math.max(...line.words.map((w) => w.y + w.height));
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

const union = (a: Box, b: Box): Box => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
};

interface Line {
  line: OcrLine;
  box: Box;
}

interface Row {
  box: Box;
  text: string;
  lines: Line[];
}

const centerX = (b: Box) => b.x + b.width / 2;
const middle = (b: Box) => b.y + b.height / 2;
const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;

/** True when a line sits close enough above or below a row to be part of the same wrapped choice. */
const joins = (row: Box, b: Box, h: number): boolean => {
  const gap = b.y >= row.y ? b.y - (row.y + row.height) : row.y - (b.y + b.height);
  return gap < h * 0.018 && union(row, b).height < h * 0.075;
};

/** Lines sorted top to bottom, joined into rows where they sit close together. */
function joinRows(lines: Line[], h: number): Row[] {
  const rows: Row[] = [];
  for (const l of lines) {
    const last = rows[rows.length - 1];
    if (last && joins(last.box, l.box, h)) {
      last.box = union(last.box, l.box);
      last.text = `${last.text} ${l.line.text}`;
      last.lines.push(l);
    } else rows.push({ box: l.box, text: l.line.text, lines: [l] });
  }
  return rows;
}

/** The three evenly spaced, centred rows with a number nearest the panel's usual place, or null. */
function bestThree(
  rows: Row[],
  img: GameImage,
  accept: (three: Row[], step: number) => boolean = () => true,
): Row[] | null {
  const h = img.height;
  let best: Row[] | null = null;
  let bestCost = Number.POSITIVE_INFINITY;
  for (let i = 0; i + 2 < rows.length; i++) {
    const three = rows.slice(i, i + 3);
    if (three.some((r) => !/\d/.test(r.text) || r.text.length < 8)) continue;
    const mids = three.map((r) => middle(r.box));
    const step = (mids[2]! - mids[0]!) / 2;
    if (step < h * 0.05 || step > h * 0.16 || Math.abs(mids[1]! - mids[0]! - step) > step * 0.22) continue;
    const centers = three.map((r) => centerX(r.box));
    if (Math.max(...centers) - Math.min(...centers) > h * 0.08) continue;
    if (!accept(three, step)) continue;
    const cost =
      Math.abs(mids[1]! - h * 0.56) / h +
      Math.abs(mean(centers) - img.width / 2) / img.width +
      Math.abs(mids[1]! - mids[0]! - step) / step;
    if (cost >= bestCost) continue;
    bestCost = cost;
    best = three;
  }
  return best;
}

/** True when the panel's Confirm button sits just below the last row, centred under the rows. */
function confirmBelow(lines: Line[], three: Row[], step: number, h: number): boolean {
  const last = three[2]!.box;
  const center = mean(three.map((r) => centerX(r.box)));
  return lines.some(
    ({ line, box }) =>
      /^\s*c[o0]nf[il1|]rm\s*$/i.test(line.text) &&
      box.y >= last.y + last.height &&
      middle(box) - middle(last) < step * 1.5 &&
      Math.abs(centerX(box) - center) < h * 0.08,
  );
}

/** Adds the lines next to each row in the rows' column, so a wrapped choice keeps a line the colour check missed. */
function completeRows(three: Row[], lines: Line[], h: number): void {
  const taken = new Set(three.flatMap((r) => r.lines));
  const left = Math.min(...three.map((r) => r.box.x)) - h * 0.04;
  const right = Math.max(...three.map((r) => r.box.x + r.box.width)) + h * 0.04;
  let grew = true;
  while (grew) {
    grew = false;
    for (const l of lines) {
      if (taken.has(l) || centerX(l.box) < left || centerX(l.box) > right) continue;
      const row = three.find((r) => joins(r.box, l.box, h));
      if (!row) continue;
      const grown = union(row.box, l.box);
      if (
        three.some((r) => r !== row && r.box.y < grown.y + grown.height && grown.y < r.box.y + r.box.height)
      )
        continue;
      row.box = grown;
      row.lines.push(l);
      taken.add(l);
      grew = true;
    }
  }
}

/** The three revealed choice rows from whole-window OCR lines, picked by their colour or else by the Confirm button below them. */
export function locateRows(
  img: GameImage,
  lines: OcrLine[],
  isRevealed: (img: GameImage, b: Box) => boolean = hasRevealedColour,
): Box[] {
  const h = img.height;
  const all = lines
    .map((l) => ({ line: l, box: lineBox(l) }))
    .filter((x): x is Line => x.box !== null)
    .filter(({ box }) => box.y > h * 0.18 && box.y + box.height < h * 0.85 && box.width < h * 0.85)
    .sort((a, b) => a.box.y - b.box.y);
  const coloured = all.filter((l) => isRevealed(img, l.box));
  const three =
    bestThree(joinRows(coloured, h), img) ??
    bestThree(joinRows(all, h), img, (t, step) => confirmBelow(all, t, step, h));
  if (!three) return [];
  completeRows(three, all, h);

  const pad = Math.max(4, h * 0.008);
  const left = Math.max(0, Math.floor(Math.min(...three.map((r) => r.box.x)) - pad));
  const right = Math.min(img.width, Math.ceil(Math.max(...three.map((r) => r.box.x + r.box.width)) + pad));
  return three.map((r) => {
    const top = Math.max(0, Math.floor(r.box.y - pad));
    const bottom = Math.min(h, Math.ceil(r.box.y + r.box.height + pad));
    return { x: left, y: top, width: right - left, height: bottom - top };
  });
}

/** Row boxes found on a shrunk overview, mapped back to the pixels of the full capture. */
export function scaleRows(rows: Box[], factor: number, full: { width: number; height: number }): Box[] {
  return rows.map((r) => {
    const x = Math.max(0, Math.floor(r.x / factor));
    const y = Math.max(0, Math.floor(r.y / factor));
    const right = Math.min(full.width, Math.ceil((r.x + r.width) / factor));
    const bottom = Math.min(full.height, Math.ceil((r.y + r.height) / factor));
    return { x, y, width: right - x, height: bottom - y };
  });
}

/** The shrink factor that fits the capture in the overview size; never above 1. */
export const overviewFactor = (w: number, h: number): number =>
  Math.min(1, OVERVIEW.width / w, OVERVIEW.height / h);
