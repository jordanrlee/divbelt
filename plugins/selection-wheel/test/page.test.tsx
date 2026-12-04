// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PluginInfo } from '@divbelt/plugin-api/ui';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { activeLayout, initialState, type WheelState } from '../src/shared/layouts';
import { WheelPage } from '../src/ui/WheelPage';

const notesTool: PluginInfo = {
  enabled: true,
  error: null,
  manifest: {
    id: 'notes',
    name: 'Notes',
    description: '',
    icon: 'note',
    pages: [{ id: 'notes', title: 'Notes', icon: 'note' }],
  },
};

/** A fake main side that keeps the last saved state. */
const setup = (initial: WheelState = initialState('a')) => {
  let saved = initial;
  const save = vi.fn((s: WheelState) => (saved = s));
  installFakeBridge(
    { 'settings:get': () => ({ iconsOnly: false, takeFocus: true }), 'plugins:list': () => [notesTool] },
    {
      state: () => initial,
      save,
      panels: () => [{ id: 'notes/panel', title: 'Notes panel', pluginId: 'notes' }],
    },
  );
  renderWithTheme(<WheelPage pluginId="selection-wheel" pageId="editor" />);
  return { save, last: () => saved };
};

/** Opens a kit Select by its test id and clicks an option. */
const pick = (testId: string, option: string) => {
  const input = screen.getByTestId(testId);
  fireEvent.mouseDown(within(input.parentElement!).getByRole('combobox'));
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: option }));
};

const items = (s: WheelState, id?: string) =>
  (id ? s.layouts.find((l) => l.id === id)! : activeLayout(s)).items;

describe('WheelPage', () => {
  it('lists the slices and shows a live preview', async () => {
    setup();
    expect(await screen.findByTestId('wheel-row-5')).toBeTruthy();
    expect(
      within(screen.getByTestId('wheel-preview')).getAllByRole('button', { name: /./ }).length,
    ).toBeGreaterThan(4);
    expect(screen.getByTestId('wheel-slice-1').getAttribute('fill')).toBe('var(--ek-obs4)');
    fireEvent.click(screen.getByTestId('wheel-slice-3'));
    expect(screen.getByTestId('wheel-slice-3').getAttribute('fill')).toBe('var(--ek-obs4)');
    expect((screen.getByTestId('wheel-label') as HTMLInputElement).value).toBe('App home');
  });

  it('edits the label and the preview follows', async () => {
    const { last } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Slice 2: Wiki' }));
    fireEvent.change(screen.getByTestId('wheel-label'), { target: { value: 'Game wiki' } });
    await waitFor(() => expect(items(last())[1]!.label).toBe('Game wiki'));
    expect(screen.getByTestId('wheel-slice-2').getAttribute('aria-label')).toBe('Game wiki');
  });

  it('adds, moves and removes slices within 2 to 8', async () => {
    const { last } = setup();
    fireEvent.click(await screen.findByTestId('wheel-add-slice'));
    await waitFor(() => expect(items(last())).toHaveLength(6));
    expect(screen.getByTestId('wheel-slice-6')).toBeTruthy();
    expect((screen.getByTestId('wheel-label') as HTMLInputElement).value).toBe('New slice');
    fireEvent.click(screen.getByTestId('wheel-up-6'));
    await waitFor(() => expect(items(last())[4]!.label).toBe('New slice'));
    fireEvent.click(screen.getByTestId('wheel-delete-5'));
    await waitFor(() => expect(items(last())).toHaveLength(5));
    expect(items(last()).map((i) => i.label)).not.toContain('New slice');
    fireEvent.click(screen.getByTestId('wheel-add-slice'));
    fireEvent.click(screen.getByTestId('wheel-add-slice'));
    fireEvent.click(screen.getByTestId('wheel-add-slice'));
    await waitFor(() => expect(items(last())).toHaveLength(8));
    expect((screen.getByTestId('wheel-add-slice') as HTMLButtonElement).disabled).toBe(true);
  });

  it('sets the icon and each kind of action from the lists', async () => {
    const { last } = setup();
    await screen.findByTestId('wheel-row-1');
    pick('wheel-icon', 'Gem');
    await waitFor(() => expect(items(last())[0]!.icon).toBe('gem'));
    pick('wheel-kind', 'Open a tool panel');
    await waitFor(() => expect(items(last())[0]!.action).toEqual({ kind: 'panel', panelId: 'notes/panel' }));
    expect(screen.getByTestId('wheel-panel-target')).toBeTruthy();
    pick('wheel-kind', 'Open an app page');
    pick('wheel-page-target', 'Notes');
    await waitFor(() => expect(items(last())[0]!.action).toEqual({ kind: 'page', page: 'tool:notes/notes' }));
    pick('wheel-kind', 'Open a web link');
    fireEvent.change(screen.getByTestId('wheel-url'), { target: { value: 'http://bad.example' } });
    expect(await screen.findByText('Use a link that starts with https://')).toBeTruthy();
    fireEvent.change(screen.getByTestId('wheel-url'), { target: { value: 'https://good.example' } });
    await waitFor(() =>
      expect(items(last())[0]!.action).toEqual({ kind: 'url', url: 'https://good.example' }),
    );
    expect(screen.queryByText('Use a link that starts with https://')).toBeNull();
  });

  it('adds a layout, uses it in the wheel and deletes it after asking', async () => {
    const { last } = setup();
    fireEvent.click(await screen.findByTestId('wheel-add-layout'));
    await waitFor(() => expect(last().layouts).toHaveLength(2));
    const added = last().layouts[1]!;
    expect(items(last(), added.id)).toHaveLength(2);
    expect((screen.getByTestId('wheel-layout-name') as HTMLInputElement).value).toBe('Layout 2');
    fireEvent.change(screen.getByTestId('wheel-layout-name'), { target: { value: 'Bossing' } });
    fireEvent.click(screen.getByTestId('wheel-use'));
    await waitFor(() => expect(last().activeId).toBe(added.id));
    expect(last().layouts[1]!.name).toBe('Bossing');

    fireEvent.click(screen.getByTestId('wheel-delete-layout'));
    expect(await screen.findByText('Delete "Bossing" for good?')).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(last().layouts).toHaveLength(2);
    fireEvent.click(screen.getByTestId('wheel-delete-layout'));
    fireEvent.click(await screen.findByTestId('wheel-confirm-delete'));
    await waitFor(() => expect(last().layouts).toHaveLength(1));
    expect(last().activeId).toBe('a');
    expect((screen.getByTestId('wheel-delete-layout') as HTMLButtonElement).disabled).toBe(true);
  });

  it('switches the layout being edited without changing the one in use', async () => {
    const s = initialState('a');
    s.layouts.push({ id: 'b', name: 'Second', items: [items(s)[0]!, items(s)[1]!] });
    const { save } = setup(s);
    await screen.findByTestId('wheel-row-5');
    pick('wheel-layout', 'Second');
    await waitFor(() => expect(screen.queryByTestId('wheel-row-3')).toBeNull());
    expect(screen.getByTestId('wheel-slice-2')).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });
});
