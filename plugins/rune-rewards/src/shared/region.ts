import type { Point, Rect } from '@divbelt/core';
import type { Layout, Size } from './types';

/** The reward panel as ratios of the game window height, for each game UI. */
export const RATIOS: Record<Layout, { x: number; y: number; width: number; height: number }> = {
  keyboard: { x: 0.23402777777777778, y: 0.1375, width: 13 / 48, height: 0.52 },
  controller: { x: 19 / 120, y: 23 / 96, width: 25 / 72, height: 0.52 },
};

/** Smallest region side, in game window units. */
export const MIN_REGION = 64;

export type Corner = 'tl' | 'tr' | 'bl' | 'br';

const round2 = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The key a fitted region is saved under, such as "1920x1080". */
export const sizeKey = (s: Size): string => `${Math.round(s.width)}x${Math.round(s.height)}`;

export function isRect(r: unknown): r is Rect {
  if (!r || typeof r !== 'object') return false;
  const o = r as Record<string, unknown>;
  return ['x', 'y', 'width', 'height'].every((k) => typeof o[k] === 'number' && Number.isFinite(o[k]));
}

/** Keeps the region at least MIN_REGION wide and tall and fully inside the window. */
export function clampRegion(r: Rect, s: Size): Rect {
  const width = round2(clamp(r.width, MIN_REGION, Math.max(MIN_REGION, s.width)));
  const height = round2(clamp(r.height, MIN_REGION, Math.max(MIN_REGION, s.height)));
  return {
    x: round2(clamp(r.x, 0, Math.max(0, s.width - width))),
    y: round2(clamp(r.y, 0, Math.max(0, s.height - height))),
    width,
    height,
  };
}

/** The reward panel region for a window, from the height ratios of a game UI. */
export function defaultRegion(s: Size, layout: Layout): Rect {
  const k = RATIOS[layout];
  const h = s.height;
  return clampRegion(
    {
      x: Math.round(h * k.x),
      y: Math.round(h * k.y),
      width: Math.max(MIN_REGION, Math.round(h * k.width)),
      height: Math.max(MIN_REGION, Math.round(h * k.height)),
    },
    s,
  );
}

/** Row heights in capture pixels for a game window of `gameHeight` pixels: a normal row and a taller high tier row. */
export function rowHeights(gameHeight: number): { normal: number; high: number } {
  const normal = Math.max(24, Math.round((gameHeight * 2) / 45));
  const high = Math.max(normal + 8, Math.round(gameHeight * 0.075));
  return { normal, high };
}

/** A region in game window units as whole capture pixels, clipped to the image. */
export function toPixels(r: Rect, scale: number, image: Size): Rect {
  const x0 = clamp(Math.round(r.x * scale), 0, image.width);
  const y0 = clamp(Math.round(r.y * scale), 0, image.height);
  const x1 = clamp(Math.round((r.x + r.width) * scale), 0, image.width);
  const y1 = clamp(Math.round((r.y + r.height) * scale), 0, image.height);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

export const moveRect = (r: Rect, dx: number, dy: number): Rect => ({ ...r, x: r.x + dx, y: r.y + dy });

/** Grows or shrinks from the top left corner, never below the minimum. */
export const resizeRect = (r: Rect, dw: number, dh: number): Rect => ({
  ...r,
  width: Math.max(MIN_REGION, r.width + dw),
  height: Math.max(MIN_REGION, r.height + dh),
});

/** Moves one corner while the opposite corner stays put. */
export function dragCorner(r: Rect, corner: Corner, dx: number, dy: number): Rect {
  let left = r.x;
  let top = r.y;
  let right = r.x + r.width;
  let bottom = r.y + r.height;
  if (corner === 'tl' || corner === 'bl') left = Math.min(left + dx, right - MIN_REGION);
  else right = Math.max(right + dx, left + MIN_REGION);
  if (corner === 'tl' || corner === 'tr') top = Math.min(top + dy, bottom - MIN_REGION);
  else bottom = Math.max(bottom + dy, top + MIN_REGION);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The corner within `grab` units of a point, or null. */
export function cornerAt(r: Rect, p: Point, grab: number): Corner | null {
  const near = (x: number, y: number) => Math.abs(p.x - x) <= grab && Math.abs(p.y - y) <= grab;
  if (near(r.x, r.y)) return 'tl';
  if (near(r.x + r.width, r.y)) return 'tr';
  if (near(r.x, r.y + r.height)) return 'bl';
  if (near(r.x + r.width, r.y + r.height)) return 'br';
  return null;
}

export const inside = (r: Rect, p: Point): boolean =>
  p.x >= r.x && p.y >= r.y && p.x <= r.x + r.width && p.y <= r.y + r.height;
