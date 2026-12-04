import type { GameImage } from '@divbelt/plugin-api';

/** A rectangle in image pixels. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The largest side the Windows OCR engine reads. */
export const OCR_MAX_SIDE = 10000;

/** A sub-rectangle of an image, clipped to it; at least one pixel. */
export function crop(img: GameImage, r: Box): GameImage {
  const x = Math.min(Math.max(0, Math.round(r.x)), Math.max(0, img.width - 1));
  const y = Math.min(Math.max(0, Math.round(r.y)), Math.max(0, img.height - 1));
  const width = Math.max(1, Math.min(img.width - x, Math.round(r.width)));
  const height = Math.max(1, Math.min(img.height - y, Math.round(r.height)));
  const out = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    const from = ((y + row) * img.width + x) * 4;
    out.set(img.bgra.subarray(from, from + width * 4), row * width * 4);
  }
  return { width, height, bgra: out, scale: img.scale };
}

/** A region given as fractions of the image size, like the layout ratios of the game panels. */
export const cropRatio = (
  img: GameImage,
  left: number,
  top: number,
  width: number,
  height: number,
): GameImage =>
  crop(img, {
    x: img.width * left,
    y: img.height * top,
    width: Math.max(1, img.width * width),
    height: Math.max(1, img.height * height),
  });

/** Catmull-Rom weight of a sample at distance d. */
function cubic(d: number): number {
  const a = -0.5;
  const x = Math.abs(d);
  if (x <= 1) return (a + 2) * x ** 3 - (a + 3) * x ** 2 + 1;
  if (x < 2) return a * x ** 3 - 5 * a * x ** 2 + 8 * a * x - 4 * a;
  return 0;
}

/** Taps for one output axis: source indexes and weights per output pixel. */
function taps(src: number, dst: number): Array<{ idx: number[]; w: number[] }> {
  const ratio = src / dst;
  const out: Array<{ idx: number[]; w: number[] }> = [];
  for (let o = 0; o < dst; o++) {
    const center = (o + 0.5) * ratio - 0.5;
    const base = Math.floor(center);
    const idx: number[] = [];
    const w: number[] = [];
    let sum = 0;
    for (let k = -1; k <= 2; k++) {
      const weight = cubic(center - (base + k));
      idx.push(Math.min(src - 1, Math.max(0, base + k)));
      w.push(weight);
      sum += weight;
    }
    out.push({ idx, w: w.map((v) => v / sum) });
  }
  return out;
}

/** An enlarged copy with bicubic filtering, in two separable passes. */
export function enlarge(img: GameImage, factor: number): GameImage {
  const width = Math.max(1, Math.round(img.width * factor));
  const height = Math.max(1, Math.round(img.height * factor));
  const tx = taps(img.width, width);
  const ty = taps(img.height, height);
  const mid = new Float32Array(width * img.height * 3);
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < width; x++) {
      const t = tx[x]!;
      for (let c = 0; c < 3; c++) {
        let v = 0;
        for (let k = 0; k < 4; k++) v += img.bgra[(y * img.width + t.idx[k]!) * 4 + c]! * t.w[k]!;
        mid[(y * width + x) * 3 + c] = v;
      }
    }
  const out = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const t = ty[y]!;
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        let v = 0;
        for (let k = 0; k < 4; k++) v += mid[(t.idx[k]! * width + x) * 3 + c]! * t.w[k]!;
        out[o + c] = Math.min(255, Math.max(0, Math.round(v)));
      }
      out[o + 3] = 255;
    }
  }
  return { width, height, bgra: out, scale: img.scale * factor };
}

/** A smaller copy where each output pixel is the mean of the source pixels it covers. */
export function shrink(img: GameImage, factor: number): GameImage {
  if (factor >= 1) return img;
  const width = Math.max(1, Math.round(img.width * factor));
  const height = Math.max(1, Math.round(img.height * factor));
  const out = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const y0 = Math.floor((y * img.height) / height);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * img.height) / height));
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor((x * img.width) / width);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * img.width) / width));
      let b = 0;
      let g = 0;
      let r = 0;
      for (let sy = y0; sy < y1; sy++)
        for (let sx = x0; sx < x1; sx++) {
          const i = (sy * img.width + sx) * 4;
          b += img.bgra[i]!;
          g += img.bgra[i + 1]!;
          r += img.bgra[i + 2]!;
        }
      const n = (y1 - y0) * (x1 - x0);
      const o = (y * width + x) * 4;
      out[o] = Math.round(b / n);
      out[o + 1] = Math.round(g / n);
      out[o + 2] = Math.round(r / n);
      out[o + 3] = 255;
    }
  }
  return { width, height, bgra: out, scale: img.scale * factor };
}

/** True for a pixel of revealed mod text: bright, or light with a green cast. */
export function isTextPixel(r: number, g: number, b: number): boolean {
  const lum = r * 0.3 + g * 0.59 + b * 0.11;
  return (g >= r * 0.82 && g >= b * 1.02 && lum >= 72) || lum >= 118;
}

/** Black text on white: every text pixel black, everything else white. */
export function threshold(img: GameImage): GameImage {
  const out = new Uint8Array(img.bgra.length);
  for (let i = 0; i < img.bgra.length; i += 4) {
    const v = isTextPixel(img.bgra[i + 2]!, img.bgra[i + 1]!, img.bgra[i]!) ? 0 : 255;
    out[i] = v;
    out[i + 1] = v;
    out[i + 2] = v;
    out[i + 3] = 255;
  }
  return { ...img, bgra: out };
}

/** An image ready for OCR: enlarged within the engine limit, then thresholded when asked. */
export function prepare(img: GameImage, factor: number, highContrast: boolean): GameImage {
  const f = Math.max(1, Math.min(factor, OCR_MAX_SIDE / Math.max(img.width, img.height)));
  const big = enlarge(img, f);
  return highContrast ? threshold(big) : big;
}

/** True when enough sampled pixels in the box have the pale green of revealed mod text. */
export function hasRevealedColour(img: GameImage, b: Box): boolean {
  let seen = 0;
  let hits = 0;
  const y1 = Math.min(img.height, b.y + b.height);
  const x1 = Math.min(img.width, b.x + b.width);
  for (let y = Math.max(0, Math.floor(b.y)); y < y1; y += 2)
    for (let x = Math.max(0, Math.floor(b.x)); x < x1; x += 2) {
      const i = (y * img.width + x) * 4;
      const bl = img.bgra[i]!;
      const g = img.bgra[i + 1]!;
      const r = img.bgra[i + 2]!;
      seen++;
      if (r >= 75 && g >= 90 && r <= g * 1.1 && g >= bl * 1.18 && g - r <= 65) hits++;
    }
  return seen > 0 && hits >= 4 && hits / seen >= 0.018;
}
