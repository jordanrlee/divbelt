import { normalize } from './signature';
import { clamp, crop, luma, spread, type Pixels } from './image';

/** Art fitted into a 48 by 64 canvas: RGB in 0..1 and a mask of art pixels. */
export interface Artwork {
  rgb: Float32Array;
  mask: Uint8Array;
}

export const ART_W = 48;
export const ART_H = 64;

/** A detailed summary: color and coverage on an 18 by 24 grid plus hue, saturation and value histograms. */
export interface Fingerprint {
  spatial: Float64Array;
  coverage: Float64Array;
  hue: Float64Array;
  regionalHue: Float64Array;
  saturation: Float64Array;
  value: Float64Array;
  aspect: number;
  widthFill: number;
  heightFill: number;
}

const FP_W = 18;
const FP_H = 24;

export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const R = r / 255;
  const G = g / 255;
  const B = b / 255;
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const d = max - min;
  let h = 0;
  if (d > 1e-6) {
    if (max === R) h = ((G - B) / d) % 6;
    else if (max === G) h = (B - R) / d + 2;
    else h = (R - G) / d + 4;
    h /= 6;
    if (h < 0) h += 1;
  }
  return [h, max <= 1e-6 ? 0 : d / max, max];
}

/** True for pixels of transparent item art that carry the picture. */
function isArtPixel(r: number, g: number, b: number, a: number): boolean {
  if (a <= 18) return false;
  return luma(r, g, b) >= 5 || spread(r, g, b) >= 5;
}

function nearGridLine(x: number, y: number, w: number, h: number, wc: number, hc: number): boolean {
  for (let i = 0; i <= wc; i++) if (Math.abs(x - Math.round((i * w) / Math.max(1, wc))) <= 3) return true;
  for (let j = 0; j <= hc; j++) if (Math.abs(y - Math.round((j * h) / Math.max(1, hc))) <= 3) return true;
  return false;
}

/** Separates item art in a screen crop from the cell background, learned from the colors along its border. */
export function foregroundMask(src: Pixels, wc: number, hc: number): Uint8Array {
  const { width, height, bgra } = src;
  const counts = new Map<number, number>();
  let samples = 0;
  const sample = (x: number, y: number) => {
    const o = (y * width + x) * 4;
    const key =
      ((Math.trunc(bgra[o + 2]! / 12) * 12) << 16) |
      ((Math.trunc(bgra[o + 1]! / 12) * 12) << 8) |
      (Math.trunc(bgra[o]! / 12) * 12);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    samples++;
  };
  const band = Math.max(1, Math.min(4, Math.trunc(Math.min(width, height) / 4)));
  for (let i = 0; i < band; i++) {
    for (let x = 0; x < width; x++) {
      sample(x, i);
      sample(x, height - 1 - i);
    }
  }
  for (let i = 0; i < band; i++) {
    for (let y = band; y < height - band; y++) {
      sample(i, y);
      sample(width - 1 - i, y);
    }
  }
  const min = Math.max(10, Math.round(samples * 0.015));
  const palette = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .filter(([, n]) => n >= min)
    .slice(0, 6)
    .map(([k]) => [(k >> 16) & 255, (k >> 8) & 255, k & 255] as const);
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (bgra[o + 3]! <= 18) continue;
      const b = bgra[o]!;
      const g = bgra[o + 1]!;
      const r = bgra[o + 2]!;
      const l = luma(r, g, b);
      const s = spread(r, g, b);
      const frame = l <= 108 && r >= g && g >= b && b <= 62 && s <= 90;
      if (frame && nearGridLine(x, y, width, height, wc, hc)) continue;
      let bg = false;
      if (l <= 105) {
        for (const [pr, pg, pb] of palette) {
          const dr = r - pr;
          const dg = g - pg;
          const db = b - pb;
          if (dr * dr + dg * dg + db * db <= 900) {
            bg = true;
            break;
          }
        }
      }
      if (!bg && (l >= 4 || s >= 5)) mask[y * width + x] = 1;
    }
  }
  return mask;
}

