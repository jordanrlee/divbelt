import { describe, expect, it } from 'vitest';
import { costOf } from '../src/shared/cost';
import { allTags, parseTags, queryLibrary } from '../src/shared/library';
import { clampStep, moveStep, progressText } from '../src/shared/replay';
import type { Craft } from '../src/shared/types';
import { good } from './fixtures';

const craft = (id: number, over: Partial<Craft>): Craft => ({ ...good(), id, example: false, ...over });

describe('cost', () => {
  it('sums known prices and lists the missing ones', () => {
    const prices: Record<string, number> = { 'Exalted Orb': 0.01, 'Regal Orb': 0.005 };
    const r = costOf(
      [
        { name: 'Exalted Orb', count: 3 },
        { name: 'Regal Orb', count: 2 },
        { name: 'Mystery Shard', count: 4 },
      ],
      (n) => prices[n] ?? null,
    );
    expect(r.total).toBeCloseTo(0.04);
    expect(r.missing).toEqual(['Mystery Shard']);
    expect(r.lines.map((l) => l.value)).toEqual([0.03, 0.01, null]);
  });

  it('treats a broken price as missing', () => {
    expect(costOf([{ name: 'A', count: 1 }], () => Number.NaN)).toEqual({
      lines: [{ name: 'A', count: 1, value: null }],
      total: 0,
      missing: ['A'],
    });
  });
});

describe('library query', () => {
  const list = [
    craft(1, { title: 'Ring', tags: ['ring', 'budget'], rating: 3, updated: '2026-01-01T00:00:00.000Z' }),
    craft(2, {
      title: 'Amulet',
      author: 'Kay',
      tags: ['amulet'],
      rating: null,
      updated: '2026-03-01T00:00:00.000Z',
      steps: [...good().steps, ...good().steps],
    }),
    craft(3, {
      title: 'Belt',
      tags: ['budget'],
      rating: 5,
      updated: '2026-02-01T00:00:00.000Z',
      target: { base: 'Heavy Belt', itemLevel: 60, mods: ['+#% to Chaos Resistance'] },
    }),
  ];
  const ids = (q: Partial<Parameters<typeof queryLibrary>[1]>) =>
    queryLibrary(list, { search: '', tag: '', sort: 'updated', ...q }).map((c) => c.id);

  it('sorts four ways', () => {
    expect(ids({})).toEqual([2, 3, 1]);
    expect(ids({ sort: 'title' })).toEqual([2, 3, 1]);
    expect(ids({ sort: 'rating' })).toEqual([3, 1, 2]);
    expect(ids({ sort: 'steps' })).toEqual([3, 1, 2]);
  });

  it('searches every word in title, author, base, mods and tags', () => {
    expect(ids({ search: 'kay' })).toEqual([2]);
    expect(ids({ search: 'heavy chaos' })).toEqual([3]);
    expect(ids({ search: 'BUDGET' })).toEqual([3, 1]);
    expect(ids({ search: 'nothing here' })).toEqual([]);
  });

  it('filters by tag and lists tags', () => {
    expect(ids({ tag: 'budget', sort: 'title' })).toEqual([3, 1]);
    expect(allTags(list)).toEqual(['amulet', 'budget', 'ring']);
    expect(parseTags(' Ring, budget,,ring ')).toEqual(['ring', 'budget']);
  });
});

describe('replay steps', () => {
  it('moves one step at a time inside the craft', () => {
    const s = { id: 1, step: 0 };
    expect(moveStep(s, -1, 3)).toBe(s);
    expect(moveStep(s, 1, 3)).toEqual({ id: 1, step: 1 });
    expect(moveStep({ id: 1, step: 2 }, 1, 3)).toEqual({ id: 1, step: 2 });
    expect(clampStep({ id: 1, step: 7 }, 3)).toEqual({ id: 1, step: 2 });
    expect(progressText(1, 3)).toBe('2 of 3');
  });
});
