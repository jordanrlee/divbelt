// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { HotkeysState } from '@divbelt/plugin-api/ui';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { addPreset, initialState, setSlot, type PresetState } from '../src/shared/presets';
import { RegexPanel } from '../src/ui/RegexPanel';

const hotkeys = (keys: Record<number, string | null>): HotkeysState => ({
  bindings: Object.entries(keys).map(([i, hotkey]) => ({
    id: `regex/slot-${Number(i) + 1}`,
    pluginId: 'regex',
    label: '',
    hotkey,
    defaultHotkey: hotkey,
    gameOnly: true,
  })),
  conflicts: [],
  failed: [],
});

const twoPresets = (): PresetState => {
  let s = addPreset(initialState('a'), 'b', 'Maps');
  s = setSlot(s, 'b', 0, { label: 'High tiers', regex: '"r 1[56]\\)"' });
  s = setSlot(s, 'b', 2, { label: 'Way too long', regex: `"${'x'.repeat(300)}"` });
  return s;
};

const props = { pluginId: 'regex', panelId: 'panel', props: null, openCount: 1, focusGame: vi.fn() };

const setup = (state = twoPresets(), view = { compact: false }) => {
  const methods = {
    state: vi.fn(() => state),
    view: vi.fn(() => view),
    apply: vi.fn(),
    activate: vi.fn(),
    'set-compact': vi.fn(),
  };
  const focus = vi.fn();
  const bridge = installFakeBridge(
    { 'hotkeys:get': () => hotkeys({ 0: 'Shift+1', 1: 'Shift+2', 2: null }), 'overlay:focus-game': focus },
    methods,
  );
  const close = vi.fn();
  renderWithTheme(<RegexPanel {...props} close={close} />);
  return { bridge, methods, focus, close };
};

describe('RegexPanel', () => {
  it('lists the active preset slots with labels, search text and hotkeys', async () => {
    setup();
    const row = await screen.findByTestId('regex-slot-1');
    expect(within(row).getByText('High tiers')).toBeTruthy();
    expect(within(row).getByText('"r 1[56]\\)"')).toBeTruthy();
    expect(within(row).getByText('Shift+1')).toBeTruthy();
    expect(within(screen.getByTestId('regex-slot-2')).getByText('Empty slot')).toBeTruthy();
    expect(screen.getAllByTestId(/^regex-slot-\d$/)).toHaveLength(8);
  });

  it('focuses the game and then applies the slot once', async () => {
    const { methods, focus, bridge } = setup();
    fireEvent.click(await screen.findByTestId('regex-apply-1'));
    await waitFor(() => expect(methods.apply).toHaveBeenCalledOnce());
    expect(methods.apply).toHaveBeenCalledWith(0);
    expect(focus).toHaveBeenCalledOnce();
    const order = bridge.calls.map(([c, a]) => (c === 'plugin:invoke' ? (a[1] as string) : c));
    expect(order.indexOf('overlay:focus-game')).toBeLessThan(order.indexOf('apply'));
  });

  it('disables Apply on empty slots', async () => {
    setup();
    const button = (await screen.findByTestId('regex-apply-2')) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('flags a slot above the search length limit in red', async () => {
    setup();
    const over = await screen.findByTestId('regex-over-3');
    expect(within(over).getByText('302')).toBeTruthy();
    expect(getComputedStyle(over).visibility).toBe('visible');
    expect(getComputedStyle(screen.getByTestId('regex-over-1')).visibility).toBe('hidden');
  });

  it('switches the active preset from the picker', async () => {
    const { methods } = setup();
    await screen.findByTestId('regex-slot-1');
    fireEvent.mouseDown(screen.getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: 'General' }));
    await waitFor(() => expect(methods.activate).toHaveBeenCalledWith('a'));
  });

  it('reloads when the presets change', async () => {
    const { bridge, methods } = setup();
    await screen.findByText('High tiers');
    methods.state.mockReturnValue(setSlot(twoPresets(), 'b', 0, { label: 'Renamed', regex: '"x"' }));
    act(() => bridge.emitPlugin('regex', 'changed', null));
    expect(await screen.findByText('Renamed')).toBeTruthy();
  });

  it('toggles compact view, which hides the search text', async () => {
    const { methods } = setup(twoPresets(), { compact: true });
    await screen.findByText('High tiers');
    expect(screen.queryByText('"r 1[56]\\)"')).toBeNull();
    fireEvent.click(screen.getByTestId('regex-compact'));
    await waitFor(() => expect(methods['set-compact']).toHaveBeenCalledWith(false));
  });

  it('closes from the X', async () => {
    const { close } = setup();
    fireEvent.click(await screen.findByTestId('regex-close'));
    expect(close).toHaveBeenCalledOnce();
  });
});
