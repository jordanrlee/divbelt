import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { HttpClient } from '@divbelt/net';
import { catalogFile, REPOE_FILES, RepoeAugmentSource, type CatalogFile } from '../src/main/source';
import type { Catalog } from '../src/shared/types';
import { files, fixtureCatalog } from './helpers';

const BASE = 'https://repoe.test/';

function fakeHttp(fail = false) {
  const byPath: Record<string, unknown> = {
    [REPOE_FILES.augments]: files().augments,
    [REPOE_FILES.bases]: files().bases,
  };
  const getJson = vi.fn(async (url: string) => {
    if (fail) throw new Error('offline');
    return { data: byPath[url.slice(BASE.length)], status: 200, etag: null, notModified: false };
  });
  return { http: { getJson } as unknown as HttpClient, getJson };
}

function memFile(start: Catalog | null = null): CatalogFile & { saved: Catalog | null } {
  const f = {
    saved: start,
    read: async () => f.saved,
    write: async (c: Catalog) => {
      f.saved = c;
    },
  };
  return f;
}

describe('RepoeAugmentSource', () => {
  it('downloads both files once and serves the cache for the same version', async () => {
    const { http, getJson } = fakeHttp();
    const file = memFile();
    const src = new RepoeAugmentSource(http, file, () => 10, BASE);
    const first = await src.load({ version: '1' });
    expect(getJson).toHaveBeenCalledTimes(2);
    expect(getJson.mock.calls.map((c) => c[0])).toEqual([
      `${BASE}augments.min.json`,
      `${BASE}base_items.min.json`,
    ]);
    expect(first.augments).toHaveLength(16);
    expect(file.saved).toEqual(first);
    await src.load({ version: '1' });
    expect(getJson).toHaveBeenCalledTimes(2);
    await src.load({ version: '2' });
    expect(getJson).toHaveBeenCalledTimes(4);
    await src.load({ version: '2', refresh: true });
    expect(getJson).toHaveBeenCalledTimes(6);
  });

  it('uses the age of the cache when the version is not known', async () => {
    const { http, getJson } = fakeHttp();
    let now = 1_000;
    const src = new RepoeAugmentSource(http, memFile(fixtureCatalog(null, 1_000)), () => now, BASE);
    await src.load({ version: null });
    expect(getJson).not.toHaveBeenCalled();
    now += 25 * 60 * 60 * 1000;
    await src.load({ version: null });
    expect(getJson).toHaveBeenCalledTimes(2);
  });

  it('falls back to the cache when the download fails, and fails without one', async () => {
    const cached = fixtureCatalog('1');
    const { http } = fakeHttp(true);
    expect(await new RepoeAugmentSource(http, memFile(cached), () => 0, BASE).load({ version: '2' })).toBe(
      cached,
    );
    await expect(
      new RepoeAugmentSource(http, memFile(), () => 0, BASE).load({ version: '2' }),
    ).rejects.toThrow('offline');
  });

  it('shares one download between parallel loads', async () => {
    const { http, getJson } = fakeHttp();
    const src = new RepoeAugmentSource(http, memFile(), () => 0, BASE);
    await Promise.all([src.load({ version: '1' }), src.load({ version: '1' })]);
    expect(getJson).toHaveBeenCalledTimes(2);
  });
});

describe('catalogFile', () => {
  it('writes and reads the catalog and treats a broken or older file as missing', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'divbelt-augments-'));
    const path = join(dir, 'sub', 'catalog.json');
    const f = catalogFile(path);
    expect(await f.read()).toBeNull();
    const c = fixtureCatalog();
    await f.write(c);
    expect(await f.read()).toEqual(c);
    writeFileSync(path, JSON.stringify({ ...c, schema: 0 }));
    expect(await f.read()).toBeNull();
    writeFileSync(path, '{broken');
    expect(await f.read()).toBeNull();
  });
});
