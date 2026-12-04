import type { NodeKind } from '@divbelt/tree';
import type { CompactNode } from '../shared/types';

/** The camera: the world point at the centre of the view and pixels per world unit. */
export interface Camera {
  x: number;
  y: number;
  scale: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Node radius in world units by kind. */
export const NODE_RADIUS: Record<NodeKind, number> = {
  normal: 26,
  attribute: 22,
  notable: 40,
  keystone: 58,
  jewel: 38,
  mastery: 34,
  classStart: 90,
  ascendancyStart: 34,
};

/** The most a user can zoom in, in pixels per world unit. */
export const MAX_SCALE = 0.8;
export const ZOOM_STEP = 1.25;

export const toScreen = (c: Camera, s: Size, x: number, y: number) => ({
  x: (x - c.x) * c.scale + s.width / 2,
  y: (y - c.y) * c.scale + s.height / 2,
});

export const toWorld = (c: Camera, s: Size, sx: number, sy: number) => ({
  x: (sx - s.width / 2) / c.scale + c.x,
  y: (sy - s.height / 2) / c.scale + c.y,
});

/** The camera that shows all of `b` with a small margin. */
export function fitCamera(b: Bounds, s: Size): Camera {
  const w = Math.max(1, b.maxX - b.minX);
  const h = Math.max(1, b.maxY - b.minY);
  const scale = Math.min(s.width / w, s.height / h) * 0.94;
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, scale: Math.max(1e-4, scale) };
}

/** The least zoom: a little less than the fitted view. */
export const minScale = (b: Bounds, s: Size) => fitCamera(b, s).scale * 0.6;

/** Zooms by `factor` keeping the world point under (sx, sy) in place. */
export function zoomAt(c: Camera, s: Size, b: Bounds, factor: number, sx: number, sy: number): Camera {
  const scale = Math.min(MAX_SCALE, Math.max(minScale(b, s), c.scale * factor));
  const before = toWorld(c, s, sx, sy);
  const next = { ...c, scale };
  const after = toWorld(next, s, sx, sy);
  return { x: c.x + before.x - after.x, y: c.y + before.y - after.y, scale };
}

/** Moves the view by a screen distance. */
export const panBy = (c: Camera, dx: number, dy: number): Camera => ({
  ...c,
  x: c.x - dx / c.scale,
  y: c.y - dy / c.scale,
});

/** A camera centred on a point, zoomed in to at least `scale`. */
export const centreOn = (c: Camera, x: number, y: number, scale = 0.35): Camera => ({
  x,
  y,
  scale: Math.max(c.scale, Math.min(MAX_SCALE, scale)),
});

/** A grid of nodes by world cell, for fast lookups under the cursor. */
export class NodeGrid {
  private readonly cells = new Map<string, CompactNode[]>();

  constructor(
    nodes: readonly CompactNode[],
    private readonly cell = 400,
  ) {
    for (const n of nodes) {
      const k = this.key(Math.floor(n.x / cell), Math.floor(n.y / cell));
      const list = this.cells.get(k);
      if (list) list.push(n);
      else this.cells.set(k, [n]);
    }
  }

  private key = (cx: number, cy: number) => `${cx},${cy}`;

  /** The node whose circle holds the world point, with a minimum hit radius in world units. */
  hit(x: number, y: number, minRadius: number): CompactNode | null {
    const cx = Math.floor(x / this.cell);
    const cy = Math.floor(y / this.cell);
    let best: CompactNode | null = null;
    let bestD = Infinity;
    for (let i = cx - 1; i <= cx + 1; i++)
      for (let j = cy - 1; j <= cy + 1; j++)
        for (const n of this.cells.get(this.key(i, j)) ?? []) {
          const d = Math.hypot(n.x - x, n.y - y);
          if (d <= Math.max(NODE_RADIUS[n.kind], minRadius) && d < bestD) {
            best = n;
            bestD = d;
          }
        }
    return best;
  }
}

/** Where the hover card goes: beside the cursor, flipped so it stays inside the view and off the cursor. */
export function cardPosition(
  cursor: { x: number; y: number },
  card: Size,
  view: Size,
  gap = 16,
): { left: number; top: number } {
  let left = cursor.x + gap;
  if (left + card.width > view.width) left = cursor.x - gap - card.width;
  let top = cursor.y + gap;
  if (top + card.height > view.height) top = cursor.y - gap - card.height;
  return { left: Math.max(0, left), top: Math.max(0, top) };
}