/** The art pixels of an image: the learned foreground of a screen crop, or the opaque pixels of item art. */
function artMask(src: Pixels, screen: boolean, wc: number, hc: number, pre?: Uint8Array): Uint8Array {
  if (screen) return pre ?? foregroundMask(src, wc, hc);
  const m = new Uint8Array(src.width * src.height);
  for (let i = 0; i < m.length; i++) {
    const o = i * 4;
    m[i] = isArtPixel(src.bgra[o + 2]!, src.bgra[o + 1]!, src.bgra[o]!, src.bgra[o + 3]!) ? 1 : 0;
  }
  return m;
}

/** Fits the art's bounding box, without stray edge rows, centered into the 48 by 64 canvas. */
export function normalizedArtwork(
  src: Pixels,
  screen: boolean,
  wc: number,
  hc: number,
  pre?: Uint8Array,
): Artwork {
  const { width, height } = src;
  const mask = artMask(src, screen, wc, hc, pre);
  const rgb = new Float32Array(ART_W * ART_H * 3);
  const out = new Uint8Array(ART_W * ART_H);
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  const rows = new Int32Array(height);
  const cols = new Int32Array(width);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
      rows[y]!++;
      cols[x]!++;
    }
  }
  if (x1 < x0 || y1 < y0) return { rgb, mask: out };
  const rowMin = Math.max(1, Math.trunc((x1 - x0 + 1) / 80));
  const colMin = Math.max(1, Math.trunc((y1 - y0 + 1) / 100));
  while (y0 < y1 && rows[y0]! <= rowMin) y0++;
  while (y1 > y0 && rows[y1]! <= rowMin) y1--;
  while (x0 < x1 && cols[x0]! <= colMin) x0++;
  while (x1 > x0 && cols[x1]! <= colMin) x1--;
  const bw = Math.max(1, x1 - x0 + 1);
  const bh = Math.max(1, y1 - y0 + 1);
  const s = Math.min(44 / bw, 60 / bh);
  const tw = Math.max(1, Math.round(bw * s));
  const th = Math.max(1, Math.round(bh * s));
  const ox = Math.trunc((ART_W - tw) / 2);
  const oy = Math.trunc((ART_H - th) / 2);
  for (let ty = 0; ty < th; ty++) {
    const sy = y0 + clamp(Math.round(ty / Math.max(0.0001, s)), 0, bh - 1);
    for (let tx = 0; tx < tw; tx++) {
      const sx = x0 + clamp(Math.round(tx / Math.max(0.0001, s)), 0, bw - 1);
      if (!mask[sy * width + sx]) continue;
      const o = (sy * width + sx) * 4;
      const i = (oy + ty) * ART_W + ox + tx;
      rgb[i * 3] = src.bgra[o + 2]! / 255;
      rgb[i * 3 + 1] = src.bgra[o + 1]! / 255;
      rgb[i * 3 + 2] = src.bgra[o]! / 255;
      out[i] = 1;
    }
  }
  return { rgb, mask: out };
}

function normalizeRegions(v: Float64Array, regions: number, bins: number): void {
  for (let r = 0; r < regions; r++) {
    let s = 0;
    for (let j = 0; j < bins; j++) s += v[r * bins + j]! ** 2;
    s = Math.sqrt(s);
    if (s <= 1e-6) continue;
    for (let j = 0; j < bins; j++) v[r * bins + j]! /= s;
  }
}

