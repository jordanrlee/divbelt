import { describe, expect, it } from 'vitest';
import {
  addHighlight,
  dropExpired,
  MAX_TTL_MS,
  parseRequest,
  testPattern,
  toHighlight,
} from '../src/shared/highlight';
import type { Highlight } from '../src/shared/types';

describe('parseRequest', () => {
  it('accepts cells of a grid tab and keeps spans', () => {
    const r = parseRequest({
      tab: 'normal',
      targets: [
        { x: 0, y: 0 },
        { x: 10, y: 10, w: 2, h: 2 },
      ],
      tone: 'good',
      source: ' finder ',
      ttlMs: 5000,
    });
    expect(r).toEqual({
      ok: true,
      request: {
        tab: 'normal',
        targets: [
          { x: 0, y: 0 },
          { x: 10, y: 10, w: 2, h: 2 },
        ],
        tone: 'good',
        source: 'finder',
        ttlMs: 5000,
      },
    });
  });

  it('drops cells outside the grid and fails when none are left', () => {
    const r = parseRequest({
      tab: 'normal',
      targets: [
        { x: 12, y: 0 },
        { x: 11, y: 11, w: 2 },
        { x: 1.5, y: 0 },
        { x: 3, y: 4 },
      ],
    });
    expect(r.ok && r.request.targets).toEqual([{ x: 3, y: 4 }]);
    expect(parseRequest({ tab: 'normal', targets: [{ x: 12, y: 0 }] })).toEqual({
      ok: false,
      error: 'no target fits the tab',
    });
    expect(parseRequest({ tab: 'quad', targets: [{ x: 23, y: 23 }] }).ok).toBe(true);
  });

  it('takes slots only on special tabs and cells only on grid tabs', () => {
    expect(parseRequest({ tab: 'currency', targets: [{ slot: 3 }, { x: 1, y: 1 }] })).toMatchObject({
      ok: true,
      request: { targets: [{ slot: 3 }] },
    });
    expect(parseRequest({ tab: 'normal', targets: [{ slot: 3 }] }).ok).toBe(false);
    expect(parseRequest({ tab: 'currency', targets: [{ slot: -1 }] }).ok).toBe(false);
  });

  it('refuses bad shapes and ignores bad options', () => {
    expect(parseRequest(null)).toEqual({ ok: false, error: 'not an object' });
    expect(parseRequest({ tab: 'nope', targets: [] })).toEqual({ ok: false, error: 'unknown tab type' });
    expect(parseRequest({ tab: 'normal', targets: 'x' })).toEqual({
      ok: false,
      error: 'targets must be a list',
    });
    const r = parseRequest({
      tab: 'normal',
      targets: [{ x: 0, y: 0 }],
      tone: 'pink',
      ttlMs: -1,
      source: '  ',
    });
    expect(r).toEqual({ ok: true, request: { tab: 'normal', targets: [{ x: 0, y: 0 }] } });
    const long = parseRequest({ tab: 'normal', targets: [{ x: 0, y: 0 }], ttlMs: 1e12 });
    expect(long.ok && long.request.ttlMs).toBe(MAX_TTL_MS);
  });
});

describe('highlight list', () => {
  const req = { tab: 'normal' as const, targets: [{ x: 1, y: 1 }] };

  it('uses the default time and tone, and 0 never expires', () => {
    expect(toHighlight(req, 1000, 30_000)).toEqual({
      source: 'default',
      tab: 'normal',
      targets: [{ x: 1, y: 1 }],
      tone: 'accent',
      expiresAt: 31_000,
    });
    expect(toHighlight({ ...req, ttlMs: 0 }, 1000, 30_000).expiresAt).toBeNull();
    expect(toHighlight(req, 1000, 0).expiresAt).toBeNull();
  });

  it('replaces the highlight of the same source and drops expired ones', () => {
    const a: Highlight = { ...toHighlight({ ...req, source: 'a' }, 0, 100) };
    const b: Highlight = { ...toHighlight({ ...req, source: 'b' }, 0, 0) };
    const a2: Highlight = { ...toHighlight({ ...req, source: 'a', tone: 'crit' }, 50, 100) };
    const list = addHighlight(addHighlight(addHighlight([], a), b), a2);
    expect(list.map((h) => [h.source, h.tone])).toEqual([
      ['b', 'accent'],
      ['a', 'crit'],
    ]);
    expect(dropExpired(list, 150).map((h) => h.source)).toEqual(['b']);
  });
});

describe('testPattern', () => {
  it('lights the corners and the middle of grid tabs', () => {
    expect(testPattern('normal', [])).toEqual([
      { x: 0, y: 0 },
      { x: 11, y: 0 },
      { x: 0, y: 11 },
      { x: 11, y: 11 },
      { x: 5, y: 5, w: 2, h: 2 },
    ]);
    expect(testPattern('quad', []).at(-1)).toEqual({ x: 11, y: 11, w: 2, h: 2 });
  });

  it('lights the first and last slot of a special tab', () => {
    const s = { x: 0, y: 0, width: 0.1, height: 0.1 };
    expect(testPattern('essence', [])).toEqual([]);
    expect(testPattern('essence', [s])).toEqual([{ slot: 0 }]);
    expect(testPattern('essence', [s, s, s])).toEqual([{ slot: 0 }, { slot: 2 }]);
  });
});
