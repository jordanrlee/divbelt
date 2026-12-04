// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { KeyboardState } from '../src/shared/bindings';
import { KeyboardPanel } from '../src/ui/KeyboardPanel';

const PLUGIN = 'keyboard-layout';
const state = (over: Partial<KeyboardState> = {}): KeyboardState => ({
  tools: [
    { id: 'notes/toggle', pluginId: 'notes', label: 'Show or hide the notes panel', hotkey: 'Alt+N' },
    { id: 'notes/drop', pluginId: 'notes', label: 'Clash', hotkey: 'Ctrl+D' },
  ],
  game: [
    { key: 'Q', layer: '', action: 'Life flask', note: '' },
    { key: 'D', layer: 'Ctrl', action: 'Drop item', note: '' },
    { key: 'Mouse4', layer: '', action: 'Dodge', note: 'roll' },
  ],
  ...over,
});
const channels = {
  'plugins:list': () => [{ manifest: { id: 'notes', name: 'Notes' }, enabled: true, error: null }],
};
const props = { pluginId: PLUGIN, panelId: 'panel', props: null, openCount: 1 };
const kind = (id: string) => screen.getByTestId(`kb-key-${id}`).getAttribute('data-kind');
const text = (id: string) => screen.getByTestId(`kb-key-text-${id}`).textContent;

describe('KeyboardPanel', () => {
  it('fills keys by what they do with no modifier held', async () => {
    installFakeBridge(channels, { state: () => state() });
    renderWithTheme(<KeyboardPanel {...props} close={vi.fn()} focusGame={vi.fn()} />);
    await waitFor(() => expect(kind('Q')).toBe('game'));
    expect(text('Q')).toBe('Life flask');
    expect(kind('Mouse4')).toBe('game');
    expect(text('Mouse4')).toBe('Dodge');
    expect(kind('N')).toBe('none');
    expect(kind('D')).toBe('none');
    expect(screen.getByTestId('kb-legend').textContent).toContain('Both on one key');
  });

  it('switches layers with the modifier toggle and gives focus back to the game', async () => {
    const focusGame = vi.fn();
    installFakeBridge(channels, { state: () => state() });
    renderWithTheme(<KeyboardPanel {...props} close={vi.fn()} focusGame={focusGame} />);
    await waitFor(() => expect(kind('Q')).toBe('game'));
    fireEvent.click(screen.getByTestId('kb-panel-layer-Alt'));
    expect(focusGame).toHaveBeenCalledOnce();
    expect(screen.getByTestId('kb-panel-layer-Alt').getAttribute('aria-pressed')).toBe('true');
    expect(kind('N')).toBe('tool');
    expect(text('N')).toBe('Notes: Show or hide the notes panel');
    expect(kind('Q')).toBe('none');
    expect(kind('AltLeft')).toBe('held');
    fireEvent.click(screen.getByTestId('kb-panel-layer-Alt'));
    fireEvent.click(screen.getByTestId('kb-panel-layer-Ctrl'));
    expect(kind('D')).toBe('conflict');
    expect(text('D')).toBe('Drop item');
    expect(kind('N')).toBe('none');
  });

  it('lets clicks through except the modifier toggle and close', async () => {
    const close = vi.fn();
    installFakeBridge(channels, { state: () => state() });
    renderWithTheme(<KeyboardPanel {...props} close={close} focusGame={vi.fn()} />);
    await waitFor(() => expect(kind('Q')).toBe('game'));
    const hits = Array.from(document.querySelectorAll('[data-ek-hit]'));
    expect(hits).toHaveLength(4);
    expect(screen.getByTestId('kb-key-Q').closest('[data-ek-hit]')).toBeNull();
    expect(screen.getByTestId('kb-panel-close').closest('[data-ek-hit]')).toBeTruthy();
    fireEvent.click(screen.getByTestId('kb-panel-close'));
    expect(close).toHaveBeenCalledOnce();
  });

  it('reloads when the bindings or the app hotkeys change', async () => {
    const bridge = installFakeBridge(channels, { state: () => state() });
    renderWithTheme(<KeyboardPanel {...props} close={vi.fn()} focusGame={vi.fn()} />);
    await waitFor(() => expect(kind('Q')).toBe('game'));
    bridge.methods.state = () =>
      state({ tools: [{ id: 'notes/q', pluginId: 'notes', label: 'Q hotkey', hotkey: 'Q' }] });
    act(() => bridge.emit('hotkeys:state', { bindings: [], conflicts: [], failed: [] }));
    await waitFor(() => expect(kind('Q')).toBe('conflict'));
    bridge.methods.state = () => state({ game: [] });
    act(() => bridge.emitPlugin(PLUGIN, 'changed', null));
    await waitFor(() => expect(kind('Q')).toBe('none'));
  });
});
