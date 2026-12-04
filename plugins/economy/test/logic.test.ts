import { describe, expect, it } from 'vitest';
import {
  activityText,
  ageText,
  changeText,
  convertAmount,
  freshness,
  parseAmount,
  price,
} from '../src/shared/format';
import { groupLabel, groupOf, keyOf, listGroups, queryEntries, UNIQUES } from '../src/shared/groups';
import { clipRange, dayOf, mergeHistory, rangeChange, seriesFromSparkline } from '../src/shared/history';
import { manifest } from '../src/shared/manifest';
import { addLine, cleanQty, parseLines, priceLines, removeLine, setQty } from '../src/shared/totals';
import { MAX_TOTALS, type Overview } from '../src/shared/types';
import { FETCHED_AT, snapshot } from './fixtures';

const entries = snapshot().entries;
const opts = { minListings: 5, limit: 200 };

describe('groups and queries', () => {
  it('keys and groups exchange items by category and every unique under one group', () => {
    const tabula = entries.find((e) => e.name === 'Tabula Rasa')!;
    const divine = entries.find((e) => e.id === 'divine')!;
    expect(keyOf(divine)).toBe('x:divine');
    expect(keyOf(tabula)).toBe('u:572');
    expect(groupOf(divine)).toBe('Currency');
    expect(groupOf(tabula)).toBe(UNIQUES);
  });

  it('labels groups in sentence case', () => {
    expect(groupLabel('UncutGems')).toBe('Uncut gems');
    expect(groupLabel('LineageSupportGems')).toBe('Lineage support gems');
    expect(groupLabel('soul cores')).toBe('Soul cores');
    expect(groupLabel('Currency')).toBe('Currency');
  });

  it('lists groups in market order with counts and uniques last', () => {
    expect(listGroups(entries)).toEqual([
      { key: 'Currency', label: 'Currency', count: 4 },
      { key: 'Runes', label: 'Runes', count: 1 },
      { key: 'Omens', label: 'Omens', count: 1 },
      { key: 'Uniques', label: 'Uniques', count: 3 },
    ]);
  });

  it('filters by group and sorts by price, change, activity or name', () => {
    const names = (sort: 'value' | 'change' | 'volume' | 'name') =>
      queryEntries(entries, { group: 'Currency', search: '', sort }, opts).rows.map((r) => r.name);
    expect(names('value')).toEqual(['Divine Orb', 'Chaos Orb', 'Regal Orb', 'Exalted Orb']);
    expect(names('change')).toEqual(['Regal Orb', 'Exalted Orb', 'Chaos Orb', 'Divine Orb']);
    expect(names('volume')).toEqual(['Divine Orb', 'Chaos Orb', 'Exalted Orb', 'Regal Orb']);
    expect(names('name')).toEqual(['Chaos Orb', 'Divine Orb', 'Exalted Orb', 'Regal Orb']);
  });

  it('hides thinly listed uniques unless the threshold is 0', () => {
    const q = { group: UNIQUES, search: '', sort: 'value' as const };
    expect(queryEntries(entries, q, opts).rows.map((r) => r.name)).toEqual(['Kaom Heart', 'Tabula Rasa']);
    expect(queryEntries(entries, q, { ...opts, minListings: 0 }).total).toBe(3);
  });

  it('searches every group by name and base type with all words', () => {
    const r = queryEntries(entries, { group: 'Runes', search: 'orb', sort: 'value' }, opts);
    expect(r.total).toBe(4);
    const robe = queryEntries(entries, { group: 'Runes', search: 'plate kaom', sort: 'value' }, opts);
    expect(robe.rows.map((x) => x.key)).toEqual(['u:901']);
  });

  it('limits rows but reports the full count', () => {
    const r = queryEntries(entries, { group: 'Currency', search: '', sort: 'value', limit: 2 }, opts);
    expect(r.rows).toHaveLength(2);
    expect(r.total).toBe(4);
  });
});

describe('history', () => {
  it('turns a cumulative change series into daily prices that end at the current price', () => {
    const pts = seriesFromSparkline(2, [0, 50, 100], FETCHED_AT);
    const today = dayOf(FETCHED_AT);
    expect(pts.map((p) => p.day)).toEqual([today - 3, today - 2, today - 1, today]);
    expect(pts.map((p) => p.value)).toEqual([1, 1, 1.5, 2]);
  });

  it('skips missing days and gives nothing without a series or a price', () => {
    const pts = seriesFromSparkline(1, [null, 0, null], FETCHED_AT);
    expect(pts.map((p) => p.day)).toEqual([dayOf(FETCHED_AT) - 3, dayOf(FETCHED_AT) - 1]);
    expect(seriesFromSparkline(1, [], FETCHED_AT)).toEqual([]);
    expect(seriesFromSparkline(1, [null], FETCHED_AT)).toEqual([]);
    expect(seriesFromSparkline(0, [1, 2], FETCHED_AT)).toEqual([]);
    expect(seriesFromSparkline(1, [-100], FETCHED_AT)).toEqual([]);
  });

  it('merges series by day with later series winning, and clips to a range', () => {
    const merged = mergeHistory(
      [
        { day: 1, value: 1 },
        { day: 3, value: 3 },
      ],
      [
        { day: 3, value: 30 },
        { day: 2, value: 2 },
        { day: 4, value: 0 },
      ],
    );
    expect(merged).toEqual([
      { day: 1, value: 1 },
      { day: 2, value: 2 },
      { day: 3, value: 30 },
    ]);
    expect(clipRange(merged, '7', 10)).toEqual(merged.filter((p) => p.day >= 3));
    expect(clipRange(merged, 'all', 10)).toEqual(merged);
    expect(rangeChange(merged)).toBe(2900);
    expect(rangeChange(merged.slice(0, 1))).toBeNull();
  });
});

