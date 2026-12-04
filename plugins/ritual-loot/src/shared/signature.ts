import { isForeground } from './cells';
import { blank, clamp, crop, hasTransparency, luma, resample, spread, type Pixels } from './image';

const W = 24;
const H = 32;
const EDGE_BITS = H * (W - 1) + (H - 1) * W;

/** A small summary of an image: an edge hash, a color histogram and a weighted foreground vector. */
export interface Signature {
  edges: Uint32Array;
  histogram: Float64Array;
  foreground: Float64Array;
  aspect: number;
}

export function normalize(v: Float64Array | number[]): void {
  let s = 0;
  for (const x of v) s += x * x;
  s = Math.sqrt(s);
  if (s <= 1e-6) return;
  for (let i = 0; i < v.length; i++) v[i]! /= s;
}

const popcount = (n: number): number => {
  n = n - ((n >>> 1) & 0x55555555);
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
  return (((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};

/** Builds the signature of an image; transparent art uses its alpha, a screen crop uses the foreground test. */
export function signature(source: Pixels): Signature {
  const img = resample(source, W, H);
  const alpha = hasTransparency(img);
  const fv = new Float64Array(W * H * 2);
  const hist = new Float64Array(12);
  const lum = new Float64Array(W * H);
  const fg = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    const b = img.bgra[o]!;
    const g = img.bgra[o + 1]!;
    const r = img.bgra[o + 2]!;
    const a = img.bgra[o + 3]!;
    const l = luma(r, g, b);
    const s = spread(r, g, b);
    const on = alpha ? a >= 48 : isForeground(r, g, b, l, s);
    if (!on) continue;
    fg[i] = 1;
    const w = alpha ? a / 255 : clamp((l - 8) / 85 + s / 220, 0.12, 1);
    fv[i * 2] = (l / 255) * w;
    fv[i * 2 + 1] = (s / 255) * w;
    lum[i] = l;
    hist[Math.min(3, Math.trunc(r / 64))]! += w;
    hist[4 + Math.min(3, Math.trunc(g / 64))]! += w;
    hist[8 + Math.min(3, Math.trunc(b / 64))]! += w;
  }
  normalize(fv);
  const diffs = new Float64Array(EDGE_BITS);
  let k = 0;
  let sum = 0;
  let count = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W - 1; x++, k++) {
      const i = y * W + x;
      if (fg[i] || fg[i + 1]) {
        diffs[k] = Math.abs(lum[i + 1]! - lum[i]!);
        sum += diffs[k]!;
        count++;
      }
    }
  }
  for (let y = 0; y < H - 1; y++) {
    for (let x = 0; x < W; x++, k++) {
      const i = y * W + x;
      if (fg[i] || fg[i + W]) {
        diffs[k] = Math.abs(lum[i + W]! - lum[i]!);
        sum += diffs[k]!;
        count++;
      }
    }
  }
  const mean = sum / Math.max(1, count);
  const edges = new Uint32Array(Math.ceil(EDGE_BITS / 32));
  for (let j = 0; j < EDGE_BITS; j++) if (diffs[j]! >= mean) edges[j >>> 5]! |= 1 << (j & 31);
  let total = 0;
  for (const v of hist) total += v;
  if (total > 0) for (let j = 0; j < hist.length; j++) hist[j]! /= total;
  return { edges, histogram: hist, foreground: fv, aspect: source.width / Math.max(1, source.height) };
}

function parts(a: Signature, b: Signature): { edge: number; color: number; fore: number } {
  let diff = 0;
  for (let i = 0; i < a.edges.length; i++) diff += popcount((a.edges[i]! ^ b.edges[i]!) >>> 0);
  const edge = 1 - diff / (a.edges.length * 32);
  let l1 = 0;
  for (let i = 0; i < a.histogram.length; i++) l1 += Math.abs(a.histogram[i]! - b.histogram[i]!);
  const color = clamp(1 - l1 / 2, 0, 1);
  let dot = 0;
  for (let i = 0; i < a.foreground.length; i++) dot += a.foreground[i]! * b.foreground[i]!;
  return { edge, color, fore: clamp(dot, 0, 1) };
}

/** Similarity of two signatures, 0 to 1, with a penalty for different shapes. */
export function similarity(a: Signature, b: Signature): number {
  const p = parts(a, b);
  const aspect = Math.min(
    0.25,
    Math.abs(Math.log(Math.max(0.05, a.aspect) / Math.max(0.05, b.aspect))) * 0.16,
  );
  return clamp(p.fore * 0.58 + p.edge * 0.27 + p.color * 0.15 - aspect, 0, 1);
}

/** Similarity tuned for omens, whose small icons depend more on color than on edges. */
export function omenSimilarity(a: Signature, b: Signature): number {
  const p = parts(a, b);
  return clamp(p.color * 0.52 + p.fore * 0.35 + p.edge * 0.13, 0, 1);
}

/** The signature of a crop plus signatures of the crop nudged by a few pixels each way. */
export function shiftedSignatures(img: Pixels, base: Signature = signature(img)): Signature[] {
  const out = [base];
  const dx = Math.max(2, Math.trunc(img.width / 35));
  const dy = Math.max(2, Math.trunc(img.height / 45));
  const boxes = [
    { x: dx, y: 0, width: img.width - dx, height: img.height },
    { x: 0, y: 0, width: img.width - dx, height: img.height },
    { x: 0, y: dy, width: img.width, height: img.height - dy },
    { x: 0, y: 0, width: img.width, height: img.height - dy },
    { x: dx, y: dy, width: img.width - dx * 2, height: img.height - dy * 2 },
  ];
  for (const b of boxes) if (b.width >= 18 && b.height >= 18) out.push(signature(crop(img, b)));
  return out;
}

/** A copy of an omen crop with the cell tint, the frame and the top-left stack number blacked out. */
export function omenForeground(src: Pixels): Pixels {
  const out = blank(src.width, src.height);
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      const o = (y * src.width + x) * 4;
      const b = src.bgra[o]!;
      const g = src.bgra[o + 1]!;
      const r = src.bgra[o + 2]!;
      const l = luma(r, g, b);
      const s = spread(r, g, b);
      const blue = b >= r + 8 && b >= g + 8 && l <= 56;
      const red = r >= g + 13 && r >= b + 13 && l <= 64;
      const frame = l <= 20 || (r >= 20 && g >= 13 && b <= 38 && r >= b * 1.15 && s <= 48);
      const label = x < src.width * 0.3 && y < src.height * 0.3 && l >= 105 && s <= 65;
      out.bgra[o + 3] = 255;
      if (blue || red || frame || label) continue;
      out.bgra[o] = clamp(Math.trunc((b - 12) * 1.18), 0, 255);
      out.bgra[o + 1] = clamp(Math.trunc((g - 12) * 1.18), 0, 255);
      out.bgra[o + 2] = clamp(Math.trunc((r - 12) * 1.18), 0, 255);
    }
  }
  return out;
}
