import { describe, expect, it } from 'vitest';
import { WATCH_LIMIT, type Opportunity } from '../src/shared/types';
import { addWatch, parseWatch, removeWatch, settleWatch, watchRow } from '../src/shared/watchlist';

const flip = (net: number) => ({
  buy: { currency: 'chaos', rate: 15, volume: 1, value: 2 },
  sell: { currency: 'divine', rate: 5, volume: 9, value: 5 },
  gross: net,
  net,
  volume: 1,
  suspect: false,
});

const row = (key: string, value: number, net: number | null): Opportunity => ({
  key,
  category: 'Currency',
  name: key,
  icon: null,
  detailsId: key,
  value,
  volume: 10,
  change: null,
  sparkline: [],
  flip: net === null ? null : flip(net),
  checked: net !== null,
  liquidity: 'low',
  liquidityScore: 20,
  score: 0,
  watched: false,
});

describe('watchlist', () => {
  it('adds at the top, keeps one entry per item and removes', () => {
    let list = addWatch([], row('a', 1, 0.1), 1000);
    list = addWatch(list, row('b', 2, null), 2000);
    list = addWatch(list, row('a', 9, 0.5), 3000);
    expect(list.map((w) => [w.key, w.addedAt, w.addedNet, w.addedValue])).toEqual([
      ['b', 2000, null, 2],
      ['a', 1000, 0.1, 1],
    ]);
    expect(removeWatch(list, 'b').map((w) => w.key)).toEqual(['a']);
  });

  it('caps the list and reads only valid stored entries', () => {
    let list = parseWatch([]);
    for (let i = 0; i < WATCH_LIMIT + 5; i++) list = addWatch(list, row(`k${i}`, 1, 0), i);
    expect(list).toHaveLength(WATCH_LIMIT);
    expect(list[0]!.key).toBe(`k${WATCH_LIMIT + 4}`);
    const stored = [
      { key: 'a', name: 'A', addedAt: 1, addedValue: 2, addedNet: 0.1, icon: 'x' },
      { key: 'a', name: 'dup', addedAt: 1, addedValue: 2 },
      { key: 'b', name: 'B', addedAt: 'x', addedValue: 2 },
      null,
      { key: 'c', name: 'C', addedAt: 1, addedValue: 3, addedNet: 'no' },
    ];
    expect(parseWatch(stored)).toEqual([
      { key: 'a', name: 'A', icon: 'x', addedAt: 1, addedValue: 2, addedNet: 0.1 },
      { key: 'c', name: 'C', icon: null, addedAt: 1, addedValue: 3, addedNet: null },
    ]);
    expect(parseWatch('nope')).toEqual([]);
  });

  it('fills the spread of an entry added before its markets were known', () => {
    const list = addWatch([], row('a', 1, null), 1);
    const settled = settleWatch(list, row('a', 1, 0.2));
    expect(settled[0]!.addedNet).toBe(0.2);
    expect(settleWatch(settled, row('a', 1, 0.4))[0]!.addedNet).toBe(0.2);
  });

  it('shows the change since added in points and percent', () => {
    const [w] = addWatch([], row('a', 2, 0.1), 1);
    const r = watchRow(w!, row('a', 2.5, 0.04));
    expect(r.net).toBeCloseTo(0.04, 10);
    expect(r.netChange).toBeCloseTo(-6, 10);
    expect(r.valueChange).toBeCloseTo(25, 10);
    expect(watchRow(w!, undefined)).toMatchObject({
      value: null,
      net: null,
      netChange: null,
      valueChange: null,
    });
  });
});
