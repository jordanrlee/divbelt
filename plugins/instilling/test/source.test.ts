import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { HttpClient } from '@divbelt/net';
import { buildSnapshot, REPOE_FILES, RepoeSource, snapshotFile, type SnapshotFile } from '../src/main/source';
import type { GameSnapshot } from '../src/shared/types';
import { files, fixtureSnapshot } from './helpers';

const BASE = 'https://repoe.test/';

function fakeHttp(fail = false) {
  const byPath: Record<string, unknown> = {
    [REPOE_FILES.bases]: files().bases,
    [REPOE_FILES.tree]: files().tree,
    [REPOE_FILES.passiveText]: files().passiveText,
    [REPOE_FILES.statText]: files().statText,
  };
  const getJson = vi.fn(async (url: string) => {
    if (fail) throw new Error('offline');
    return { data: byPath[url.slice(BASE.length)], status: 200, etag: null, notModified: false };
  });
  return { http: { getJson } as unknown as HttpClient, getJson };
}

function memFile(start: GameSnapshot | null = null): SnapshotFile & { saved: GameSnapshot | null } {
  const f = {
    saved: start,
    read: async () => f.saved,
    write: async (s: GameSnapshot) => {
      f.saved = s;
    },
  };
  return f;
}

describe('buildSnapshot', () => {
  it('builds emotions and notables and refuses data without them', () => {
    const s = fixtureSnapshot('1.2', 5);
    expect(s.version).toBe('1.2');
    expect(s.builtAt).toBe(5);
    expect(s.emotions).toHaveLength(13);
    expect(s.notables).toHaveLength(6);
    expect(() => buildSnapshot({ ...files(), bases: {} }, null, 0)).toThrow(/no instilling emotions/);
    expect(() => buildSnapshot({ ...files(), tree: { passives: {}, groups: {} } }, null, 0)).toThrow(
      /no notable/,
    );
  });
});

describe('RepoeSource', () => {
  it('downloads the four files once and serves the cache for the same version', async () => {
    const { http, getJson } = fakeHttp();
    const file = memFile();
    const src = new RepoeSource(http, file, () => 10, BASE);
    const first = await src.load({ version: '1' });
    expect(getJson).toHaveBeenCalledTimes(4);
    expect(file.saved).toEqual(first);
    await src.load({ version: '1' });
    expect(getJson).toHaveBeenCalledTimes(4);
    await src.load({ version: '2' });
    expect(getJson).toHaveBeenCalledTimes(8);
    await src.load({ version: '2', refresh: true });
    expect(getJson).toHaveBeenCalledTimes(12);
  });

  it('uses the age of the cache when the version is not known', async () => {
    const { http, getJson } = fakeHttp();
    let now = 1_000;
    const src = new RepoeSource(http, memFile(fixtureSnapshot(null, 1_000)), () => now, BASE);
    await src.load({ version: null });
    expect(getJson).not.toHaveBeenCalled();
    now += 25 * 60 * 60 * 1000;
    await src.load({ version: null });
    expect(getJson).toHaveBeenCalledTimes(4);
  });

  it('falls back to the cache when the download fails, and fails without one', async () => {
    const cached = fixtureSnapshot('1');
    const { http } = fakeHttp(true);
    expect(await new RepoeSource(http, memFile(cached), () => 0, BASE).load({ version: '2' })).toBe(cached);
    await expect(new RepoeSource(http, memFile(), () => 0, BASE).load({ version: '2' })).rejects.toThrow(
      'offline',
    );
  });

  it('shares one download between parallel loads', async () => {
    const { http, getJson } = fakeHttp();
    const src = new RepoeSource(http, memFile(), () => 0, BASE);
    await Promise.all([src.load({ version: '1' }), src.load({ version: '1' })]);
    expect(getJson).toHaveBeenCalledTimes(4);
  });
});

describe('snapshotFile', () => {
  it('writes and reads the snapshot and treats a broken file as missing', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'divbelt-instilling-'));
    const f = snapshotFile(join(dir, 'sub', 'game.json'));
    expect(await f.read()).toBeNull();
    const s = fixtureSnapshot();
    await f.write(s);
    expect(await f.read()).toEqual(s);
    writeFileSync(join(dir, 'sub', 'game.json'), '{broken');
    expect(await f.read()).toBeNull();
  });
});
