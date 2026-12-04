import { ART_H, ART_W, rgbToHsv, type Artwork } from './precise';
import { clamp } from './image';

const N = ART_W * ART_H;

/** An artwork prepared for template matching: blurred color, chroma, mask, edges, shape moments and a histogram. */
export interface Prepared {
  color: Uint8Array;
  chroma: Uint8Array;
  mask: Uint8Array;
  edges: Uint8Array;
  maskCount: number;
  hu: Float64Array | null;
  histogram: Float64Array;
}

export interface Breakdown {
  score: number;
  color: number;
  mask: number;
  edges: number;
  shape: number;
  histogram: number;
}

const K = (() => {
  const e = Math.exp(-1 / (2 * 0.8 * 0.8));
  return [e / (1 + 2 * e), 1 / (1 + 2 * e), e / (1 + 2 * e)] as const;
})();

const reflect = (i: number, n: number) => (i < 0 ? -i : i >= n ? 2 * n - 2 - i : i);

/** A 3 by 3 Gaussian blur with sigma 0.8 over a three-channel byte image. */
function blur3(src: Uint8Array): Uint8Array {
  const tmp = new Float64Array(N * 3);
  const out = new Uint8Array(N * 3);
  for (let y = 0; y < ART_H; y++)
    for (let x = 0; x < ART_W; x++)
      for (let c = 0; c < 3; c++) {
        let s = 0;
        for (let k = -1; k <= 1; k++) s += src[(y * ART_W + reflect(x + k, ART_W)) * 3 + c]! * K[k + 1]!;
        tmp[(y * ART_W + x) * 3 + c] = s;
      }
  for (let y = 0; y < ART_H; y++)
    for (let x = 0; x < ART_W; x++)
      for (let c = 0; c < 3; c++) {
        let s = 0;
        for (let k = -1; k <= 1; k++) s += tmp[(reflect(y + k, ART_H) * ART_W + x) * 3 + c]! * K[k + 1]!;
        out[(y * ART_W + x) * 3 + c] = clamp(Math.round(s), 0, 255);
      }
  return out;
}

/** Edge pixels by the Canny method: Sobel gradient, thin to ridges, then keep weak edges linked to strong ones. */
export function canny(gray: Uint8Array, low: number, high: number): Uint8Array {
  const px = (x: number, y: number) => gray[clamp(y, 0, ART_H - 1) * ART_W + clamp(x, 0, ART_W - 1)]!;
  const mag = new Float64Array(N);
  const dir = new Uint8Array(N);
  for (let y = 0; y < ART_H; y++) {
    for (let x = 0; x < ART_W; x++) {
      const gx =
        px(x + 1, y - 1) +
        2 * px(x + 1, y) +
        px(x + 1, y + 1) -
        px(x - 1, y - 1) -
        2 * px(x - 1, y) -
        px(x - 1, y + 1);
      const gy =
        px(x - 1, y + 1) +
        2 * px(x, y + 1) +
        px(x + 1, y + 1) -
        px(x - 1, y - 1) -
        2 * px(x, y - 1) -
        px(x + 1, y - 1);
      const i = y * ART_W + x;
      mag[i] = Math.hypot(gx, gy);
      const a = ((Math.atan2(gy, gx) * 180) / Math.PI + 180) % 180;
      dir[i] = a < 22.5 || a >= 157.5 ? 0 : a < 67.5 ? 1 : a < 112.5 ? 2 : 3;
    }
  }
  const m = (x: number, y: number) => (x < 0 || y < 0 || x >= ART_W || y >= ART_H ? 0 : mag[y * ART_W + x]!);
  const state = new Uint8Array(N);
  const stack: number[] = [];
  for (let y = 0; y < ART_H; y++) {
    for (let x = 0; x < ART_W; x++) {
      const i = y * ART_W + x;
      const v = mag[i]!;
      if (v <= low) continue;
      const d = dir[i]!;
      const [a, b] =
        d === 0
          ? [m(x - 1, y), m(x + 1, y)]
          : d === 1
            ? [m(x - 1, y - 1), m(x + 1, y + 1)]
            : d === 2
              ? [m(x, y - 1), m(x, y + 1)]
              : [m(x + 1, y - 1), m(x - 1, y + 1)];
      if (!(v > a && v >= b)) continue;
      state[i] = 1;
      if (v > high) {
        state[i] = 2;
        stack.push(i);
      }
    }
  }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % ART_W;
    const y = (i - x) / ART_W;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= ART_W || ny >= ART_H) continue;
        const j = ny * ART_W + nx;
        if (state[j] === 1) {
          state[j] = 2;
          stack.push(j);
        }
      }
  }
  const out = new Uint8Array(N);
  for (let i = 0; i < N; i++) out[i] = state[i] === 2 ? 1 : 0;
  return out;
}

