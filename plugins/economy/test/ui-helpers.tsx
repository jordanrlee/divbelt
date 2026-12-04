import { vi } from 'vitest';
import { installFakeBridge } from '@divbelt/ui/testing';
import { groupOf, keyOf, listGroups, queryEntries, toRow } from '../src/shared/groups';
import { dayOf, seriesFromSparkline } from '../src/shared/history';
import { priceLines } from '../src/shared/totals';
import type { Detail, ListQuery, Overview, TotalsLine } from '../src/shared/types';
import { FETCHED_AT, snapshot } from './fixtures';

/** A fake main side answering from the fixture snapshot, with a mutable totals list. */
export function fakeEconomy(
  over: Partial<Overview> = {},
  settings: Record<string, unknown> = { unit: 'app' },
) {
  const snap = snapshot();
  const byKey = new Map(snap.entries.map((e) => [keyOf(e), e]));
  let lines: TotalsLine[] = [];
  const overview: Overview = {
    league: 'Test League',
    unit: 'divine',
    fetchedAt: Date.now() - 5 * 60_000,
    stale: false,
    loading: false,
    error: null,
    failed: [],
    rates: snap.rates,
    groups: listGroups(snap.entries),
    view: { group: 'Currency', sort: 'value', range: '7' },
    ...over,
  };
  const methods = {
    overview: vi.fn(() => overview),
    refresh: vi.fn(() => overview),
    'set-view': vi.fn((p: object) => ({ ...overview.view, ...p })),
    list: vi.fn((q: ListQuery) => queryEntries(snap.entries, q, { minListings: 5, limit: 200 })),
    detail: vi.fn((key: string | null): Detail | null => {
      const e = key ? byKey.get(key) : undefined;
      if (!e) return null;
      return { row: toRow(e), points: seriesFromSparkline(e.value, e.sparkline, FETCHED_AT) };
    }),
    currencies: vi.fn(() =>
      snap.entries
        .filter((e) => groupOf(e) === 'Currency')
        .sort((a, b) => b.value - a.value)
        .map((e) => ({ key: keyOf(e), name: e.name, value: e.value })),
    ),
    totals: vi.fn(() => priceLines(lines, (k) => byKey.get(k))),
    'totals-add': vi.fn((key: string, qty: number) => {
      lines = [...lines, { key, name: byKey.get(key)!.name, qty }];
      bridge.emitPlugin('economy', 'totals', null);
      return true;
    }),
    'totals-set': vi.fn(),
    'totals-remove': vi.fn(),
    'totals-clear': vi.fn(() => {
      lines = [];
      bridge.emitPlugin('economy', 'totals', null);
    }),
    icon: vi.fn(() => null),
  };
  const bridge = installFakeBridge({ 'settings:get': () => settings, 'settings:set': vi.fn() }, methods);
  return { bridge, methods, today: dayOf(FETCHED_AT) };
}
