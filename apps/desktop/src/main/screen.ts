import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Rect } from '@divbelt/core';
import type { GameImage, OcrLine } from '@divbelt/plugin-api';

export interface DisplayInfo {
  id: number;
  /** Display position and size in DIP. */
  bounds: Rect;
  scaleFactor: number;
}

/** The physical pixel rectangle of a game region on its display's capture; whole pixels, clipped to the display. */
export function physicalRect(game: Rect, display: DisplayInfo, region?: Rect): Rect {
  const r = region ?? { x: 0, y: 0, width: game.width, height: game.height };
  const sf = display.scaleFactor;
  const x0 = Math.round((game.x - display.bounds.x + r.x) * sf);
  const y0 = Math.round((game.y - display.bounds.y + r.y) * sf);
  const x1 = Math.round((game.x - display.bounds.x + r.x + r.width) * sf);
  const y1 = Math.round((game.y - display.bounds.y + r.y + r.height) * sf);
  const maxW = Math.round(display.bounds.width * sf);
  const maxH = Math.round(display.bounds.height * sf);
  const x = Math.min(Math.max(x0, 0), maxW);
  const y = Math.min(Math.max(y0, 0), maxH);
  return { x, y, width: Math.max(0, Math.min(x1, maxW) - x), height: Math.max(0, Math.min(y1, maxH) - y) };
}

/** A sub-rectangle of a BGRA image, in its pixels, clipped to the image. */
export function cropImage(img: GameImage, r: Rect): GameImage {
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

/** Maps OCR word boxes from an enlarged crop back to the pixels of the source image. */
export function mapOcrLines(lines: OcrLine[], offset: { x: number; y: number }, scale: number): OcrLine[] {
  return lines.map((l) => ({
    text: l.text,
    words: l.words.map((w) => ({
      text: w.text,
      x: offset.x + w.x / scale,
      y: offset.y + w.y / scale,
      width: w.width / scale,
      height: w.height / scale,
    })),
  }));
}

export interface ImageCodec {
  /** PNG bytes of a BGRA image, enlarged by `scale` with smooth filtering. */
  png(img: GameImage, scale: number): Buffer;
}

/** Reads an image with OCR: crops, enlarges, writes a temp PNG per request and maps the boxes back. */
export function createOcr(
  read: (path: string) => Promise<OcrLine[]>,
  codec: ImageCodec,
  dir: string,
): (img: GameImage, opts?: { region?: Rect; scale?: number }) => Promise<OcrLine[]> {
  mkdirSync(dir, { recursive: true });
  // frames a crash left behind go first; one still locked by Windows stays until a later start
  for (const f of readdirSync(dir)) if (/^frame-.*\.png$/.test(f)) removeQuietly(join(dir, f));
  let next = 0;
  let chain: Promise<unknown> = Promise.resolve();
  const one = async (img: GameImage, opts: { region?: Rect; scale?: number }): Promise<OcrLine[]> => {
    const region = opts.region ?? { x: 0, y: 0, width: img.width, height: img.height };
    const part = cropImage(img, region);
    if (!part.width || !part.height) return [];
    const scale = Math.min(Math.max(opts.scale ?? 1, 1), 4);
    // a new file each time: Windows can hold the last file open for a moment after its read
    const path = join(dir, `frame-${process.pid}-${next++}.png`);
    writeFileSync(path, codec.png(part, scale));
    try {
      return mapOcrLines(await read(path), { x: Math.max(0, region.x), y: Math.max(0, region.y) }, scale);
    } finally {
      removeQuietly(path);
    }
  };
  // one request at a time, as the worker reads one image at a time
  return (img, opts = {}) => {
    const job = chain.then(() => one(img, opts));
    chain = job.catch(() => undefined);
    return job;
  };
}

function removeQuietly(path: string): void {
  try {
    rmSync(path, { force: true });
  } catch {
    // still open elsewhere; the next start removes it
  }
}