describe('totals', () => {
  it('adds, merges, sets and removes lines with clean quantities', () => {
    let lines = addLine([], 'x:divine', 'Divine Orb', 2);
    lines = addLine(lines, 'x:divine', 'Divine Orb', 3);
    lines = addLine(lines, 'x:chaos', 'Chaos Orb', 1.7);
    expect(lines).toEqual([
      { key: 'x:divine', name: 'Divine Orb', qty: 5 },
      { key: 'x:chaos', name: 'Chaos Orb', qty: 1 },
    ]);
    expect(setQty(lines, 'x:chaos', -4)[1]!.qty).toBe(0);
    expect(removeLine(lines, 'x:divine').map((l) => l.key)).toEqual(['x:chaos']);
    expect(cleanQty('12')).toBe(12);
    expect(cleanQty(Number.NaN)).toBe(0);
    expect(cleanQty(1e12)).toBe(10_000_000);
  });

  it('never grows past the cap and drops malformed or repeated stored lines', () => {
    const full = Array.from({ length: MAX_TOTALS }, (_v, i) => ({ key: `k${i}`, name: `n${i}`, qty: 1 }));
    expect(addLine(full, 'new', 'New', 1)).toHaveLength(MAX_TOTALS);
    expect(
      parseLines([{ key: 'a', name: 'A', qty: 2 }, { key: 'a', name: 'A', qty: 3 }, { key: 1 }, null, 'x']),
    ).toEqual([{ key: 'a', name: 'A', qty: 2 }]);
    expect(parseLines('nope')).toEqual([]);
  });

  it('prices lines and counts the ones without a price', () => {
    const view = priceLines(
      [
        { key: 'a', name: 'A', qty: 3 },
        { key: 'gone', name: 'Gone', qty: 9 },
      ],
      (k) => (k === 'a' ? { value: 0.5, icon: null } : undefined),
    );
    expect(view.total).toBe(1.5);
    expect(view.unpriced).toBe(1);
    expect(view.rows[1]).toMatchObject({ each: null, total: null });
  });
});

describe('format', () => {
  const rates = { exalted: 540, chaos: 7.5 };
  const base: Overview = {
    league: 'L',
    unit: 'auto',
    fetchedAt: 0,
    stale: false,
    loading: false,
    error: null,
    failed: [],
    rates,
    groups: [],
    view: { group: 'Currency', sort: 'value', range: '7' },
  };

  it('formats prices in the chosen unit and falls back to divine without a rate', () => {
    expect(price(2, rates, 'exalted')).toMatchObject({ amount: '1080', unit: 'exalted' });
    expect(price(0.5, rates, 'auto')).toMatchObject({ unit: 'exalted' });
    expect(price(2, { exalted: 0, chaos: 0 }, 'chaos')).toMatchObject({ amount: '2', unit: 'divine' });
  });

  it('writes change, age and activity text', () => {
    expect(changeText(12.4)).toBe('+12%');
    expect(changeText(-3.46)).toBe('-3.5%');
    expect(changeText(0.01)).toBe('0%');
    expect(changeText(null)).toBe('');
    expect(ageText(30_000)).toBe('just now');
    expect(ageText(12 * 60_000)).toBe('12 min');
    expect(ageText(5 * 3_600_000)).toBe('5 h');
    expect(ageText(72 * 3_600_000)).toBe('3 days');
    expect(activityText({ volume: 2, listings: null }, rates, 'divine')).toBe('2 divine traded a day');
    expect(activityText({ volume: null, listings: 40 }, rates, 'auto')).toBe('40 listed');
  });

  it('says how fresh the prices are and warns when they are old or offline', () => {
    const min = 60_000;
    expect(freshness({ ...base, fetchedAt: null, loading: true }, 0)).toEqual({
      text: 'loading prices',
      warn: false,
    });
    expect(freshness({ ...base, fetchedAt: null }, 0).warn).toBe(true);
    expect(freshness(base, 5 * min)).toEqual({ text: 'updated 5 min ago', warn: false });
    expect(freshness({ ...base, stale: true }, 90 * min)).toEqual({ text: 'updated 1 h ago', warn: true });
    expect(freshness({ ...base, error: 'x' }, 5 * min).text).toBe('offline, prices from 5 min ago');
    expect(freshness({ ...base, loading: true }, 0).text).toBe('updating, prices from just now');
  });

  it('converts amounts and parses typed numbers', () => {
    expect(convertAmount(2, 1, 1 / 540)).toBeCloseTo(1080);
    expect(convertAmount(2, 0, 1)).toBeNull();
    expect(parseAmount('1,250')).toBe(1250);
    expect(parseAmount(' 2.5 ')).toBe(2.5);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('-1')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });
});

describe('manifest', () => {
  it('declares the panel, page, hotkey and settings with defaults', () => {
    expect(manifest.hotkeys).toEqual([
      { id: 'toggle', label: 'Show or hide the economy panel', default: 'Alt+E' },
    ]);
    expect(manifest.panels?.map((p) => p.id)).toEqual(['panel']);
    expect(manifest.pages?.map((p) => p.id)).toEqual(['economy']);
    const keys = manifest.settings!.sections.flatMap((s) => s.fields.map((f) => [f.key, f.default]));
    expect(Object.fromEntries(keys)).toEqual({
      unit: 'app',
      minListings: 5,
      recordHistory: true,
      historyDays: 90,
    });
  });
});
