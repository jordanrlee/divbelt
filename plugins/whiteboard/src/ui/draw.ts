import { smoothPath, strokeBounds, type Stroke } from '../shared/model';
import { penColor, themeColor } from './palette';

/** Strokes one line on a 2D context with round caps and joins. */
export function drawStroke(g: CanvasRenderingContext2D, s: Stroke): void {
  g.beginPath();
  for (const c of smoothPath(s.points)) {
    if (c.op === 'move') g.moveTo(c.x, c.y);
    else if (c.op === 'line') g.lineTo(c.x, c.y);
    else g.quadraticCurveTo(c.cx, c.cy, c.x, c.y);
  }
  g.strokeStyle = penColor(s.color);
  g.lineWidth = s.width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.stroke();
}

/** Sizes a canvas to its box at device resolution and returns a context in CSS pixels. */
export function fitCanvas(
  c: HTMLCanvasElement,
  width: number,
  height: number,
): CanvasRenderingContext2D | null {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.round(width * dpr));
  const h = Math.max(1, Math.round(height * dpr));
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  const g = c.getContext('2d');
  if (!g) return null;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, width, height);
  return g;
}

const MARGIN = 24;

/** Draws a board onto an offscreen canvas and returns it as a PNG data URL; null for an empty board. */
export function boardPng(strokes: readonly Stroke[]): string | null {
  const b = strokeBounds(strokes);
  if (!b) return null;
  const c = document.createElement('canvas');
  c.width = Math.ceil(b.width + MARGIN * 2);
  c.height = Math.ceil(b.height + MARGIN * 2);
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = themeColor('--ek-panel');
  g.fillRect(0, 0, c.width, c.height);
  g.translate(MARGIN - b.x, MARGIN - b.y);
  for (const s of strokes) drawStroke(g, s);
  return c.toDataURL('image/png');
}

/** Starts a browser download of a data URL. */
export function downloadDataUrl(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** A file name from a board name: letters, digits, spaces and dashes only. */
export const pngName = (name: string): string =>
  `${name.replace(/[^\p{L}\p{N} -]+/gu, '').trim() || 'whiteboard'}.png`;
