// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { pairValues } from '../src/shared/flip';
import { coreRates, readOverview, readPairs } from '../src/shared/ninja';
import { rankOpportunities, toOpportunity } from '../src/shared/rank';
import {
  DEFAULT_SETTINGS,
  type Detail,
  type ListQuery,
  type Overview,
  type Pair,
  type WatchEntry,
} from '../src/shared/types';
import { addWatch, watchRow } from '../src/shared/watchlist';
import { FlipPage } from '../src/ui/FlipPage';
import { FlipPanel } from '../src/ui/FlipPanel';
import { DETAILS, LEAGUE, OVERVIEW } from './fixtures';

/** A fake main side built on the recorded poe.ninja answers. */
function fakeMain(over: Partial<Overview> = {}) {
  const rates = coreRates(OVERVIEW.Currency!.core);
  const items = [...readOverview(OVERVIEW.Currency!, 'Currency'), ...readOverview(OVERVIEW.Runes!, 'Runes')];
  const known = new Map<string, Pair[]>([
    ['Currency:perfect-chaos-orb', readPairs(DETAILS['perfect-chaos-orb']!)],
    // a liquid, plausible flip: 64 ex = 0.1366 div against 0.1309 div, 40 div a day on the thinner side
    [
      'Currency:chaos',
      [
        { currency: 'divine', rate: 0.1309, volume: 806 },
        { currency: 'exalted', rate: 64, volume: 40 },
      ],
    ],
  ]);
  let watch: WatchEntry[] = [];
  const row = (key: string) => {
    const it = items.find((i) => i.key === key)!;
    return toOpportunity(
      it,
      known.get(key),
      rates,
      1,
      watch.some((w) => w.key === key),
    );
  };
  const overview: Overview = {
    league: LEAGUE,
    fetchedAt: Date.now() - 5 * 60_000,
    error: null,
    loading: false,
    rates,
    categories: [
      { key: 'Currency', label: 'Currency' },
      { key: 'Runes', label: 'Runes' },
    ],
    failed: [],
    settings: { ...DEFAULT_SETTINGS, categories: ['Currency', 'Runes'] },
    checking: null,
    ...over,
  };
  const methods = {
    overview: vi.fn(() => overview),
    refresh: vi.fn(() => overview),
    list: vi.fn((q: ListQuery) =>
      rankOpportunities(
        items.map((i) => row(i.key)),
        q,
        300,
      ),
    ),
    detail: vi.fn((key: string | null): Detail | null => {
      if (!key) return null;
      const pairs = (known.get(key) ?? []).map((p) => ({ history: [], ...p }));
      return { row: row(key), pairs: pairValues(pairs, rates), inactive: [], fetchedAt: Date.now() };
    }),
    check: vi.fn((_keys: string[]) => 0),
    watchlist: vi.fn(() => ({
      rows: watch.map((w) => watchRow(w, row(w.key))),
      rates,
      fetchedAt: overview.fetchedAt,
    })),
    'watch-add': vi.fn((key: string) => {
      watch = addWatch(watch, row(key), Date.now());
      bridge.emitPlugin('currency-flipping', 'watch', null);
      bridge.emitPlugin('currency-flipping', 'prices', null);
      return true;
    }),
    'watch-remove': vi.fn(),
    'open-page': vi.fn(),
    icon: vi.fn(() => null),
  };
  const bridge = installFakeBridge({}, methods);
  return { bridge, methods };
}

/** Picks an option of a kit select by its test id. */
async function pick(testId: string, option: string) {
  fireEvent.mouseDown(screen.getByTestId(testId).parentElement!.querySelector('[role="combobox"]')!);
  fireEvent.click(await screen.findByRole('option', { name: option }));
}