export function fingerprint(
  src: Pixels,
  screen: boolean,
  wc: number,
  hc: number,
  pre?: Uint8Array,
): Fingerprint {
  const spatial = new Float64Array(FP_W * FP_H * 4);
  const weight = new Float64Array(FP_W * FP_H);
  const coverage = new Float64Array(FP_W * FP_H);
  const hue = new Float64Array(36);
  const regionalHue = new Float64Array(48);
  const saturation = new Float64Array(8);
  const value = new Float64Array(8);
  const art = artMask(src, screen, wc, hc, pre);
  const { width, height, bgra } = src;
  const on = (i: number) => art[i] === 1 && bgra[i * 4 + 3]! > 18;
  let x0 = width;
  let x1 = -1;
  let y0 = height;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!on(y * width + x)) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  const empty = {
    spatial,
    coverage,
    hue,
    regionalHue,
    saturation,
    value,
    aspect: 0,
    widthFill: 0,
    heightFill: 0,
  };
  if (x1 < 0) return empty;
  const bw = Math.max(1, x1 - x0 + 1);
  const bh = Math.max(1, y1 - y0 + 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * width + x;
      if (!on(i)) continue;
      const o = i * 4;
      const r = bgra[o + 2]!;
      const g = bgra[o + 1]!;
      const b = bgra[o]!;
      const [h, s, v] = rgbToHsv(r, g, b);
      const fx = (x - x0) / Math.max(1, bw - 1);
      const fy = (y - y0) / Math.max(1, bh - 1);
      const cell =
        clamp(Math.floor(fy * FP_H), 0, FP_H - 1) * FP_W + clamp(Math.floor(fx * FP_W), 0, FP_W - 1);
      const w = 0.35 + s * 0.4 + v * 0.25;
      spatial[cell * 4]! += (r / 255) * w;
      spatial[cell * 4 + 1]! += (g / 255) * w;
      spatial[cell * 4 + 2]! += (b / 255) * w;
      spatial[cell * 4 + 3]! += v * w;
      weight[cell]! += w;
      coverage[cell]!++;
      if (s >= 0.08) {
        hue[clamp(Math.trunc(h * 36), 0, 35)]! += 0.35 + s * 0.65;
        const region = clamp(Math.trunc(fy * 2), 0, 1) * 2 + clamp(Math.trunc(fx * 2), 0, 1);
        regionalHue[region * 12 + clamp(Math.trunc(h * 12), 0, 11)]! += 0.35 + s * 0.65;
      }
      saturation[clamp(Math.trunc(s * 8), 0, 7)]!++;
      value[clamp(Math.trunc(v * 8), 0, 7)]!++;
    }
  }
  for (let c = 0; c < weight.length; c++) {
    if (weight[c]! <= 1e-6) continue;
    for (let k = 0; k < 4; k++) spatial[c * 4 + k]! /= weight[c]!;
  }
  let peak = 0;
  for (const v of coverage) peak = Math.max(peak, v);
  if (peak > 1e-6) for (let c = 0; c < coverage.length; c++) coverage[c]! /= peak;
  normalize(hue);
  normalizeRegions(regionalHue, 4, 12);
  normalize(saturation);
  normalize(value);
  return {
    spatial,
    coverage,
    hue,
    regionalHue,
    saturation,
    value,
    aspect: bw / Math.max(1, bh),
    widthFill: bw / Math.max(1, width),
    heightFill: bh / Math.max(1, height),
  };
}

/** Fingerprints of a screen crop and of two slightly smaller crops, to absorb a few pixels of offset. */
export function shiftedFingerprints(src: Pixels, wc: number, hc: number, pre?: Uint8Array): Fingerprint[] {
  const out = [fingerprint(src, true, wc, hc, pre)];
  const dx = Math.max(1, Math.trunc(src.width / 45));
  const dy = Math.max(1, Math.trunc(src.height / 55));
  const boxes = [
    { x: dx, y: dy, width: src.width - dx * 2, height: src.height - dy * 2 },
    { x: 0, y: 0, width: src.width - dx, height: src.height - dy },
  ];
  for (const b of boxes)
    if (b.width >= 16 && b.height >= 16) out.push(fingerprint(crop(src, b), true, wc, hc));
  return out;
}