/** The largest 8-connected part of a mask with its holes filled, as the outer contour encloses it. */
function largestFilled(mask: Uint8Array): Uint8Array | null {
  const label = new Int32Array(N).fill(-1);
  let best = -1;
  let bestSize = 0;
  let next = 0;
  for (let s = 0; s < N; s++) {
    if (!mask[s] || label[s] !== -1) continue;
    const id = next++;
    let size = 0;
    const stack = [s];
    label[s] = id;
    while (stack.length) {
      const i = stack.pop()!;
      size++;
      const x = i % ART_W;
      const y = (i - x) / ART_W;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= ART_W || ny >= ART_H) continue;
          const j = ny * ART_W + nx;
          if (mask[j] && label[j] === -1) {
            label[j] = id;
            stack.push(j);
          }
        }
    }
    if (size > bestSize) {
      bestSize = size;
      best = id;
    }
  }
  if (best < 0 || bestSize < 3) return null;
  // fill holes: everything not reachable from the border through other pixels belongs to the shape
  const outside = new Uint8Array(N);
  const stack: number[] = [];
  const seed = (i: number) => {
    if (label[i] !== best && !outside[i]) {
      outside[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < ART_W; x++) {
    seed(x);
    seed((ART_H - 1) * ART_W + x);
  }
  for (let y = 0; y < ART_H; y++) {
    seed(y * ART_W);
    seed(y * ART_W + ART_W - 1);
  }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % ART_W;
    const y = (i - x) / ART_W;
    if (x > 0) seed(i - 1);
    if (x < ART_W - 1) seed(i + 1);
    if (y > 0) seed(i - ART_W);
    if (y < ART_H - 1) seed(i + ART_W);
  }
  const out = new Uint8Array(N);
  for (let i = 0; i < N; i++) out[i] = outside[i] ? 0 : 1;
  return out;
}

/** The seven Hu moment invariants of a filled region. */
export function huMoments(region: Uint8Array): Float64Array {
  let m00 = 0;
  let m10 = 0;
  let m01 = 0;
  for (let i = 0; i < N; i++) {
    if (!region[i]) continue;
    const x = i % ART_W;
    const y = (i - x) / ART_W;
    m00++;
    m10 += x;
    m01 += y;
  }
  const cx = m10 / m00;
  const cy = m01 / m00;
  let mu20 = 0;
  let mu11 = 0;
  let mu02 = 0;
  let mu30 = 0;
  let mu21 = 0;
  let mu12 = 0;
  let mu03 = 0;
  for (let i = 0; i < N; i++) {
    if (!region[i]) continue;
    const x = (i % ART_W) - cx;
    const y = Math.trunc(i / ART_W) - cy;
    mu20 += x * x;
    mu11 += x * y;
    mu02 += y * y;
    mu30 += x * x * x;
    mu21 += x * x * y;
    mu12 += x * y * y;
    mu03 += y * y * y;
  }
  const n2 = m00 ** 2;
  const n3 = m00 ** 2.5;
  const [n20, n11, n02] = [mu20 / n2, mu11 / n2, mu02 / n2];
  const [n30, n21, n12, n03] = [mu30 / n3, mu21 / n3, mu12 / n3, mu03 / n3];
  const t0 = n30 + n12;
  const t1 = n21 + n03;
  const q0 = n30 - 3 * n12;
  const q1 = 3 * n21 - n03;
  return Float64Array.from([
    n20 + n02,
    (n20 - n02) ** 2 + 4 * n11 ** 2,
    q0 ** 2 + q1 ** 2,
    t0 ** 2 + t1 ** 2,
    q0 * t0 * (t0 ** 2 - 3 * t1 ** 2) + q1 * t1 * (3 * t0 ** 2 - t1 ** 2),
    (n20 - n02) * (t0 ** 2 - t1 ** 2) + 4 * n11 * t0 * t1,
    q1 * t0 * (t0 ** 2 - 3 * t1 ** 2) - q0 * t1 * (3 * t0 ** 2 - t1 ** 2),
  ]);
}

