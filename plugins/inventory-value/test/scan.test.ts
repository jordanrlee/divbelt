import { describe, expect, it } from 'vitest';
import { ageText, pricesText } from '../src/shared/format';
import {
  addRow,
  clampCount,
  displayName,
  newestFirst,
  parseItems,
  splitItemTexts,
  stackKey,
  totals,
} from '../src/shared/scan';
import { MAX_COUNT, type ScanItem } from '../src/shared/types';
import { itemText } from './helpers';

const row = (over: Partial<ScanItem> = {}): ScanItem => ({
  id: 'a',
  key: 'a',
  name: null,
  baseType: 'Divine Orb',
  rarity: 'currency',
  kind: 'currency',
  corrupted: false,
  count: 1,
  unit: 1,
  addedAt: 0,
  ...over,
});

describe('splitItemTexts', () => {
  it('splits pasted text at each item header and drops text before the first', () => {
    const text = `junk\r\n${itemText('currency-divine')}\n\n${itemText('omen')}`;
    const parts = splitItemTexts(text);
    expect(parts).toHaveLength(2);
    expect(parts[0]).toMatch(/^Item Class: Stackable Currency/);
    expect(parts[1]).toMatch(/Omen of Whittling/);
    expect(splitItemTexts('hello')).toEqual([]);
    expect(splitItemTexts('')).toEqual([]);
  });
});

describe('addRow', () => {
  it('merges rows with the same key, adds counts and moves the row up', () => {
    const key = stackKey(row());
    const first = addRow([], row({ id: 'a', key, count: 3, addedAt: 1 }));
    const second = addRow(first.items, row({ id: 'b', key, count: 4, addedAt: 2 }));
    expect(second.items).toHaveLength(1);
    expect(second.row).toMatchObject({ id: 'a', count: 7, addedAt: 2 });
  });

  it('keeps rows with their own key apart', () => {
    const a = addRow([], row({ id: 'a', key: 'a' }));
    const b = addRow(a.items, row({ id: 'b', key: 'b' }));
    expect(b.items.map((x) => x.id)).toEqual(['a', 'b']);
  });

  it('keys stacks by rarity, name, base and corruption', () => {
    expect(stackKey(row())).not.toBe(stackKey(row({ corrupted: true })));
    expect(stackKey(row({ name: 'X' }))).not.toBe(stackKey(row()));
  });
});

describe('totals and order', () => {
  it('sums values and counts and counts unpriced rows', () => {
    const items = [row({ count: 3, unit: 0.5 }), row({ id: 'b', unit: null, count: 2 })];
    expect(totals(items)).toEqual({ total: 1.5, count: 5, unpriced: 1 });
    expect(totals([])).toEqual({ total: 0, count: 0, unpriced: 0 });
  });

  it('sorts newest first and keeps the later row first on ties', () => {
    const items = [row({ id: 'a', addedAt: 1 }), row({ id: 'b', addedAt: 5 }), row({ id: 'c', addedAt: 1 })];
    expect(newestFirst(items).map((x) => x.id)).toEqual(['b', 'c', 'a']);
  });

  it('clamps counts to whole numbers in range', () => {
    expect(clampCount(0)).toBe(1);
    expect(clampCount(2.6)).toBe(3);
    expect(clampCount(Number.NaN)).toBe(1);
    expect(clampCount(MAX_COUNT * 2)).toBe(MAX_COUNT);
  });

  it('names a row by its name, else its base', () => {
    expect(displayName(row())).toBe('Divine Orb');
    expect(displayName(row({ name: 'Crown of Thorns' }))).toBe('Crown of Thorns');
  });
});

describe('parseItems', () => {
  it('drops malformed rows and repairs bad fields', () => {
    const out = parseItems([
      row(),
      null,
      { id: 1 },
      { id: 'x', key: 'x', baseType: 'B', count: -4, unit: 'no', rarity: 7 },
    ]);
    expect(out).toHaveLength(2);
    expect(out[1]).toMatchObject({ id: 'x', count: 1, unit: null, rarity: 'other', name: null });
    expect(parseItems('nope')).toEqual([]);
  });
});

describe('format', () => {
  it('writes ages and the price status line', () => {
    expect(ageText(10_000)).toBe('just now');
    expect(ageText(5 * 60_000)).toBe('5 min ago');
    expect(ageText(3 * 3_600_000)).toBe('3 h ago');
    expect(ageText(72 * 3_600_000)).toBe('3 d ago');
    const p = { fetchedAt: 0, stale: false, error: null };
    expect(pricesText('L', p, 60_000)).toBe('L, prices from poe.ninja 1 min ago');
    expect(pricesText('L', { ...p, stale: true }, 0)).toMatch(/refreshing$/);
    expect(pricesText('L', { ...p, error: 'x' }, 0)).toMatch(/out of date/);
    expect(pricesText('L', { fetchedAt: null, stale: true, error: 'x' }, 0)).toMatch(/offline/);
    expect(pricesText('L', { fetchedAt: null, stale: true, error: null }, 0)).toMatch(/loading/);
  });
});
