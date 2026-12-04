// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { comboId, type GameBinding, type KeyboardState, type ToolHotkey } from '../src/shared/bindings';
import { KeyboardPage } from '../src/ui/KeyboardPage';

const PLUGIN = 'keyboard-layout';
const TOOLS: ToolHotkey[] = [
  { id: 'notes/toggle', pluginId: 'notes', label: 'Show or hide the notes panel', hotkey: 'Alt+N' },
];

/** A fake main side that keeps bindings in memory and pushes "changed" like the real one. */
function fakeKeyboard(initial: GameBinding[]) {
  let game = [...initial];
  const bridge = installFakeBridge(
    { 'plugins:list': () => [{ manifest: { id: 'notes', name: 'Notes' }, enabled: true, error: null }] },
    {
      state: (): KeyboardState => ({ tools: TOOLS, game }),
      save: vi.fn((b: GameBinding, replaces?: string) => {
        const combo = comboId(b.key, b.layer);
        game = [...game.filter((g) => ![combo, replaces].includes(comboId(g.key, g.layer))), b];
        changed();
        return b;
      }),
      remove: vi.fn((combo: string) => {
        game = game.filter((g) => comboId(g.key, g.layer) !== combo);
        changed();
      }),
      'open-hotkeys': vi.fn(),
      'toggle-panel': vi.fn(),
    },
  );
  const changed = () => queueMicrotask(() => bridge.emitPlugin(PLUGIN, 'changed', null));
  return { bridge, get: () => game };
}

const render = () => renderWithTheme(<KeyboardPage pluginId={PLUGIN} pageId="keyboard" />);
const input = (id: string) => screen.getByTestId(id) as HTMLInputElement;

