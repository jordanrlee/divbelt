import { describe, expect, it } from 'vitest';
import { bestPerRoute, pickReference, routeOf, sharedPrefix, splitDeltas } from '../src/shared/compare';
import { csvField, exportName, runsToCsv, runsToJson } from '../src/shared/export';
import type { RunRecord, Split } from '../src/shared/types';

const zone = (name: string, areaId: string | null, elapsed: number): Split => ({
  name,
  areaId,
  kind: 'zone',
  elapsed,
  at: 1_700_000_000_000 + elapsed,
});

const run = (id: string, splits: Split[], over: Partial<RunRecord> = {}): RunRecord => ({
  id,
  startedAt: Date.UTC(2026, 10, 28, 12, 0, 0),
  endedAt: Date.UTC(2026, 10, 28, 13, 0, 0),
  totalMs: splits.at(-1)?.elapsed ?? 0,
  paused: false,
  marked: false,
  route: routeOf(splits),
  splits,
  ...over,
});

const A = [
  zone('Clearfell', 'G1_2', 1_000),
  zone('The Grelwood', 'G1_4', 3_000),
  zone('The Red Vale', 'G1_5', 6_000),
];

describe('routeOf', () => {
  it('keys the zone splits in order and skips other splits', () => {
    const manual: Split = { name: 'Split 1', areaId: null, kind: 'manual', elapsed: 2_000, at: 0 };
    expect(routeOf([A[0]!, manual, zone('Mud Burrow', null, 2_500), A[1]!])).toBe(
      'G1_2>name:mud burrow>G1_4',
    );
    expect(routeOf([])).toBe('');
  });
});

describe('bestPerRoute', () => {
  const summary = (
    id: string,
    route: string,
    totalMs: number,
    over: { paused?: boolean; marked?: boolean } = {},
  ) => ({
    id,
    route,
    totalMs,
    startedAt: 0,
    endedAt: totalMs,
    paused: over.paused ?? false,
    marked: over.marked ?? false,
    splitCount: 1,
  });

  it('picks the fastest run per route and leaves paused runs out', () => {
    const best = bestPerRoute([
      summary('a', 'r1', 5_000),
      summary('b', 'r1', 4_000),
      summary('c', 'r1', 1_000, { paused: true }),
      summary('d', 'r2', 9_000),
      summary('e', 'r3', 2_000, { paused: true }),
    ]);
    expect(Object.fromEntries(best)).toEqual({ r1: 'b', r2: 'd' });
  });

  it('prefers the run the user marked, even a slower or paused one', () => {
    const best = bestPerRoute([
      summary('a', 'r1', 4_000),
      summary('b', 'r1', 9_000, { marked: true, paused: true }),
    ]);
    expect(best.get('r1')).toBe('b');
  });
});

describe('pickReference and splitDeltas', () => {
  const fast = run('fast', A);
  const other = run('other', [zone('Clearfell', 'G1_2', 900), zone('The Grim Tangle', 'G1_6', 2_000)]);

  it('picks the best that shares the most leading zones', () => {
    expect(sharedPrefix(A, other.splits)).toBe(1);
    expect(
      pickReference([zone('Clearfell', 'G1_2', 1), zone('The Grelwood', 'G1_4', 2)], [other, fast])?.id,
    ).toBe('fast');
    expect(
      pickReference([zone('Clearfell', 'G1_2', 1), zone('The Grim Tangle', 'G1_6', 2)], [fast, other])?.id,
    ).toBe('other');
    expect(pickReference([], [fast, other])?.id).toBe('other');
    expect(pickReference(A, [])).toBeNull();
  });

  it('gives each split its difference to the same split of the reference', () => {
    const now = [
      zone('Clearfell', 'G1_2', 1_500),
      zone('The Grim Tangle', 'G1_6', 2_000),
      zone('The Grelwood', 'G1_4', 2_500),
    ];
    expect(splitDeltas(now, fast)).toEqual([500, null, -500]);
    expect(splitDeltas(now, null)).toEqual([null, null, null]);
    const manual: Split = { name: 'Split 1', areaId: null, kind: 'manual', elapsed: 800, at: 0 };
    const ref = run('m', [{ ...manual, elapsed: 1_000 }]);
    expect(splitDeltas([manual], ref)).toEqual([-200]);
  });
});

describe('export', () => {
  const r = run('run-1', [zone('Clearfell', 'G1_2', 61_230), zone('Ogham, "Village"', null, 3_723_450)], {
    paused: true,
  });
  const empty = run('run-2', []);

  it('writes JSON with times in milliseconds and as text', () => {
    const doc = JSON.parse(runsToJson([r, empty], new Set(['run-2'])));
    expect(doc.format).toBe('divbelt-speedrun');
    expect(doc.version).toBe(1);
    expect(doc.runs).toHaveLength(2);
    expect(doc.runs[0]).toMatchObject({
      id: 'run-1',
      startedAt: '2026-11-28T12:00:00.000Z',
      totalMs: 3_723_450,
      total: '1:02:03.45',
      paused: true,
      personalBest: false,
    });
    expect(doc.runs[0].splits[0]).toEqual({
      name: 'Clearfell',
      areaId: 'G1_2',
      kind: 'zone',
      elapsedMs: 61_230,
      time: '0:01:01.23',
      at: new Date(1_700_000_000_000 + 61_230).toISOString(),
    });
    expect(doc.runs[1]).toMatchObject({ personalBest: true, splits: [] });
  });

  it('writes CSV with one row per split and quotes where needed', () => {
    const lines = runsToCsv([r, empty], new Set()).split('\r\n');
    expect(lines[0]).toBe(
      'run,started,total_ms,total,paused,personal_best,split,name,area_id,kind,elapsed_ms,time',
    );
    expect(lines[1]).toBe(
      'run-1,2026-11-28T12:00:00.000Z,3723450,1:02:03.45,true,false,1,Clearfell,G1_2,zone,61230,0:01:01.23',
    );
    expect(lines[2]).toBe(
      'run-1,2026-11-28T12:00:00.000Z,3723450,1:02:03.45,true,false,2,"Ogham, ""Village""",,zone,3723450,1:02:03.45',
    );
    expect(lines[3]).toBe('run-2,2026-11-28T12:00:00.000Z,0,0:00:00.00,false,false,,,,,,');
    expect(lines[4]).toBe('');
  });

  it('quotes fields and names files', () => {
    expect(csvField('a\nb')).toBe('"a\nb"');
    expect(csvField(null)).toBe('');
    expect(exportName(r, 'csv')).toBe('speedrun-2026-11-28-12-00-00.csv');
    expect(exportName(null, 'json')).toBe('speedrun-all.json');
  });
});
