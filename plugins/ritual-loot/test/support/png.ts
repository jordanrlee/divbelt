import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import type { Pixels } from '../../src/shared/image';

/** Reads an 8-bit, non-interlaced PNG into BGRA pixels; enough for icon and screenshot fixtures. */
export function decodePng(buf: Uint8Array): Pixels {
  const b = Buffer.from(buf);
  let p = 8;
  let width = 0;
  let height = 0;
  let type = 0;
  let palette: Buffer | null = null;
  let trns: Buffer | null = null;
  const idat: Buffer[] = [];
  while (p < b.length) {
    const len = b.readUInt32BE(p);
    const tag = b.toString('ascii', p + 4, p + 8);
    const d = b.subarray(p + 8, p + 8 + len);
    if (tag === 'IHDR') {
      width = d.readUInt32BE(0);
      height = d.readUInt32BE(4);
      type = d[9]!;
      if (d[8] !== 8 || d[12] !== 0) throw new Error('only 8-bit, non-interlaced PNG files are supported');
    } else if (tag === 'PLTE') palette = d;
    else if (tag === 'tRNS') trns = d;
    else if (tag === 'IDAT') idat.push(d);
    p += 12 + len;
  }
  const ch = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[type];
  if (!ch) throw new Error(`unsupported PNG color type ${type}`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * ch;
  const out = new Uint8Array(width * height * 4);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    const cur = Uint8Array.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch]! : 0;
      const up = prev[i]!;
      const c = i >= ch ? prev[i - ch]! : 0;
      let v = cur[i]!;
      if (filter === 1) v += a;
      else if (filter === 2) v += up;
      else if (filter === 3) v += (a + up) >> 1;
      else if (filter === 4) {
        const q = a + up - c;
        const pa = Math.abs(q - a);
        const pb = Math.abs(q - up);
        const pc = Math.abs(q - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c;
      }
      cur[i] = v & 255;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const s = x * ch;
      let r: number;
      let g: number;
      let bl: number;
      let al = 255;
      if (type === 6 || type === 2) {
        [r, g, bl] = [cur[s]!, cur[s + 1]!, cur[s + 2]!];
        if (type === 6) al = cur[s + 3]!;
      } else if (type === 3) {
        const k = cur[s]!;
        [r, g, bl] = [palette![k * 3]!, palette![k * 3 + 1]!, palette![k * 3 + 2]!];
        if (trns && k < trns.length) al = trns[k]!;
      } else {
        r = g = bl = cur[s]!;
        if (type === 4) al = cur[s + 1]!;
      }
      out[o] = bl;
      out[o + 1] = g;
      out[o + 2] = r;
      out[o + 3] = al;
    }
    prev = cur;
  }
  return { width, height, bgra: out };
}

export const readPng = (path: string): Pixels => decodePng(readFileSync(path));