/** Shape agreement from Hu moments (the I1 distance), mapped to 0..1. */
export function shapeSimilarity(a: Prepared, b: Prepared): number {
  if (!a.hu || !b.hu) return 0;
  let d = 0;
  for (let i = 0; i < 7; i++) {
    const p = a.hu[i]!;
    const q = b.hu[i]!;
    if (Math.abs(p) <= 1e-5 || Math.abs(q) <= 1e-5) continue;
    const mp = Math.sign(p) * Math.log10(Math.abs(p));
    const mq = Math.sign(q) * Math.log10(Math.abs(q));
    d += Math.abs(1 / mp - 1 / mq);
  }
  if (!Number.isFinite(d)) return 0;
  return clamp(Math.exp(-2.2 * d), 0, 1);
}

const toByte = (v: number) => clamp(Math.round(v * 255), 0, 255);

export function prepare(art: Artwork): Prepared {
  const color = new Uint8Array(N * 3);
  const mask = new Uint8Array(N);
  let maskCount = 0;
  for (let i = 0; i < N; i++) {
    if (!art.mask[i]) continue;
    mask[i] = 1;
    maskCount++;
    for (let c = 0; c < 3; c++) color[i * 3 + c] = toByte(art.rgb[i * 3 + c]!);
  }
  const chromaRaw = new Uint8Array(N * 3);
  const gray = new Uint8Array(N);
  const histogram = new Float64Array(52);
  for (let i = 0; i < N; i++) {
    const r = color[i * 3]!;
    const g = color[i * 3 + 1]!;
    const b = color[i * 3 + 2]!;
    gray[i] = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
    if (!mask[i]) continue;
    const s = Math.max(1, r + g + b);
    chromaRaw[i * 3] = clamp(Math.round((r / s) * 255), 0, 255);
    chromaRaw[i * 3 + 1] = clamp(Math.round((g / s) * 255), 0, 255);
    chromaRaw[i * 3 + 2] = clamp(Math.round((b / s) * 255), 0, 255);
    const [h, sat, v] = rgbToHsv(r, g, b);
    if (sat >= 0.07) histogram[clamp(Math.trunc(h * 36), 0, 35)]! += 0.35 + sat * 0.65;
    histogram[36 + clamp(Math.trunc(sat * 8), 0, 7)]!++;
    histogram[44 + clamp(Math.trunc(v * 8), 0, 7)]!++;
  }
  let norm = 0;
  for (const v of histogram) norm += v * v;
  norm = Math.sqrt(norm);
  if (norm > 1e-7) for (let i = 0; i < histogram.length; i++) histogram[i]! /= norm;
  const edges = canny(gray, 35, 110);
  for (let i = 0; i < N; i++) edges[i]! &= mask[i]!;
  const filled = largestFilled(mask);
  return {
    color: blur3(color),
    chroma: blur3(chromaRaw),
    mask,
    edges,
    maskCount,
    hu: filled ? huMoments(filled) : null,
    histogram,
  };
}

