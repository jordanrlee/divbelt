import { EventEmitter } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import type { GameImage, OcrLine } from '@divbelt/plugin-api';
import { OcrWorker } from '../src/main/ocr';
import { createOcr, cropImage, mapOcrLines, physicalRect } from '../src/main/screen';

const log = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };

/** A 4x3 image whose pixel at (x, y) has blue = x and green = y. */
const grid = (): GameImage => {
  const bgra = new Uint8Array(4 * 3 * 4);
  for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) bgra.set([x, y, 0, 255], (y * 4 + x) * 4);
  return { width: 4, height: 3, bgra, scale: 1 };
};

describe('screen capture math', () => {
  const display = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1.25 };

  it('turns a game region in window units into physical pixels of the display', () => {
    const game = { x: 100, y: 40, width: 1280, height: 720 };
    expect(physicalRect(game, display)).toEqual({ x: 125, y: 50, width: 1600, height: 900 });
    expect(physicalRect(game, display, { x: 10, y: 20, width: 100, height: 50 })).toEqual({
      x: 138,
      y: 75,
      width: 125,
      // edges round on their own, (40 + 20 + 50) * 1.25 = 137.5 -> 138, so 138 - 75 = 63
      height: 63,
    });
  });

  it('clips a game window that hangs off the display', () => {
    const game = { x: -50, y: 1000, width: 400, height: 300 };
    expect(physicalRect(game, display)).toEqual({ x: 0, y: 1250, width: 438, height: 100 });
  });

  it('measures from the display origin on a second monitor', () => {
    const right = { id: 2, bounds: { x: 1920, y: 0, width: 2560, height: 1440 }, scaleFactor: 1 };
    expect(physicalRect({ x: 2000, y: 10, width: 800, height: 600 }, right)).toEqual({
      x: 80,
      y: 10,
      width: 800,
      height: 600,
    });
  });

  it('crops whole rows and columns and clips to the image', () => {
    const c = cropImage(grid(), { x: 1, y: 1, width: 2, height: 5 });
    expect([c.width, c.height]).toEqual([2, 2]);
    expect(Array.from(c.bgra.subarray(0, 4))).toEqual([1, 1, 0, 255]);
    expect(Array.from(c.bgra.subarray(12, 16))).toEqual([2, 2, 0, 255]);
  });

  it('maps word boxes from an enlarged crop back to the source pixels', () => {
    const lines: OcrLine[] = [{ text: 'Hi', words: [{ text: 'Hi', x: 20, y: 10, width: 40, height: 16 }] }];
    expect(mapOcrLines(lines, { x: 100, y: 50 }, 2)[0]!.words[0]).toEqual({
      text: 'Hi',
      x: 110,
      y: 55,
      width: 20,
      height: 8,
    });
  });

  it('reads one request at a time, so the shared temp file is never overwritten mid-read', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'divbelt-ocr-'));
    const seen: string[] = [];
    let release: () => void = () => {};
    const read = vi.fn(async (path: string) => {
      seen.push(readFileSync(path, 'utf8'));
      if (seen.length === 1) await new Promise<void>((r) => (release = r));
      return [];
    });
    const codec = { png: (img: GameImage) => Buffer.from(`w${img.width}`) };
    const ocr = createOcr(read, codec, dir);
    const a = ocr(grid(), { region: { x: 0, y: 0, width: 1, height: 1 } });
    const b = ocr(grid(), { region: { x: 0, y: 0, width: 3, height: 1 } });
    await new Promise((r) => setTimeout(r, 10));
    expect(read).toHaveBeenCalledTimes(1);
    release();
    await Promise.all([a, b]);
    expect(seen).toEqual(['w1', 'w3']);
  });

  it('writes a new temp file for each request and removes it after the read', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'divbelt-ocr-'));
    writeFileSync(join(dir, 'frame-1-1.png'), 'left by a crash');
    const paths: string[] = [];
    const read = vi.fn(async (path: string) => {
      paths.push(path);
      expect(existsSync(path)).toBe(true);
      return [];
    });
    const ocr = createOcr(read, { png: () => Buffer.from('png') }, dir);
    expect(readdirSync(dir)).toEqual([]);
    await ocr(grid());
    await ocr(grid());
    expect(new Set(paths).size).toBe(2);
    expect(readdirSync(dir)).toEqual([]);
  });

  it('removes the temp file when the read fails', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'divbelt-ocr-'));
    const ocr = createOcr(
      async () => Promise.reject(new Error('boom')),
      { png: () => Buffer.from('png') },
      dir,
    );
    await expect(ocr(grid())).rejects.toThrow('boom');
    expect(readdirSync(dir)).toEqual([]);
  });

  it('reads nothing for an empty region', async () => {
    const read = vi.fn();
    const ocr = createOcr(read, { png: () => Buffer.alloc(0) }, tmpdir());
    expect(await ocr(grid(), { region: { x: 9, y: 9, width: 2, height: 2 } })).toEqual([]);
    expect(read).not.toHaveBeenCalled();
  });
});

