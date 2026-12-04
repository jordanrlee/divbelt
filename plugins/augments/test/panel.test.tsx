// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { AugmentsPanel } from '../src/ui/AugmentsPanel';
import { stateView } from './views';

const props = { pluginId: 'augments', panelId: 'panel', props: null, openCount: 1 };
const render = (close = vi.fn()) =>
  renderWithTheme(<AugmentsPanel {...props} close={close} focusGame={vi.fn()} />);

describe('AugmentsPanel', () => {
  it('shows the sockets, the fitting augments and the plan total', async () => {
    installFakeBridge({}, { state: () => stateView() });
    render();
    const row = await screen.findByTestId('aug-row-RuneFireGreater');
    expect(within(row).getByText('Greater Desert Rune')).toBeTruthy();
    expect(within(row).getByText('+18% to Fire Resistance')).toBeTruthy();
    expect(row.textContent).toContain('10ex');
    expect(screen.getByTestId('aug-socket-0').getAttribute('aria-label')).toBe('Socket 1: Desert Rune');
    expect(screen.getByTestId('aug-socket-1').getAttribute('aria-label')).toBe('Socket 2: empty');
    expect(screen.getByTestId('aug-socket-count').textContent).toBe('2');
    const totals = screen.getByTestId('aug-panel-totals');
    expect(totals.textContent).toContain('+14% to Fire Resistance');
    expect(totals.textContent).toContain('1 of 2 sockets filled');
    expect(screen.getByTestId('aug-panel-cost').textContent).toBe('2ex');
  });

  it('places a clicked augment into the active socket and moves to the next empty one', async () => {
    const bridge = installFakeBridge(
      {},
      { state: () => stateView({}, { sockets: [null, null, null] }), place: vi.fn() },
    );
    render();
    fireEvent.click(await screen.findByTestId('aug-place-RuneLightning'));
    fireEvent.click(screen.getByTestId('aug-place-RuneFire'));
    await waitFor(() => expect(bridge.methods.place).toHaveBeenCalledTimes(2));
    expect(bridge.methods.place).toHaveBeenNthCalledWith(1, 0, 'RuneLightning');
    expect(bridge.methods.place).toHaveBeenNthCalledWith(2, 1, 'RuneFire');
    expect(screen.getByTestId('aug-socket-2').getAttribute('aria-pressed')).toBe('true');
    fireEvent.contextMenu(screen.getByTestId('aug-socket-2'));
    await waitFor(() => expect(bridge.methods.place).toHaveBeenNthCalledWith(3, 2, null));
  });

  it('filters by family, search text and stat', async () => {
    installFakeBridge({}, { state: () => stateView() });
    render();
    await screen.findByTestId('aug-row-RuneFire');
    fireEvent.click(screen.getByTestId('aug-tab-soul-core'));
    expect(screen.queryByTestId('aug-row-RuneFire')).toBeNull();
    expect(screen.getByTestId('aug-row-SoulCoreChaos')).toBeTruthy();
    fireEvent.click(screen.getByTestId('aug-tab-all'));
    fireEvent.change(screen.getByTestId('aug-search'), { target: { value: 'storm' } });
    const list = screen.getByTestId('aug-panel-list');
    expect(within(list).getAllByText(/Storm Rune/)).toHaveLength(2);
    fireEvent.change(screen.getByTestId('aug-search'), { target: { value: 'zzz' } });
    expect(screen.getByText('No augment matches.')).toBeTruthy();
    fireEvent.keyDown(screen.getByTestId('aug-search'), { key: 'Escape' });
    expect((screen.getByTestId('aug-search') as HTMLInputElement).value).toBe('');
  });

  it('changes the slot and socket count and pastes an item', async () => {
    const bridge = installFakeBridge(
      {},
      {
        state: () => stateView(),
        'set-slot': vi.fn(),
        'set-socket-count': vi.fn(),
        'paste-item': vi.fn(),
      },
    );
    render();
    await screen.findByTestId('aug-row-RuneFire');
    fireEvent.click(screen.getByTestId('aug-socket-more'));
    fireEvent.click(screen.getByTestId('aug-socket-less'));
    fireEvent.click(screen.getByTestId('aug-paste'));
    await waitFor(() => expect(bridge.methods['paste-item']).toHaveBeenCalledOnce());
    expect(bridge.methods['set-socket-count']).toHaveBeenNthCalledWith(1, 3);
    expect(bridge.methods['set-socket-count']).toHaveBeenNthCalledWith(2, 1);
    fireEvent.mouseDown(within(screen.getByTestId('aug-panel')).getAllByRole('combobox')[0]!);
    fireEvent.click(await screen.findByRole('option', { name: 'Wand' }));
    await waitFor(() => expect(bridge.methods['set-slot']).toHaveBeenCalledWith('Wand'));
  });

  it('shows notices, searches a looked up augment and closes on Escape', async () => {
    const close = vi.fn();
    const bridge = installFakeBridge(
      {},
      { state: () => stateView({ notice: 'An item can hold only 1 Soul Core of Jiquani.' }) },
    );
    render(close);
    expect(await screen.findByText('An item can hold only 1 Soul Core of Jiquani.')).toBeTruthy();
    bridge.methods.state = () => stateView({ lookup: { name: 'Greater Desert Rune', seq: 1 } });
    act(() => bridge.emitPlugin('augments', 'changed', null));
    await waitFor(() =>
      expect((screen.getByTestId('aug-search') as HTMLInputElement).value).toBe('Greater Desert Rune'),
    );
    expect(screen.queryByTestId('aug-row-RuneFire')).toBeNull();
    fireEvent.keyDown(screen.getByTestId('aug-search'), { key: 'Escape' });
    fireEvent.keyDown(screen.getByTestId('aug-search'), { key: 'Escape' });
    expect(close).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByTestId('aug-close'));
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('shows why game data is missing', async () => {
    installFakeBridge({}, { state: () => stateView({ problem: 'Game data is loading.', augments: [] }) });
    render();
    expect(await screen.findByText('Game data is loading.')).toBeTruthy();
  });
});