describe('FlipPage', () => {
  it('shows the opportunities with the snapshot note and explains each column', async () => {
    fakeMain();
    renderWithTheme(<FlipPage pluginId="currency-flipping" pageId="currency-flipping" />);
    const first = await screen.findByTestId('flip-row-Currency:chaos');
    expect(screen.getByText(/Rates are poe\.ninja snapshots and lag the live exchange/)).toBeTruthy();
    expect(
      screen.getByText(
        `${LEAGUE}, updated 5 min ago. Rates are poe.ninja snapshots and lag the live exchange.`,
      ),
    ).toBeTruthy();
    expect(within(first).getByText('Buy with div, sell for ex')).toBeTruthy();
    // 64 / 468.5 / 0.1309 x 0.99^3 - 1 = +1.26%
    expect(screen.getByTestId('flip-spread-Currency:chaos').textContent).toBe('+1.3%');
    expect(screen.getByTestId('flip-spread-Currency:divine').textContent).toBe('?');
    // thin rows hide by default: the flip of perfect chaos orbs trades 0.33 div a day
    expect(screen.queryByTestId('flip-row-Currency:perfect-chaos-orb')).toBeNull();
    expect(screen.getByTestId('flip-count').textContent).toMatch(/not checked yet/);
    for (const head of ['Trend 7d', 'Volume', 'Liquidity', 'Spread'])
      expect(screen.getAllByText(head).length).toBeGreaterThan(0);
    expect(screen.getByTestId('flip-detail-none')).toBeTruthy();
    expect(screen.getByTestId('flip-watch-card').textContent).toContain('Nothing watched yet');
  });

  it('marks a spread too wide to be real, below the real flips', async () => {
    fakeMain();
    renderWithTheme(<FlipPage pluginId="currency-flipping" pageId="currency-flipping" />);
    await screen.findByTestId('flip-row-Currency:chaos');
    await pick('flip-liquidity', 'Any liquidity');
    const cell = await screen.findByTestId('flip-spread-Currency:perfect-chaos-orb');
    expect(cell.textContent).toBe('Check');
    const keys = within(screen.getByTestId('flip-list'))
      .getAllByRole('button')
      .map((b) => b.getAttribute('data-testid'));
    expect(keys[0]).toBe('flip-row-Currency:chaos');
    expect(keys.indexOf('flip-row-Currency:perfect-chaos-orb')).toBeGreaterThan(
      keys.indexOf('flip-row-Currency:divine'),
    );
  });

  it('opens an item with its markets, chart and round trip, and watches it', async () => {
    const { methods } = fakeMain();
    renderWithTheme(<FlipPage pluginId="currency-flipping" pageId="currency-flipping" />);
    await screen.findByTestId('flip-row-Currency:chaos');
    await pick('flip-liquidity', 'Any liquidity');
    fireEvent.click(await screen.findByTestId('flip-row-Currency:perfect-chaos-orb'));
    expect(await screen.findByTestId('flip-pair-chaos')).toBeTruthy();
    expect(screen.getByTestId('flip-pair-chaos').textContent).toContain('Buy here');
    expect(screen.getByTestId('flip-pair-divine').textContent).toContain('Sell here');
    expect(screen.getByTestId('flip-chart')).toBeTruthy();
    expect(screen.getByText(/sampled at different times/)).toBeTruthy();
    fireEvent.change(screen.getByTestId('flip-amount'), { target: { value: '30' } });
    // 30 c -> 1.98 items -> 10.96 div -> 82.88 c: +52.88 c
    await waitFor(() => expect(screen.getByTestId('flip-profit').textContent).toContain('+52.9 c (+176%)'));
    fireEvent.click(screen.getByTestId('flip-watch'));
    await waitFor(() => expect(methods['watch-add']).toHaveBeenCalledWith('Currency:perfect-chaos-orb'));
    expect(await screen.findByTestId('flip-watch-Currency:perfect-chaos-orb')).toBeTruthy();
  });

  it('filters by search and asks for unchecked rows on check', async () => {
    const { methods } = fakeMain();
    renderWithTheme(<FlipPage pluginId="currency-flipping" pageId="currency-flipping" />);
    await screen.findByTestId('flip-row-Currency:chaos');
    fireEvent.click(screen.getByTestId('flip-check'));
    await waitFor(() => expect(methods.check).toHaveBeenCalled());
    const keys = methods.check.mock.calls[0]![0];
    expect(keys).toContain('Currency:divine');
    expect(keys).not.toContain('Currency:chaos');
    fireEvent.change(screen.getByTestId('flip-search'), { target: { value: 'zzz' } });
    expect(await screen.findByText('Nothing matches this search.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('flip-search-clear'));
    expect((screen.getByTestId('flip-search') as HTMLInputElement).value).toBe('');
    expect(await screen.findByTestId('flip-row-Currency:chaos')).toBeTruthy();
  });

  it('shows a plain line when rates cannot load', async () => {
    fakeMain({ fetchedAt: null, error: 'Exchange rates could not be loaded.' });
    renderWithTheme(<FlipPage pluginId="currency-flipping" pageId="currency-flipping" />);
    expect(await screen.findByText('Exchange rates could not be loaded.')).toBeTruthy();
    expect(screen.queryByTestId('flip-opportunities-card')).toBeNull();
  });
});

describe('FlipPanel', () => {
  it('lists the watchlist with the spread now and since added, and closes', async () => {
    const { bridge, methods } = fakeMain();
    const close = vi.fn();
    renderWithTheme(
      <FlipPanel
        pluginId="currency-flipping"
        panelId="watchlist"
        props={null}
        openCount={1}
        close={close}
        focusGame={vi.fn()}
      />,
    );
    expect(await screen.findByText(/Nothing watched yet/)).toBeTruthy();
    await act(() => bridge.methods['watch-add']!('Currency:perfect-chaos-orb' as never) as Promise<void>);
    expect(await screen.findByTestId('flip-watch-Currency:perfect-chaos-orb')).toBeTruthy();
    expect(screen.getByTestId('flip-watch-spread-Currency:perfect-chaos-orb').textContent).toBe('Check');
    expect(screen.getByTestId('flip-watch-change-Currency:perfect-chaos-orb').textContent).toBe('0 pt');
    fireEvent.click(screen.getByTestId('flip-open-page'));
    await waitFor(() => expect(methods['open-page']).toHaveBeenCalled());
    fireEvent.click(screen.getByTestId('flip-close'));
    expect(close).toHaveBeenCalledOnce();
  });
});
