/** Pixels of an image: rows top to bottom, 4 bytes per pixel in B, G, R, A order. */
export interface Pixels {
  width: number;
  height: number;
  bgra: Uint8Array;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Perceived brightness on a 0 to 255 scale. */
export const luma = (r: number, g: number, b: number): number => r * 0.299 + g * 0.587 + b * 0.114;

/** Spread between the strongest and weakest channel. */
export const spread = (r: number, g: number, b: number): number => Math.max(r, g, b) - Math.min(r, g, b);

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export function blank(width: number, height: number): Pixels {
  return { width, height, bgra: new Uint8Array(width * height * 4) };
}

/** A copy of part of an image, clipped to the image. */
export function crop(img: Pixels, box: Box): Pixels {
  const x = clamp(Math.round(box.x), 0, img.width);
  const y = clamp(Math.round(box.y), 0, img.height);
  const width = clamp(Math.round(box.width), 0, img.width - x);
  const height = clamp(Math.round(box.height), 0, img.height - y);
  const out = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    const from = ((y + row) * img.width + x) * 4;
    out.set(img.bgra.subarray(from, from + width * 4), row * width * 4);
  }
  return { width, height, bgra: out };
}

/** Shrinks or stretches an image with area averaging; color is weighted by alpha so transparent edges stay clean. */
export function resample(img: Pixels, width: number, height: number): Pixels {
  const out = blank(width, height);
  const src = img.bgra;
  const sx = img.width / width;
  const sy = img.height / height;
  for (let y = 0; y < height; y++) {
    const y0 = y * sy;
    const y1 = y0 + sy;
    for (let x = 0; x < width; x++) {
      const x0 = x * sx;
      const x1 = x0 + sx;
      let b = 0;
      let g = 0;
      let r = 0;
      let a = 0;
      let n = 0;
      for (let py = Math.floor(y0); py < Math.ceil(y1); py++) {
        const wy = Math.min(y1, py + 1) - Math.max(y0, py);
        if (wy <= 0) continue;
        for (let px = Math.floor(x0); px < Math.ceil(x1); px++) {
          const wx = Math.min(x1, px + 1) - Math.max(x0, px);
          if (wx <= 0) continue;
          const w = wx * wy;
          const o = (py * img.width + px) * 4;
          const al = src[o + 3]! * w;
          b += src[o]! * al;
          g += src[o + 1]! * al;
          r += src[o + 2]! * al;
          a += al;
          n += w;
        }
      }
      const o = (y * width + x) * 4;
      if (a > 0) {
        out.bgra[o] = Math.round(b / a);
        out.bgra[o + 1] = Math.round(g / a);
        out.bgra[o + 2] = Math.round(r / a);
      }
      out.bgra[o + 3] = n > 0 ? Math.round(a / n) : 0;
    }
  }
  return out;
}

/** True when any pixel is noticeably transparent, as item art is around its shape. */
export function hasTransparency(img: Pixels): boolean {
  for (let i = 3; i < img.bgra.length; i += 4) if (img.bgra[i]! < 240) return true;
  return false;
}

/** Draws an image over another at a position, blending by the source alpha. */
export function blit(dst: Pixels, src: Pixels, x0: number, y0: number): void {
  for (let y = 0; y < src.height; y++) {
    const dy = y + y0;
    if (dy < 0 || dy >= dst.height) continue;
    for (let x = 0; x < src.width; x++) {
      const dx = x + x0;
      if (dx < 0 || dx >= dst.width) continue;
      const s = (y * src.width + x) * 4;
      const d = (dy * dst.width + dx) * 4;
      const a = src.bgra[s + 3]! / 255;
      for (let c = 0; c < 3; c++)
        dst.bgra[d + c] = Math.round(src.bgra[s + c]! * a + dst.bgra[d + c]! * (1 - a));
      dst.bgra[d + 3] = 255;
    }
  }
}
