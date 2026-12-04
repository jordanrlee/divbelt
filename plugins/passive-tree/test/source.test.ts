import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { HttpClient } from '@divbelt/net';
import type { PassiveTreeApi } from '@divbelt/plugin-api';
import { parseTree } from '@divbelt/tree';
import { compactSource, parseFrames, SPRITE_URLS, SpriteSource } from '../src/main/source';
import { raw } from './helpers';

const tempDir = () => mkdtempSync(join(tmpdir(), 'ek-tree-'));

describe('SpriteSource', () => {
  const frames = { frames: { 'notableActive:Art/a.png': { frame: { x: 1, y: 2, w: 49, h: 49 } }, bad: {} } };

  it('reads the frame table', () => {
    expect(parseFrames(frames)).toEqual({ 'notableActive:Art/a.png': [1, 2, 49, 49] });
    expect(parseFrames(null)).toEqual({});
  });

  it('downloads the sheet once per tree version and keeps it offline', async () => {
    const dir = tempDir();
    const getJson = vi.fn(async () => ({ data: frames }));
    const http = { getJson } as unknown as HttpClient;
    const bytes = vi.fn(async () => new Uint8Array([1, 2, 3]));
    const first = await new SpriteSource(http, dir, bytes).load('v1');
    expect(getJson).toHaveBeenCalledWith(SPRITE_URLS.frames);
    expect(bytes).toHaveBeenCalledWith(SPRITE_URLS.image);
    expect(first).toMatchObject({ version: 'v1', image: 'data:image/webp;base64,AQID' });
    expect(existsSync(join(dir, 'skills.webp'))).toBe(true);

    const again = await new SpriteSource(http, dir, bytes).load('v1');
    expect(again?.frames).toEqual(first?.frames);
    expect(bytes).toHaveBeenCalledOnce();

    const failing = vi.fn(async () => {
      throw new Error('offline');
    });
    const older = await new SpriteSource(http, dir, failing).load('v2');
    expect(older?.version).toBe('v1');
    expect(await new SpriteSource(http, tempDir(), failing).load('v2')).toBeNull();
  });
});

describe('compactSource', () => {
  it('compacts the shared tree once per data version and passes the stale reason on', async () => {
    const data = raw();
    let version = 'v1';
    const load = vi.fn(async () => ({ data, tree: parseTree(data), version, fetchedAt: 7, stale: null }));
    const src = compactSource({ load } as unknown as PassiveTreeApi);
    const a = await src.load();
    expect(a.tree).toMatchObject({ version: 'v1', fetchedAt: 7 });
    expect(a.tree.nodes).toHaveLength(438);
    expect((await src.load({ refresh: true })).tree).toBe(a.tree);
    expect(load).toHaveBeenLastCalledWith({ refresh: true });
    version = 'v2';
    expect((await src.load()).tree.version).toBe('v2');
  });
});