function near(img: Uint8Array, x: number, y: number, r: number): boolean {
  for (let dy = -r; dy <= r; dy++) {
    const ny = y + dy;
    if (ny < 0 || ny >= ART_H) continue;
    for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx;
      if (nx >= 0 && nx < ART_W && img[ny * ART_W + nx]) return true;
    }
  }
  return false;
}

function maskOverlap(a: Prepared, b: Prepared, dx: number, dy: number, tol: number): number {
  let hit = 0;
  for (let y = 0; y < ART_H; y++)
    for (let x = 0; x < ART_W; x++) if (a.mask[y * ART_W + x] && near(b.mask, x - dx, y - dy, tol)) hit++;
  if (a.maskCount === 0 || b.maskCount === 0) return 0;
  const p = hit / b.maskCount;
  const r = hit / a.maskCount;
  const f1 = p + r <= 0 ? 0 : (2 * p * r) / (p + r);
  const union = a.maskCount + b.maskCount - hit;
  return clamp((union <= 0 ? 0 : hit / union) * 0.62 + f1 * 0.38, 0, 1);
}

function edgeF1(a: Prepared, b: Prepared, dx: number, dy: number): number {
  let na = 0;
  let nb = 0;
  let ha = 0;
  let hb = 0;
  for (let y = 0; y < ART_H; y++)
    for (let x = 0; x < ART_W; x++) {
      const i = y * ART_W + x;
      if (a.edges[i]) {
        na++;
        if (near(b.edges, x - dx, y - dy, 1)) ha++;
      }
      if (b.edges[i]) {
        nb++;
        if (near(a.edges, x + dx, y + dy, 1)) hb++;
      }
    }
  if (na === 0 || nb === 0) return 0;
  const r = ha / na;
  const p = hb / nb;
  return p + r <= 0 ? 0 : (2 * p * r) / (p + r);
}

function pixelColor(a: Prepared, b: Prepared, dx: number, dy: number): number {
  let col = 0;
  let chr = 0;
  let both = 0;
  let either = 0;
  for (let y = 0; y < ART_H; y++)
    for (let x = 0; x < ART_W; x++) {
      const i = y * ART_W + x;
      const bx = x - dx;
      const by = y - dy;
      const p = a.mask[i] === 1;
      const j = by * ART_W + bx;
      const q = bx >= 0 && by >= 0 && bx < ART_W && by < ART_H && b.mask[j] === 1;
      if (p || q) either++;
      if (!(p && q)) continue;
      both++;
      let d = 0;
      let e = 0;
      for (let c = 0; c < 3; c++) {
        d += Math.abs(a.color[i * 3 + c]! - b.color[j * 3 + c]!);
        e += Math.abs(a.chroma[i * 3 + c]! - b.chroma[j * 3 + c]!);
      }
      col += 1 - d / 765;
      chr += 1 - e / 765;
    }
  if (both === 0 || either === 0) return 0;
  return clamp(((col / both) * 0.76 + (chr / both) * 0.24) * Math.sqrt(both / either), 0, 1);
}

/** Template comparison at the best one-pixel alignment: color, mask, edges, shape and histogram. */
export function compare(a: Prepared, b: Prepared): Breakdown {
  let best = -Infinity;
  let dx = 0;
  let dy = 0;
  for (let y = -1; y <= 1; y++)
    for (let x = -1; x <= 1; x++) {
      const v = maskOverlap(a, b, x, y, 0);
      if (v > best) {
        best = v;
        dx = x;
        dy = y;
      }
    }
  const color = pixelColor(a, b, dx, dy);
  const mask = clamp(best * 0.74 + maskOverlap(a, b, dx, dy, 1) * 0.26, 0, 1);
  const edges = edgeF1(a, b, dx, dy);
  const shape = shapeSimilarity(a, b);
  let h = 0;
  for (let i = 0; i < 52; i++) h += a.histogram[i]! * b.histogram[i]!;
  const histogram = clamp(h, 0, 1);
  const score = clamp(color * 0.28 + mask * 0.23 + edges * 0.15 + shape * 0.24 + histogram * 0.1, 0, 1);
  return { score, color, mask, edges, shape, histogram };
}
