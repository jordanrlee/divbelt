/** Pen colors by palette id; the UI maps each id to a theme color. */
export const PEN_COLORS = ['bone', 'crimson', 'warn', 'good', 'magic'] as const;
export type PenColor = (typeof PEN_COLORS)[number];

/** Pen widths in board pixels. */
export const PEN_WIDTHS = [3, 6, 12] as const;

/** One freehand line: points are flat pairs [x0, y0, x1, y1, ...] in board pixels. */
export interface Stroke {
  id: string;
  color: PenColor;
  width: number;
  points: number[];
}

/** The strokes on a board with their undo and redo stacks. */
export interface History {
  strokes: readonly Stroke[];
  past: ReadonlyArray<readonly Stroke[]>;
  future: ReadonlyArray<readonly Stroke[]>;
}

/** Undo steps kept per board session. */
export const HISTORY_LIMIT = 200;

export const createHistory = (strokes: readonly Stroke[] = []): History => ({
  strokes,
  past: [],
  future: [],
});

const commit = (h: History, next: readonly Stroke[]): History => ({
  strokes: next,
  past: [...h.past, h.strokes].slice(-HISTORY_LIMIT),
  future: [],
});

/** Adds a finished stroke; strokes without points are ignored. */
export function addStroke(h: History, stroke: Stroke): History {
  if (stroke.points.length < 2) return h;
  return commit(h, [...h.strokes, stroke]);
}

/** Removes the strokes with these ids as one undo step. */
export function eraseStrokes(h: History, ids: Iterable<string>): History {
  const gone = new Set(ids);
  const next = h.strokes.filter((s) => !gone.has(s.id));
  return next.length === h.strokes.length ? h : commit(h, next);
}

/** Removes every stroke as one undo step. */
export const clearStrokes = (h: History): History => (h.strokes.length ? commit(h, []) : h);

export const canUndo = (h: History): boolean => h.past.length > 0;
export const canRedo = (h: History): boolean => h.future.length > 0;

export function undo(h: History): History {
  const prev = h.past[h.past.length - 1];
  if (!prev) return h;
  return { strokes: prev, past: h.past.slice(0, -1), future: [h.strokes, ...h.future] };
}

export function redo(h: History): History {
  const next = h.future[0];
  if (!next) return h;
  return { strokes: next, past: [...h.past, h.strokes], future: h.future.slice(1) };
}

/** Appends a point unless it is closer than `minGap` to the last one; returns true when added. */
export function appendPoint(points: number[], x: number, y: number, minGap = 1.5): boolean {
  const n = points.length;
  if (n >= 2) {
    const dx = x - points[n - 2]!;
    const dy = y - points[n - 1]!;
    if (dx * dx + dy * dy < minGap * minGap) return false;
  }
  points.push(round(x), round(y));
  return true;
}

const round = (v: number) => Math.round(v * 2) / 2;

const segmentDistance = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

/** Returns true when a circle at (x, y) with this radius touches the stroke's line. */
export function strokeHit(s: Stroke, x: number, y: number, radius: number): boolean {
  const reach = radius + s.width / 2;
  const p = s.points;
  if (p.length === 2) return Math.hypot(x - p[0]!, y - p[1]!) <= reach;
  for (let i = 0; i + 3 < p.length; i += 2) {
    if (segmentDistance(x, y, p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!) <= reach) return true;
  }
  return false;
}

/** Ids of the strokes an eraser circle at (x, y) touches. */
export const hitStrokes = (strokes: readonly Stroke[], x: number, y: number, radius: number): string[] =>
  strokes.filter((s) => strokeHit(s, x, y, radius)).map((s) => s.id);

export type PathCommand =
  | { op: 'move'; x: number; y: number }
  | { op: 'line'; x: number; y: number }
  | { op: 'quad'; cx: number; cy: number; x: number; y: number };

/** A smooth path through the points: quadratic curves between segment midpoints. */
export function smoothPath(points: readonly number[]): PathCommand[] {
  const n = points.length / 2;
  if (n < 1) return [];
  const x = (i: number) => points[i * 2]!;
  const y = (i: number) => points[i * 2 + 1]!;
  const out: PathCommand[] = [{ op: 'move', x: x(0), y: y(0) }];
  if (n === 1) return [...out, { op: 'line', x: x(0), y: y(0) }];
  if (n === 2) return [...out, { op: 'line', x: x(1), y: y(1) }];
  for (let i = 1; i < n - 1; i++) {
    out.push({ op: 'quad', cx: x(i), cy: y(i), x: (x(i) + x(i + 1)) / 2, y: (y(i) + y(i + 1)) / 2 });
  }
  out.push({ op: 'line', x: x(n - 1), y: y(n - 1) });
  return out;
}

/** The box that holds every stroke including its width, or null for an empty board. */
export function strokeBounds(
  strokes: readonly Stroke[],
): { x: number; y: number; width: number; height: number } | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of strokes) {
    const r = s.width / 2;
    for (let i = 0; i + 1 < s.points.length; i += 2) {
      minX = Math.min(minX, s.points[i]! - r);
      maxX = Math.max(maxX, s.points[i]! + r);
      minY = Math.min(minY, s.points[i + 1]! - r);
      maxY = Math.max(maxY, s.points[i + 1]! + r);
    }
  }
  if (minX === Infinity) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

let idCounter = 0;

/** A stroke id that is unique within a board. */
export const newStrokeId = (now: number = Date.now()): string =>
  `${now.toString(36)}-${(idCounter++).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export const serializeStrokes = (strokes: readonly Stroke[]): string => JSON.stringify(strokes);

const isStroke = (v: unknown): v is Stroke => {
  if (!v || typeof v !== 'object') return false;
  const s = v as Record<string, unknown>;
  return (
    typeof s.id === 'string' &&
    typeof s.color === 'string' &&
    (PEN_COLORS as readonly string[]).includes(s.color) &&
    typeof s.width === 'number' &&
    Number.isFinite(s.width) &&
    s.width > 0 &&
    Array.isArray(s.points) &&
    s.points.length >= 2 &&
    s.points.length % 2 === 0 &&
    s.points.every((p) => typeof p === 'number' && Number.isFinite(p))
  );
};

/** Reads strokes from JSON text or a parsed value; drops anything malformed. */
export function parseStrokes(input: unknown): Stroke[] {
  let value = input;
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  return value
    .filter(isStroke)
    .map((s) => ({ id: s.id, color: s.color, width: s.width, points: [...s.points] }));
}
