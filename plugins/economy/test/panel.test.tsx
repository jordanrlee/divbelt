// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithTheme } from '@divbelt/ui/testing';
import { EconomyPanel } from '../src/ui/EconomyPanel';
import { fakeEconomy } from './ui-helpers';

const props = { pluginId: 'economy', panelId: 'panel', props: null, openCount: 1 };
const render = (close = vi.fn()) =>
  renderWithTheme(<EconomyPanel {...props} close={close} focusGame={vi.fn()} />);

describe('EconomyPanel', () => {
  it('shows the league, freshness and the saved group sorted by price', async () => {
    fakeEconomy();
    render();
    expect(await screen.findByText('Divine Orb')).toBeTruthy();
    expect(screen.getByTestId('economy-freshness').textContent).toBe('Test League, updated 5 min ago');
    const list = screen.getByTestId('economy-list');
    const names = within(list)
      .getAllByRole('button')
      .map((b) => b.textContent ?? '');
    expect(names[0]).toContain('Divine Orb');
    expect(names[3]).toContain('Exalted Orb');
    expect(screen.getByTestId('economy-count').textContent).toBe('4 items');
    expect(screen.getByTestId('economy-detail-none')).toBeTruthy();
  });

  it('searches every group and shows where each hit belongs', async () => {
    const { methods } = fakeEconomy();
    render();
    await screen.findByText('Divine Orb');
    fireEvent.change(screen.getByTestId('economy-search'), { target: { value: 'kaom' } });
    await waitFor(() => expect(screen.getByText('Kaom Heart')).toBeTruthy());
    expect(screen.getByText('Unique Glorious Plate')).toBeTruthy();
    expect(methods.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'kaom' }));
    fireEvent.change(screen.getByTestId('economy-search'), { target: { value: 'zzz' } });
    expect(await screen.findByText('Nothing matches this search.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('economy-search-clear'));
    expect((screen.getByTestId('economy-search') as HTMLInputElement).value).toBe('');
    expect(await screen.findByText('Divine Orb')).toBeTruthy();
  });

  it('shows the history chart for a picked item and adds it to the totals', async () => {
    const { methods } = fakeEconomy();
    render();
    fireEvent.click(await screen.findByTestId('economy-row-x:regal'));
    expect(await screen.findByTestId('economy-chart')).toBeTruthy();
    expect(screen.getByTestId('economy-row-x:regal').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('economy-units').textContent).toContain('2.7');
    const tip = screen.getByTestId('economy-chart-tip');
    expect(getComputedStyle(tip).visibility).toBe('hidden');
    fireEvent.mouseMove(screen.getByRole('img', { name: 'Price history in divine orbs' }), { clientX: 1000 });
    expect(getComputedStyle(tip).visibility).toBe('visible');
    expect(tip.textContent).toContain('0.005 divine');
    fireEvent.click(screen.getByTestId('economy-add'));
    await waitFor(() => expect(methods['totals-add']).toHaveBeenCalledWith('x:regal', 1));
    await waitFor(() =>
      expect(screen.getByTestId('economy-add').getAttribute('aria-label')).toBe('Added to totals'),
    );
  });

  it('says when an item has too little history for a chart', async () => {
    fakeEconomy();
    render();
    fireEvent.click(await screen.findByTestId('economy-row-x:divine'));
    fireEvent.mouseDown(
      screen.getByTestId('economy-group').parentElement!.querySelector('[role="combobox"]')!,
    );
    fireEvent.click(await screen.findByRole('option', { name: 'Omens' }));
    fireEvent.click(await screen.findByTestId('economy-row-x:omen-light'));
    expect(await screen.findByTestId('economy-chart-empty')).toBeTruthy();
  });

  it('lists totals in every unit and clears them after a confirm', async () => {
    const { bridge } = fakeEconomy();
    render();
    await screen.findByText('Divine Orb');
    await act(() => bridge.methods['totals-add']!('x:divine' as never, 2 as never) as Promise<void>);
    fireEvent.click(screen.getByTestId('economy-tab-totals'));
    expect(await screen.findByTestId('economy-total-x:divine')).toBeTruthy();
    expect(screen.getByTestId('economy-sum-divine').textContent).toBe('2div');
    expect(screen.getByTestId('economy-sum-exalted').textContent).toBe('1080ex');
    fireEvent.click(screen.getByTestId('economy-clear'));
    fireEvent.click(await screen.findByTestId('economy-clear-confirm'));
    expect(await screen.findByText(/Nothing added yet/)).toBeTruthy();
  });

  it('converts between currencies and swaps the direction', async () => {
    fakeEconomy();
    render();
    await screen.findByText('Divine Orb');
    fireEvent.click(screen.getByTestId('economy-tab-convert'));
    fireEvent.change(await screen.findByTestId('economy-amount'), { target: { value: '2' } });
    await waitFor(() => expect(screen.getByTestId('economy-result').textContent).toBe('1080'));
    fireEvent.click(screen.getByTestId('economy-swap'));
    await waitFor(() => expect(screen.getByTestId('economy-result').textContent).toBe('0.004'));
  });

  it('shows a plain message when there are no prices, and closes', async () => {
    const close = vi.fn();
    fakeEconomy({ fetchedAt: null, error: 'Prices could not be loaded. Check your internet connection.' });
    render(close);
    expect(
      await screen.findByText('Prices could not be loaded. Check your internet connection.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByTestId('economy-close'));
    expect(close).toHaveBeenCalledOnce();
  });

  it('refreshes on request and saves a picked unit', async () => {
    const { methods, bridge } = fakeEconomy();
    render();
    await screen.findByText('Divine Orb');
    fireEvent.click(screen.getByTestId('economy-refresh'));
    await waitFor(() => expect(methods.refresh).toHaveBeenCalledOnce());
    fireEvent.mouseDown(
      screen.getByTestId('economy-unit').parentElement!.querySelector('[role="combobox"]')!,
    );
    fireEvent.click(await screen.findByRole('option', { name: 'Chaos' }));
    await waitFor(() =>
      expect(bridge.calls.some(([c, a]) => c === 'settings:set' && a[1] === 'unit' && a[2] === 'chaos')).toBe(
        true,
      ),
    );
  });
});
