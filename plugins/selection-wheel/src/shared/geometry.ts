/** The wheel's circles in SVG user units. */
export interface WheelGeometry {
  cx: number;
  cy: number;
  outer: number;
  inner: number;
  /** Space between neighbour slices, the same width at every radius. */
  gap: number;
}

export interface Point {
  x: number;
  y: number;
}

export const WHEEL_SIZE = 320;
export const WHEEL: WheelGeometry = { cx: 160, cy: 160, outer: 158, inner: 62, gap: 4 };

const round = (v: number): number => Math.round(v * 100) / 100;
const rad = (deg: number): number => (deg * Math.PI) / 180;

const check = (index: number, count: number) => {
  if (!Number.isInteger(count) || count < 2) throw new RangeError(`slice count ${count} is below 2`);
  if (!Number.isInteger(index) || index < 0 || index >= count)
    throw new RangeError(`slice ${index} is outside 0 to ${count - 1}`);
};

/** A point at a radius and an angle in degrees, measured clockwise from straight up. */
export function polar(cx: number, cy: number, r: number, deg: number): Point {
  return { x: cx + r * Math.sin(rad(deg)), y: cy - r * Math.cos(rad(deg)) };
}

/** Start, middle and end angle of a slice; slice 0 is centered at the top and the rest go clockwise. */
export function sliceAngles(index: number, count: number): { start: number; mid: number; end: number } {
  check(index, count);
  const span = 360 / count;
  return { start: (index - 0.5) * span, mid: index * span, end: (index + 0.5) * span };
}

/** The angle that half the gap takes up at a radius. */
const halfGap = (gap: number, r: number): number => (Math.asin(Math.min(1, gap / 2 / r)) * 180) / Math.PI;

/** The SVG path of one ring slice, with straight sides that keep the gap even. */
export function slicePath(index: number, count: number, g: WheelGeometry = WHEEL): string {
  const { start, end } = sliceAngles(index, count);
  const ao = halfGap(g.gap, g.outer);
  const ai = halfGap(g.gap, g.inner);
  const o1 = polar(g.cx, g.cy, g.outer, start + ao);
  const o2 = polar(g.cx, g.cy, g.outer, end - ao);
  const i2 = polar(g.cx, g.cy, g.inner, end - ai);
  const i1 = polar(g.cx, g.cy, g.inner, start + ai);
  const large = (a: number) => (end - start - 2 * a > 180 ? 1 : 0);
  const p = (pt: Point) => `${round(pt.x)} ${round(pt.y)}`;
  return [
    `M ${p(o1)}`,
    `A ${g.outer} ${g.outer} 0 ${large(ao)} 1 ${p(o2)}`,
    `L ${p(i2)}`,
    `A ${g.inner} ${g.inner} 0 ${large(ai)} 0 ${p(i1)}`,
    'Z',
  ].join(' ');
}

/** The middle of a slice, halfway between the two circles, where its icon and label go. */
export function sliceCenter(index: number, count: number, g: WheelGeometry = WHEEL): Point {
  const p = polar(g.cx, g.cy, (g.outer + g.inner) / 2, sliceAngles(index, count).mid);
  return { x: round(p.x), y: round(p.y) };
}

/** How wide a slice label can be: most of the chord at the middle radius, within fixed bounds. */
export function labelWidth(count: number, g: WheelGeometry = WHEEL): number {
  check(0, count);
  const chord = 2 * ((g.outer + g.inner) / 2) * Math.sin(Math.PI / count);
  return Math.round(Math.min(108, Math.max(56, chord * 0.8)));
}
