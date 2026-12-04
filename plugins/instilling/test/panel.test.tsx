// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { InstillingPanel } from '../src/ui/InstillingPanel';
import { chrono, k, paragon, stateView } from './views';

const props = { pluginId: 'instilling', panelId: 'panel', props: null, openCount: 1 };
const render = (close = vi.fn()) =>
  renderWithTheme(<InstillingPanel {...props} close={close} focusGame={vi.fn()} />);

describe('InstillingPanel', () => {
  it('lists recipes with what each needs and the ready count', async () => {
    installFakeBridge({}, { state: () => stateView() });
    render();
    const row = await screen.findByTestId(`inst-panel-recipe-${paragon.hash}`);
    expect(within(row).getByText('Paragon')).toBeTruthy();
    expect(within(row).getByText('Ready')).toBeTruthy();
    expect(row.textContent).toContain('7ex');
    const other = screen.getByTestId(`inst-panel-recipe-${chrono.hash}`);
    expect(within(other).getByText('Missing 2 Fear, 1 Melancholy')).toBeTruthy();
    expect(within(other).getByText('No price')).toBeTruthy();
    expect(screen.getByTestId('inst-ready-count').textContent).toBe('1 of 2 ready');
  });

  it('changes owned counts one at a time on the emotions tab', async () => {
    const bridge = installFakeBridge({}, { state: () => stateView(), 'set-owned': vi.fn() });
    render();
    await screen.findByText('Paragon');
    fireEvent.click(screen.getByTestId('inst-tab-emotions'));
    expect(screen.getByTestId(`inst-count-${k.Ire}`).textContent).toBe('2');
    fireEvent.click(screen.getByTestId(`inst-more-${k.Ire}`));
    fireEvent.click(screen.getByTestId(`inst-less-${k.Envy}`));
    await waitFor(() => expect(bridge.methods['set-owned']).toHaveBeenCalledTimes(2));
    expect(bridge.methods['set-owned']).toHaveBeenNthCalledWith(1, k.Ire, 3);
    expect(bridge.methods['set-owned']).toHaveBeenNthCalledWith(2, k.Envy, 0);
    expect((screen.getByTestId(`inst-less-${k.Fear}`) as HTMLButtonElement).disabled).toBe(true);
  });

  it('reloads on change and closes from its X', async () => {
    const close = vi.fn();
    const bridge = installFakeBridge({}, { state: () => stateView({ recipes: [] }) });
    render(close);
    expect(await screen.findByText('No recipes yet. Add them on the Instilling page.')).toBeTruthy();
    bridge.methods.state = () => stateView();
    act(() => bridge.emitPlugin('instilling', 'changed', null));
    expect(await screen.findByText('Paragon')).toBeTruthy();
    fireEvent.click(screen.getByTestId('inst-close'));
    expect(close).toHaveBeenCalledOnce();
  });

  it('shows why game data is missing', async () => {
    installFakeBridge(
      {},
      { state: () => stateView({ problem: 'Game data is loading.', emotions: [], recipes: [] }) },
    );
    render();
    expect(await screen.findByText('Game data is loading.')).toBeTruthy();
    expect(screen.queryByText('No recipes yet. Add them on the Instilling page.')).toBeNull();
  });
});