/** A stand-in OCR worker process that answers each request line with `reply`. */
function fakeProcess(reply: (req: { id: number; path: string }) => object | null, ready = true) {
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  const proc = Object.assign(new EventEmitter(), { stdin, stdout, stderr, kill: vi.fn() });
  setTimeout(() => stdout.write(`${JSON.stringify({ ready })}\n`), 0);
  stdin.on('data', (d: Buffer) => {
    for (const line of d.toString().split('\n').filter(Boolean)) {
      const r = reply(JSON.parse(line) as { id: number; path: string });
      if (r) stdout.write(`${JSON.stringify(r)}\n`);
    }
  });
  return proc as unknown as ChildProcessWithoutNullStreams & { kill: ReturnType<typeof vi.fn> };
}

describe('OCR worker', () => {
  const line = { text: 'Divine Orb', words: [{ text: 'Divine', x: 1, y: 2, width: 3, height: 4 }] };

  it('starts once and answers requests by id', async () => {
    const spawn = vi.fn(() => fakeProcess((q) => ({ id: q.id, lines: [{ ...line, text: q.path }] })));
    const w = new OcrWorker(log, spawn);
    expect((await w.read('a.png'))[0]!.text).toBe('a.png');
    expect((await w.read('b.png'))[0]!.text).toBe('b.png');
    expect(spawn).toHaveBeenCalledTimes(1);
  });

  it('reports an engine error for one request and keeps working', async () => {
    const w = new OcrWorker(log, () =>
      fakeProcess((q) => (q.path === 'bad' ? { id: q.id, error: 'decode' } : { id: q.id, lines: [line] })),
    );
    await expect(w.read('bad')).rejects.toThrow('OCR failed: decode');
    expect(await w.read('good')).toHaveLength(1);
  });

  it('says so when Windows has no OCR engine', async () => {
    const w = new OcrWorker(log, () => fakeProcess(() => null, false));
    await expect(w.read('x')).rejects.toThrow('Windows OCR is not available.');
  });

  it('replaces a worker that hangs and starts a new one for the next request', async () => {
    let n = 0;
    const procs: Array<ReturnType<typeof fakeProcess>> = [];
    const spawn = () => {
      const first = n++ === 0;
      const p = fakeProcess((q) => (first ? null : { id: q.id, lines: [line] }));
      procs.push(p);
      return p;
    };
    const w = new OcrWorker(log, spawn, 50);
    await expect(w.read('slow')).rejects.toThrow('OCR took too long.');
    expect(procs[0]!.kill).toHaveBeenCalled();
    expect(await w.read('next')).toHaveLength(1);
    expect(procs).toHaveLength(2);
  });

  it('fails waiting requests when the worker exits and restarts on the next one', async () => {
    let n = 0;
    const procs: Array<ReturnType<typeof fakeProcess>> = [];
    const spawn = () => {
      const first = n++ === 0;
      const p = fakeProcess((q) => (first ? null : { id: q.id, lines: [line] }));
      procs.push(p);
      return p;
    };
    const w = new OcrWorker(log, spawn);
    const pending = w.read('a');
    await new Promise((r) => setTimeout(r, 10));
    procs[0]!.emit('exit', 1);
    await expect(pending).rejects.toThrow('The OCR worker stopped.');
    expect(await w.read('b')).toHaveLength(1);
  });
});