/** Mask overlap and color agreement of two fitted artworks, 0 to 1. */
export function artworkSimilarity(a: Artwork, b: Artwork): number {
  let both = 0;
  let either = 0;
  let color = 0;
  for (let i = 0; i < ART_W * ART_H; i++) {
    const p = a.mask[i] === 1;
    const q = b.mask[i] === 1;
    if (p || q) either++;
    if (!(p && q)) continue;
    both++;
    const j = i * 3;
    const d =
      (Math.abs(a.rgb[j]! - b.rgb[j]!) +
        Math.abs(a.rgb[j + 1]! - b.rgb[j + 1]!) +
        Math.abs(a.rgb[j + 2]! - b.rgb[j + 2]!)) /
      3;
    color += 1 - clamp(d, 0, 1);
  }
  if (either === 0 || both === 0) return 0;
  return clamp((both / either) * 0.58 + (color / both) * 0.42, 0, 1);
}

const dot = (a: Float64Array, b: Float64Array): number => {
  let s = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) s += a[i]! * b[i]!;
  return clamp(s, 0, 1);
};

const ratio = (a: number, b: number): number =>
  a <= 0 || b <= 0 ? 0 : clamp(Math.min(a, b) / Math.max(a, b), 0, 1);

function regionalSimilarity(a: Float64Array, b: Float64Array, regions: number, bins: number): number {
  let sum = 0;
  let n = 0;
  for (let r = 0; r < regions; r++) {
    let d = 0;
    let aa = 0;
    let bb = 0;
    for (let j = 0; j < bins; j++) {
      const x = a[r * bins + j]!;
      const y = b[r * bins + j]!;
      d += x * y;
      aa += x * x;
      bb += y * y;
    }
    if (aa <= 1e-6 && bb <= 1e-6) sum++;
    else if (aa > 1e-6 && bb > 1e-6) sum += clamp(d, 0, 1);
    n++;
  }
  return n ? sum / n : 0;
}

/** Spatial color and coverage agreement at the best of nine one-cell offsets. */
function alignedSpatial(a: Fingerprint, b: Fingerprint): { spatial: number; mask: number } {
  let best = -1;
  let spatial = 0;
  let mask = 0;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      let inter = 0;
      let union = 0;
      let col = 0;
      let colW = 0;
      for (let y = 0; y < FP_H; y++) {
        const ty = y + oy;
        if (ty < 0 || ty >= FP_H) continue;
        for (let x = 0; x < FP_W; x++) {
          const tx = x + ox;
          if (tx < 0 || tx >= FP_W) continue;
          const i = y * FP_W + x;
          const j = ty * FP_W + tx;
          const p = a.coverage[i]!;
          const q = b.coverage[j]!;
          const lo = Math.min(p, q);
          inter += lo;
          union += Math.max(p, q);
          if (lo <= 0.04) continue;
          let d = 0;
          for (let k = 0; k < 4; k++) d += (a.spatial[i * 4 + k]! - b.spatial[j * 4 + k]!) ** 2;
          col += clamp(1 - Math.sqrt(d / 4), 0, 1) * lo;
          colW += lo;
        }
      }
      const m = union > 1e-6 ? inter / union : 0;
      const c = colW > 1e-6 ? col / colW : 0;
      const score = c * 0.56 + m * 0.44;
      if (score > best) {
        best = score;
        spatial = c;
        mask = m;
      }
    }
  }
  return { spatial: clamp(spatial, 0, 1), mask: clamp(mask, 0, 1) };
}

export function fingerprintSimilarity(a: Fingerprint, b: Fingerprint): number {
  const { spatial, mask } = alignedSpatial(a, b);
  return clamp(
    spatial * 0.28 +
      mask * 0.24 +
      regionalSimilarity(a.regionalHue, b.regionalHue, 4, 12) * 0.14 +
      dot(a.hue, b.hue) * 0.12 +
      dot(a.saturation, b.saturation) * 0.05 +
      dot(a.value, b.value) * 0.04 +
      ratio(a.aspect, b.aspect) * 0.05 +
      ratio(a.widthFill, b.widthFill) * 0.04 +
      ratio(a.heightFill, b.heightFill) * 0.04,
    0,
    1,
  );
}
