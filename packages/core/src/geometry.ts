export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Clamps a rect so it stays fully inside the bounds when it fits, else pins it to the top left. */
export function clampRect(r: Rect, bounds: Rect): Rect {
  const width = Math.min(r.width, bounds.width);
  const height = Math.min(r.height, bounds.height);
  const x = Math.min(Math.max(r.x, bounds.x), bounds.x + bounds.width - width);
  const y = Math.min(Math.max(r.y, bounds.y), bounds.y + bounds.height - height);
  return { x, y, width, height };
}

/** Where a rect drawn at `scale` from its top-left corner lands on screen, kept inside the bounds. */
export function scaledRect(r: Rect, scale: number, bounds: Rect): Rect {
  return clampRect({ x: r.x, y: r.y, width: r.width * scale, height: r.height * scale }, bounds);
}

export function rectContains(r: Rect, p: Point): boolean {
  return p.x >= r.x && p.y >= r.y && p.x < r.x + r.width && p.y < r.y + r.height;
}

export function rectsEqual(a: Rect | null | undefined, b: Rect | null | undefined): boolean {
  if (!a || !b) return a === b;
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}
