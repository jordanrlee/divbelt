// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithTheme } from '@divbelt/ui/testing';
import { EconomyPage } from '../src/ui/EconomyPage';
import { fakeEconomy } from './ui-helpers';

const render = () => renderWithTheme(<EconomyPage pluginId="economy" pageId="economy" />);

describe('EconomyPage', () => {
  it('shows prices, history, converter and totals cards', async () => {
    fakeEconomy();
    render();
    expect(await screen.findByTestId('economy-row-x:divine')).toBeTruthy();
    expect(screen.getByText('Test League, updated 5 min ago')).toBeTruthy();
    expect(screen.getByTestId('economy-prices-card').textContent).toContain('Prices4');
    expect(screen.getByTestId('economy-history-card')).toBeTruthy();
    expect(within(screen.getByTestId('economy-converter-card')).getByTestId('economy-result')).toBeTruthy();
    expect(screen.getByTestId('economy-totals-card').textContent).toContain('Nothing added yet');
  });

  it('opens the chart for a picked unique and adds it to the totals card', async () => {
    const { methods } = fakeEconomy();
    render();
    await screen.findByTestId('economy-row-x:divine');
    fireEvent.change(screen.getByTestId('economy-search'), { target: { value: 'tabula' } });
    fireEvent.click(await screen.findByTestId('economy-row-u:572'));
    expect(await screen.findByTestId('economy-chart')).toBeTruthy();
    fireEvent.click(screen.getByTestId('economy-add'));
    await waitFor(() => expect(methods['totals-add']).toHaveBeenCalledWith('u:572', 1));
    expect(await screen.findByTestId('economy-total-u:572')).toBeTruthy();
  });

  it('names categories that did not load and the age of the prices', async () => {
    fakeEconomy({ failed: ['Runes', 'Omens'], error: 'The last update failed.' });
    render();
    expect(
      await screen.findByText('Test League, offline, prices from 5 min ago, 2 categories did not load'),
    ).toBeTruthy();
  });

  it('shows a plain message instead of the cards without prices', async () => {
    fakeEconomy({ fetchedAt: null, error: 'Prices could not be loaded.' });
    render();
    expect(await screen.findByText('Prices could not be loaded.')).toBeTruthy();
    expect(screen.queryByTestId('economy-prices-card')).toBeNull();
    expect(screen.getByTestId('economy-totals-card')).toBeTruthy();
  });
});
