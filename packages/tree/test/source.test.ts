import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { HttpClient } from '@divbelt/net';
import { DAY, FORMAT_MESSAGE, OFFLINE_MESSAGE, TreeSource } from '../src/source';
import { TREE_URL } from '../src/tree';
import fixture from './fixtures/tree-witch.json';

const RAW_TEXT = JSON.stringify(fixture);
const tempDir = () => mkdtempSync(join(tmpdir(), 'ek-tree-'));

type Answer = { data: string | null; etag?: string | null; notModified?: boolean } | Error;

/** A fake HTTP client that answers tree downloads from a queue. */
function fakeHttp(...answers: Answer[]) {
  const getText = vi.fn(async (_url: string, _o?: { etag?: string | null }) => {
    const a = answers.length > 1 ? answers.shift()! : answers[0]!;
    if (a instanceof Error) throw a;
    return {
      status: 200,
      data: a.data,
      etag: a.etag ?? null,
      notModified: !!a.notModified,
      headers: new Headers(),
    };
  });
  return { http: { getText } as unknown as HttpClient, getText };
}

const ok = (etag: string | null = '"e1"'): Answer => ({ data: RAW_TEXT, etag });

describe('TreeSource', () => {
  it('downloads the tree, caches it with the fetch date and reuses it for a day', async () => {
    const dir = tempDir();
    let now = 5_000;
    const { http, getText } = fakeHttp(ok());
    const src = new TreeSource(http, dir, () => now);
    const first = await src.load();
    expect(getText).toHaveBeenCalledOnce();
    expect(getText.mock.calls[0]![0]).toBe(TREE_URL);
    expect(first.stale).toBeNull();
    expect(first.fetchedAt).toBe(5_000);
    expect(first.tree.nodes.size).toBe(438);
    expect(first.data).toEqual(fixture);
    expect(JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'))).toMatchObject({
      fetchedAt: 5_000,
      etag: '"e1"',
      version: first.version,
    });
    expect(readFileSync(join(dir, 'data.json'), 'utf8')).toBe(RAW_TEXT);

    // the same source reuses its parsed tree; a new one on the same folder reads the cache
    expect((await src.load()).tree).toBe(first.tree);
    now += DAY - 1;
    const again = await new TreeSource(http, dir, () => now).load();
    expect(getText).toHaveBeenCalledOnce();
    expect(again.version).toBe(first.version);
    expect(again.fetchedAt).toBe(5_000);
  });

  it('checks again after a day and on refresh, with the saved ETag', async () => {
    const dir = tempDir();
    let now = 0;
    const { http, getText } = fakeHttp(ok(), { data: null, notModified: true });
    const src = new TreeSource(http, dir, () => now);
    await src.load();
    now = DAY + 1;
    const second = await src.load();
    expect(getText).toHaveBeenCalledTimes(2);
    expect(getText.mock.calls[1]![1]?.etag).toBe('"e1"');
    expect(second.stale).toBeNull();
    // not modified keeps the first fetch date but counts as a check
    expect(second.fetchedAt).toBe(0);
    await src.load();
    expect(getText).toHaveBeenCalledTimes(2);
    await src.load({ refresh: true });
    expect(getText).toHaveBeenCalledTimes(3);
  });

  it('falls back to the cache when offline, and fails clearly without one', async () => {
    const dir = tempDir();
    await new TreeSource(fakeHttp(ok()).http, dir, () => 0).load();
    const offline = fakeHttp(new Error('ENOTFOUND'));
    const res = await new TreeSource(offline.http, dir, () => DAY * 2).load();
    expect(res.stale).toBe('offline');
    expect(res.tree.nodes.size).toBe(438);
    await expect(new TreeSource(offline.http, tempDir(), () => 0).load()).rejects.toThrow(OFFLINE_MESSAGE);
  });

  it('keeps the cache when new data is unreadable, and fails clearly without one', async () => {
    const dir = tempDir();
    await new TreeSource(fakeHttp(ok()).http, dir, () => 0).load();
    const bad = fakeHttp({ data: '{"nodes": {}, "edges": []}' });
    const res = await new TreeSource(bad.http, dir, () => 0).load({ refresh: true });
    expect(res.stale).toBe('format');
    expect(readFileSync(join(dir, 'data.json'), 'utf8')).toBe(RAW_TEXT);
    await expect(
      new TreeSource(fakeHttp({ data: 'not json' }).http, tempDir(), () => 0).load(),
    ).rejects.toThrow(FORMAT_MESSAGE);
  });

  it('treats a broken cache as missing and shares one download between parallel loads', async () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'meta.json'), '{broken');
    const { http, getText } = fakeHttp(ok());
    const src = new TreeSource(http, dir, () => 0);
    const [a, b] = await Promise.all([src.load(), src.load()]);
    expect(getText).toHaveBeenCalledOnce();
    expect(a.version).toBe(b.version);
  });
});
