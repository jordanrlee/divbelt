import type { Point, Rect } from '@divbelt/core';
import type { FracRect, Size } from './types';

/** The tab area at a 1080 px tall 16:9 window and default UI scale, in px. */
const BASE = { height: 1080, left: 17, top: 161, side: 632 } as const;

/** Smallest tab area and slot the calibration allows, in px. */
export const MIN_AREA = 96;
export const MIN_SLOT = 8;

export type Corner = 'tl' | 'tr' | 'bl' | 'br';

const round2 = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The key a calibration is saved under, such as "1920x1080". */
export const sizeKey = (s: Size): string => `${Math.round(s.width)}x${Math.round(s.height)}`;

export function isRect(r: unknown): r is Rect {
  if (!r || typeof r !== 'object') return false;
  const o = r as Record<string, unknown>;
  return ['x', 'y', 'width', 'height'].every((k) => typeof o[k] === 'number' && Number.isFinite(o[k]));
}

/** Game UI scale: follows the height, and the width on windows narrower than 16:9. */
export const uiScale = (s: Size): number => Math.min(s.height, (s.width * 9) / 16) / BASE.height;

/** The tab area for a window at default UI scale. */
export function defaultArea(s: Size): Rect {
  const k = uiScale(s);
  return {
    x: round2(BASE.left * k),
    y: round2(BASE.top * k),
    width: round2(BASE.side * k),
    height: round2(BASE.side * k),
  };
}

/** Keeps the area at least MIN_AREA wide and tall and fully inside the window. */
export function clampArea(r: Rect, s: Size): Rect {
  const width = round2(clamp(r.width, MIN_AREA, Math.max(MIN_AREA, s.width)));
  const height = round2(clamp(r.height, MIN_AREA, Math.max(MIN_AREA, s.height)));
  return {
    x: round2(clamp(r.x, 0, Math.max(0, s.width - width))),
    y: round2(clamp(r.y, 0, Math.max(0, s.height - height))),
    width,
    height,
  };
}

export const moveRect = (r: Rect, dx: number, dy: number): Rect => ({ ...r, x: r.x + dx, y: r.y + dy });

/** Grows or shrinks from the top left corner, never below the minimum. */
export const resizeRect = (r: Rect, dw: number, dh: number, min = MIN_AREA): Rect => ({
  ...r,
  width: Math.max(min, r.width + dw),
  height: Math.max(min, r.height + dh),
});

/** Moves one corner while the opposite corner stays put. */
export function dragCorner(r: Rect, corner: Corner, dx: number, dy: number, min = MIN_AREA): Rect {
  let left = r.x;
  let top = r.y;
  let right = r.x + r.width;
  let bottom = r.y + r.height;
  if (corner === 'tl' || corner === 'bl') left = Math.min(left + dx, right - min);
  else right = Math.max(right + dx, left + min);
  if (corner === 'tl' || corner === 'tr') top = Math.min(top + dy, bottom - min);
  else bottom = Math.max(bottom + dy, top + min);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The rect two points span, as when dragging out a new slot. */
export const spanRect = (a: Point, b: Point): Rect => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  width: Math.abs(a.x - b.x),
  height: Math.abs(a.y - b.y),
});

/** Rounds to the nearest device pixel, so lines land on whole screen pixels. */
export const snap = (v: number, dpr: number): number => Math.round(v * dpr) / dpr;

/** Line thickness in px: one device pixel, or two on a 2x screen. */
export const hairline = (dpr: number): number => Math.max(1, Math.round(dpr)) / dpr;

/** Positions of the n + 1 lines on each axis, snapped to device pixels. */
export function gridLines(area: Rect, n: number, dpr: number): { xs: number[]; ys: number[] } {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= n; i++) {
    xs.push(snap(area.x + (i * area.width) / n, dpr));
    ys.push(snap(area.y + (i * area.height) / n, dpr));
  }
  return { xs, ys };
}

/** The px box of a cell span, edge to edge with the grid lines. */
export function cellBox(
  area: Rect,
  n: number,
  c: { x: number; y: number; w?: number; h?: number },
  dpr: number,
): Rect {
  const x0 = snap(area.x + (c.x * area.width) / n, dpr);
  const y0 = snap(area.y + (c.y * area.height) / n, dpr);
  const x1 = snap(area.x + ((c.x + (c.w ?? 1)) * area.width) / n, dpr);
  const y1 = snap(area.y + ((c.y + (c.h ?? 1)) * area.height) / n, dpr);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** The px box of a slot given in fractions of the area. */
export function slotBox(area: Rect, f: FracRect, dpr: number): Rect {
  const x0 = snap(area.x + f.x * area.width, dpr);
  const y0 = snap(area.y + f.y * area.height, dpr);
  const x1 = snap(area.x + (f.x + f.width) * area.width, dpr);
  const y1 = snap(area.y + (f.y + f.height) * area.height, dpr);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** A px rect as fractions of the area, kept inside it. */
export function toFrac(r: Rect, area: Rect): FracRect {
  const k = 1e5;
  const q = (v: number) => Math.round(v * k) / k;
  const width = clamp(r.width / area.width, 0, 1);
  const height = clamp(r.height / area.height, 0, 1);
  return {
    x: q(clamp((r.x - area.x) / area.width, 0, 1 - width)),
    y: q(clamp((r.y - area.y) / area.height, 0, 1 - height)),
    width: q(width),
    height: q(height),
  };
}

export const fromFrac = (f: FracRect, area: Rect): Rect => ({
  x: area.x + f.x * area.width,
  y: area.y + f.y * area.height,
  width: f.width * area.width,
  height: f.height * area.height,
});

/** Orders slots top to bottom, then left to right; slots whose centers sit within half a slot height share a row. */
export function sortSlots(slots: FracRect[]): FracRect[] {
  const byY = [...slots].sort((a, b) => a.y + a.height / 2 - (b.y + b.height / 2) || a.x - b.x);
  const rows: FracRect[][] = [];
  for (const s of byY) {
    const row = rows.at(-1);
    const head = row?.[0];
    const cy = s.y + s.height / 2;
    if (row && head && cy - (head.y + head.height / 2) < Math.min(head.height, s.height) / 2) row.push(s);
    else rows.push([s]);
  }
  return rows.flatMap((r) => r.sort((a, b) => a.x - b.x));
}

/** The index of the topmost slot under a point, or -1. */
export function slotAt(slots: FracRect[], area: Rect, p: Point): number {
  for (let i = slots.length - 1; i >= 0; i--) {
    const r = fromFrac(slots[i]!, area);
    if (p.x >= r.x && p.y >= r.y && p.x < r.x + r.width && p.y < r.y + r.height) return i;
  }
  return -1;
}
