// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { AugmentsPage } from '../src/ui/AugmentsPage';
import { stateView } from './views';

const render = () => renderWithTheme(<AugmentsPage pluginId="augments" pageId="augments" />);

describe('AugmentsPage', () => {
  it('shows the plan with its totals, cost and the active socket', async () => {
    installFakeBridge({}, { state: () => stateView() });
    render();
    const plan = await screen.findByTestId('aug-plan');
    expect(within(plan).getByRole('heading', { name: 'Body armour' })).toBeTruthy();
    expect(screen.getByTestId('aug-active').textContent).toContain('Desert Rune');
    const totals = screen.getByTestId('aug-totals');
    expect(within(totals).getByText('+14% to Fire Resistance')).toBeTruthy();
    expect(within(totals).getByText('+20 to maximum Life')).toBeTruthy();
    expect(screen.getByTestId('aug-cost').textContent).toBe('2ex');
    expect(screen.getByTestId('aug-cost-text').textContent).toBe('1 of 2 sockets filled');
    expect(screen.getByTestId('aug-list-card').textContent).toContain('Everything that fits a body armour');
    expect(within(screen.getByTestId('aug-row-RuneFireGreater')).getByText('Level 30')).toBeTruthy();
  });

  it('shows the pasted item and forgets it', async () => {
    const bridge = installFakeBridge(
      {},
      {
        state: () =>
          stateView(
            {},
            {
              item: {
                name: 'Grim Shell',
                baseType: 'Full Plate',
                rarity: 'rare',
                socketLines: ['+14% to Fire Resistance'],
                unknownLines: 0,
              },
            },
          ),
        'clear-item': vi.fn(),
        'clear-sockets': vi.fn(),
      },
    );
    render();
    const plan = await screen.findByTestId('aug-plan');
    expect(within(plan).getByText('Grim Shell')).toBeTruthy();
    expect(within(plan).getByText('Full Plate, 1 socketed lines read')).toBeTruthy();
    fireEvent.click(screen.getByTestId('aug-clear-item'));
    fireEvent.click(screen.getByTestId('aug-clear-sockets'));
    await waitFor(() => expect(bridge.methods['clear-sockets']).toHaveBeenCalledOnce());
    expect(bridge.methods['clear-item']).toHaveBeenCalledOnce();
  });

  it('sorts by a picked stat, biggest first', async () => {
    installFakeBridge(
      {},
      { state: () => stateView({ settings: { showBonded: false, sort: 'name', maxLevel: 100 } }) },
    );
    render();
    await screen.findByTestId('aug-row-RuneFire');
    fireEvent.mouseDown(within(screen.getByTestId('aug-list-card')).getAllByRole('combobox')[0]!);
    fireEvent.click(await screen.findByRole('option', { name: '+#% to Fire Resistance' }));
    await waitFor(() => {
      const rows = within(screen.getByTestId('aug-list')).getAllByTestId(/^aug-row-/);
      expect(rows.map((r) => r.dataset.testid)).toEqual(['aug-row-RuneFireGreater', 'aug-row-RuneFire']);
    });
  });

  it('compares picked augments side by side', async () => {
    const bridge = installFakeBridge(
      {},
      {
        state: () => stateView({}, { compare: ['RuneFire', 'SoulCoreMaxLife'] }),
        'toggle-compare': vi.fn(),
      },
    );
    render();
    const fire = await screen.findByTestId('aug-col-RuneFire');
    expect(within(fire).getByText('+14% to Fire Resistance')).toBeTruthy();
    expect(within(fire).getByText('Bonded: +20 to maximum Life')).toBeTruthy();
    expect(within(fire).getByText('No limit per item')).toBeTruthy();
    expect(within(screen.getByTestId('aug-col-SoulCoreMaxLife')).getByText('Limit 1 per item')).toBeTruthy();
    fireEvent.click(screen.getByTestId('aug-compare-RuneFireGreater'));
    fireEvent.click(within(fire).getByRole('button', { name: 'Stop comparing Desert Rune' }));
    await waitFor(() => expect(bridge.methods['toggle-compare']).toHaveBeenCalledTimes(2));
    expect(bridge.methods['toggle-compare']).toHaveBeenNthCalledWith(1, 'RuneFireGreater');
    expect(bridge.methods['toggle-compare']).toHaveBeenNthCalledWith(2, 'RuneFire');
  });

  it('empties the active socket and shows a broken limit', async () => {
    const bridge = installFakeBridge(
      {},
      {
        state: () => stateView({ warnings: ["Only 1 Aldur's Legacy per item; the plan has 2."] }),
        place: vi.fn(),
      },
    );
    render();
    expect(await screen.findByText("Only 1 Aldur's Legacy per item; the plan has 2.")).toBeTruthy();
    fireEvent.click(screen.getByTestId('aug-empty-socket'));
    await waitFor(() => expect(bridge.methods.place).toHaveBeenCalledWith(0, null));
  });

  it('shows the empty states', async () => {
    installFakeBridge(
      {},
      {
        state: () =>
          stateView({ problem: 'Game data could not be loaded.', augments: [] }, { sockets: [null] }),
      },
    );
    render();
    await waitFor(() => expect(screen.getAllByText('Game data could not be loaded.')).toHaveLength(1));
    expect(screen.getByText('Nothing to compare yet.')).toBeTruthy();
    expect(screen.getByTestId('aug-cost-text').textContent).toBe('No augments socketed');
  });
});
