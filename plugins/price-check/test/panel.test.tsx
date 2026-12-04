// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { PriceResult } from '../src/shared/types';
import { PricePanel } from '../src/ui/PricePanel';

const result = (over: Partial<PriceResult> = {}): PriceResult => ({
  id: 1,
  state: 'done',
  error: null,
  league: 'Runes of Aldur',
  unit: 'auto',
  rates: { exalted: 500, chaos: 8 },
  item: {
    name: 'Tempest Cloak',
    baseType: "Falconer's Jacket",
    rarity: 'rare',
    kind: 'armour',
    itemLevel: 82,
    corrupted: false,
    stack: null,
    mods: [],
  },
  ninja: null,
  trade: {
    total: 12,
    url: 'https://www.pathofexile.com/trade2/search/poe2/x/Q',
    listings: [{ amount: 3, currency: 'divine', divine: 3, indexed: null }],
    estimate: { divine: 3, low: 3, high: 4, basis: 8, confidence: 'high' },
  },
  spec: {
    name: null,
    type: "Falconer's Jacket",
    rarity: 'nonunique',
    corrupted: null,
    itemLevelMin: null,
    onlineOnly: true,
    stats: [
      { id: 'explicit.stat_1', text: '+122 to maximum Life', enabled: true, min: 109, max: null, value: 122 },
    ],
  },
  checkedAt: 0,
  ...over,
});

const props = { pluginId: 'price-check', panelId: 'result', props: null, openCount: 1, focusGame: vi.fn() };

describe('PricePanel', () => {
  it('shows the item, the estimate and the listings', async () => {
    installFakeBridge({}, { current: () => result() });
    renderWithTheme(<PricePanel {...props} close={vi.fn()} />);
    expect(await screen.findByText('Tempest Cloak')).toBeTruthy();
    expect(screen.getByTestId('price-value').textContent).toContain('3');
    expect(screen.getByText('high confidence')).toBeTruthy();
    expect(screen.getByText('3 divine')).toBeTruthy();
  });

  it('sends the edited filters when searching again', async () => {
    const research = vi.fn();
    installFakeBridge({}, { current: () => result(), research });
    renderWithTheme(<PricePanel {...props} close={vi.fn()} />);
    await screen.findByText('+122 to maximum Life');
    fireEvent.click(screen.getByRole('checkbox', { name: '+122 to maximum Life' }));
    fireEvent.click(screen.getByTestId('price-research'));
    await waitFor(() => expect(research).toHaveBeenCalledOnce());
    expect(research.mock.calls[0]![0].stats[0].enabled).toBe(false);
  });

  it('switches to the newest pushed result and shows errors', async () => {
    const bridge = installFakeBridge({}, { current: () => result() });
    renderWithTheme(<PricePanel {...props} close={vi.fn()} />);
    await screen.findByText('Tempest Cloak');
    act(() =>
      bridge.emitPlugin(
        'price-check',
        'result',
        result({
          id: 2,
          state: 'error',
          error: 'No item under the cursor.',
          item: null,
          trade: null,
          spec: null,
        }),
      ),
    );
    expect(await screen.findByText('No item under the cursor.')).toBeTruthy();
  });
});

describe('PricesPage', () => {
  it('converts between currencies at the league rates', async () => {
    const { PricesPage } = await import('../src/ui/PricesPage');
    installFakeBridge(
      {},
      { rates: () => ({ league: 'L', rates: { exalted: 500, chaos: 8 }, fetchedAt: 0 }) },
    );
    renderWithTheme(<PricesPage pluginId="price-check" pageId="prices" />);
    expect(await screen.findByText('L, rates from poe.ninja')).toBeTruthy();
    fireEvent.change(screen.getByTestId('convert-amount'), { target: { value: '2' } });
    expect(screen.getByTestId('convert-exalted').textContent).toContain('1000');
    expect(screen.getByTestId('convert-chaos').textContent).toContain('16');
  });

  it('price checks pasted item text', async () => {
    const { PricesPage } = await import('../src/ui/PricesPage');
    const check = vi.fn();
    installFakeBridge(
      {},
      {
        rates: () => ({ league: 'L', rates: { exalted: 500, chaos: 8 }, fetchedAt: 0 }),
        'check-text': check,
      },
    );
    renderWithTheme(<PricesPage pluginId="price-check" pageId="prices" />);
    fireEvent.change(screen.getByTestId('paste-item'), { target: { value: 'Item Class: Rings' } });
    fireEvent.click(screen.getByTestId('paste-check'));
    await waitFor(() => expect(check).toHaveBeenCalledWith('Item Class: Rings'));
  });
});
