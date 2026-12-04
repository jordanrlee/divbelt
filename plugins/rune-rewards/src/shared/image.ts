import type { Rect } from '@divbelt/core';

/** BGRA pixels, rows top to bottom; the same shape as a game capture. */
export interface Bgra {
  width: number;
  height: number;
  bgra: Uint8Array;
  scale: number;
}

/** A sub-rectangle of the image in its pixels, clipped to the image. */
export function crop(img: Bgra, r: Rect): Bgra {
  const x = Math.max(0, Math.min(img.width, Math.round(r.x)));
  const y = Math.max(0, Math.min(img.height, Math.round(r.y)));
  const width = Math.max(0, Math.min(img.width - x, Math.round(r.width)));
  const height = Math.max(0, Math.min(img.height - y, Math.round(r.height)));
  const out = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    const from = ((y + row) * img.width + x) * 4;
    out.set(img.bgra.subarray(from, from + width * 4), row * width * 4);
  }
  return { width, height, bgra: out, scale: img.scale };
}

/** Rec. 601 luma of one pixel, 0 to 255. */
const luma = (b: number, g: number, r: number) => (r * 299 + g * 587 + b * 114) / 1000;

/** The luma value below which `p` of the pixels fall, from a 256 bin histogram. */
function percentile(hist: Uint32Array, total: number, p: number): number {
  const target = total * p;
  let seen = 0;
  for (let v = 0; v < 256; v++) {
    seen += hist[v]!;
    if (seen > target) return v;
  }
  return 255;
}

/** Turns the image gray and stretches its 1st to 99th luma percentile to full black and white. */
export function stretchContrast(img: Bgra): Bgra {
  const n = img.width * img.height;
  const out = new Uint8Array(n * 4);
  if (n === 0) return { ...img, bgra: out };
  const gray = new Uint8Array(n);
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) {
    const v = Math.round(luma(img.bgra[i * 4]!, img.bgra[i * 4 + 1]!, img.bgra[i * 4 + 2]!));
    gray[i] = v;
    hist[v]!++;
  }
  const lo = percentile(hist, n, 0.01);
  const hi = percentile(hist, n, 0.99);
  const span = hi - lo;
  for (let i = 0; i < n; i++) {
    const g = gray[i]!;
    const v = span < 16 ? g : Math.max(0, Math.min(255, Math.round(((g - lo) * 255) / span)));
    out[i * 4] = v;
    out[i * 4 + 1] = v;
    out[i * 4 + 2] = v;
    out[i * 4 + 3] = 255;
  }
  return { width: img.width, height: img.height, bgra: out, scale: img.scale };
}