describe('KeyboardPage', () => {
  it('adds a binding from a key on the diagram', async () => {
    const fake = fakeKeyboard([]);
    render();
    await screen.findByTestId('kb-tool-row-notes/toggle');
    expect(screen.queryByText('No bindings yet. Click a key on the diagram to add one.')).toBeNull();
    fireEvent.click(screen.getByTestId('kb-layer-Shift'));
    fireEvent.click(screen.getByTestId('kb-key-Mouse4'));
    expect(input('kb-key').value).toBe('Mouse4');
    expect(screen.getByTestId('kb-editor-layer-Shift').getAttribute('aria-pressed')).toBe('true');
    expect((screen.getByTestId('kb-save') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(input('kb-action'), { target: { value: 'Portal' } });
    fireEvent.change(input('kb-note'), { target: { value: 'town' } });
    fireEvent.click(screen.getByTestId('kb-save'));
    await waitFor(() =>
      expect(fake.bridge.methods.save).toHaveBeenCalledWith(
        { key: 'Mouse4', layer: 'Shift', action: 'Portal', note: 'town' },
        undefined,
      ),
    );
    const row = await screen.findByTestId('kb-row-Shift+Mouse4');
    expect(within(row).getByText('Shift+Back side button')).toBeTruthy();
    expect(within(row).getByText('town')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('kb-key-Mouse4').getAttribute('data-kind')).toBe('picked'));
    expect(screen.getByText('Edit binding')).toBeTruthy();
  });

  it('removes a binding after asking, and Escape keeps it', async () => {
    const fake = fakeKeyboard([{ key: 'Q', layer: '', action: 'Life flask', note: '' }]);
    render();
    fireEvent.click(await screen.findByTestId('kb-remove-Q'));
    expect(await screen.findByText('Remove "Life flask" from Q?')).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(fake.bridge.methods.remove).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('kb-remove-Q'));
    fireEvent.click(await screen.findByTestId('kb-confirm-remove'));
    await waitFor(() => expect(fake.bridge.methods.remove).toHaveBeenCalledWith('Q'));
    await waitFor(() => expect(screen.queryByTestId('kb-row-Q')).toBeNull());
    expect(fake.get()).toEqual([]);
  });

  it('edits a binding and its note from the list', async () => {
    const fake = fakeKeyboard([{ key: 'Q', layer: '', action: 'Life flask', note: '' }]);
    render();
    fireEvent.click(await screen.findByTestId('kb-edit-Q'));
    expect(input('kb-action').value).toBe('Life flask');
    fireEvent.change(input('kb-note'), { target: { value: 'refill at town' } });
    fireEvent.click(screen.getByTestId('kb-editor-layer-Ctrl'));
    fireEvent.click(screen.getByTestId('kb-save'));
    await waitFor(() =>
      expect(fake.bridge.methods.save).toHaveBeenCalledWith(
        { key: 'Q', layer: 'Ctrl', action: 'Life flask', note: 'refill at town' },
        'Q',
      ),
    );
    expect(await screen.findByTestId('kb-row-Ctrl+Q')).toBeTruthy();
    expect(screen.queryByTestId('kb-row-Q')).toBeNull();
  });

  it('shows tool hotkeys, warns on shared keys and opens the hotkey settings', async () => {
    const fake = fakeKeyboard([]);
    render();
    const row = await screen.findByTestId('kb-tool-row-notes/toggle');
    expect(within(row).getByText('Alt+N')).toBeTruthy();
    await waitFor(() => expect(within(row).getByText('Notes')).toBeTruthy());
    fireEvent.click(screen.getByTestId('kb-hotkeys-notes/toggle'));
    expect(fake.bridge.methods['open-hotkeys']).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByTestId('kb-layer-Alt'));
    expect(screen.getByTestId('kb-key-N').getAttribute('data-kind')).toBe('tool');
    fireEvent.click(screen.getByTestId('kb-key-N'));
    expect(screen.getByTestId('kb-clash').textContent).toContain(
      'Same keys as Notes: Show or hide the notes panel',
    );
    expect(getComputedStyle(screen.getByTestId('kb-clash')).visibility).toBe('visible');
    fireEvent.click(screen.getByTestId('kb-editor-hotkeys'));
    expect(fake.bridge.methods['open-hotkeys']).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByTestId('kb-clear'));
    expect(input('kb-key').value).toBe('');
    expect(getComputedStyle(screen.getByTestId('kb-clash')).visibility).toBe('hidden');
  });

  it('filters the bindings by keys, action, note and tool name', async () => {
    fakeKeyboard([
      { key: 'Q', layer: '', action: 'Life flask', note: 'refill at town' },
      { key: 'W', layer: '', action: 'Mana flask', note: '' },
    ]);
    render();
    const list = await screen.findByTestId('kb-list');
    await waitFor(() => expect(within(list).getAllByTestId(/^kb-(tool-)?row-/)).toHaveLength(3));
    fireEvent.change(input('kb-search'), { target: { value: 'flask town' } });
    expect(within(list).getAllByTestId(/^kb-(tool-)?row-/)).toHaveLength(1);
    expect(within(list).getByTestId('kb-row-Q')).toBeTruthy();
    fireEvent.change(input('kb-search'), { target: { value: 'notes alt+n' } });
    expect(within(list).getAllByTestId(/^kb-(tool-)?row-/)).toHaveLength(1);
    expect(within(list).getByTestId('kb-tool-row-notes/toggle')).toBeTruthy();
    fireEvent.change(input('kb-search'), { target: { value: 'mana notes' } });
    expect(within(list).getByText('Nothing matches the search.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('kb-search-clear'));
    expect(within(list).getAllByTestId(/^kb-(tool-)?row-/)).toHaveLength(3);
  });

  it('shows an empty list without tool hotkeys or bindings', async () => {
    installFakeBridge({}, { state: (): KeyboardState => ({ tools: [], game: [] }) });
    render();
    expect(await screen.findByText('No bindings yet. Click a key on the diagram to add one.')).toBeTruthy();
  });
});
