// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { resetIconStore } from '@divbelt/icons';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { Note } from '../src/shared/types';
import { NotesPanel } from '../src/ui/NotesPanel';

const note = (over: Partial<Note> = {}): Note => ({
  id: 3,
  title: 'Act 2',
  body: 'Before the boss\n- [ ] Get the key\n- [x] Open the gate',
  sort: 0,
  updatedAt: 0,
  ...over,
});

const settings = (over: Record<string, unknown> = {}) => ({
  'settings:get': () => ({ textSize: 15, showFrame: true, dock: 'right', ...over }),
});

afterEach(() => resetIconStore());

const props = { pluginId: 'notes', panelId: 'panel', props: null, openCount: 1 };

describe('NotesPanel', () => {
  it('shows the note with its checkboxes and progress', async () => {
    installFakeBridge(settings(), { active: () => note() });
    renderWithTheme(<NotesPanel {...props} close={vi.fn()} focusGame={vi.fn()} />);
    expect(await screen.findByText('Before the boss')).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: 'Get the key' }) as HTMLInputElement).checked).toBe(false);
    expect((screen.getByRole('checkbox', { name: 'Open the gate' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByTestId('notes-progress').textContent).toBe('1/2');
    expect(screen.getByText('Act 2')).toBeTruthy();
  });

  it('marks only the checkboxes and the frame as taking the mouse', async () => {
    installFakeBridge(settings(), { active: () => note() });
    renderWithTheme(<NotesPanel {...props} close={vi.fn()} focusGame={vi.fn()} />);
    await screen.findByText('Before the boss');
    const hits = Array.from(document.querySelectorAll('[data-ek-hit]'));
    expect(hits).toHaveLength(3);
    expect(hits[0]).toBe(screen.getByTestId('notes-frame'));
    expect(screen.getByRole('checkbox', { name: 'Get the key' }).closest('[data-ek-hit]')).toBeTruthy();
    expect(screen.getByText('Before the boss').closest('[data-ek-hit]')).toBeNull();
  });

  it('toggles a checkbox through the plugin and gives focus back to the game', async () => {
    const toggle = vi.fn();
    const focusGame = vi.fn();
    const bridge = installFakeBridge(settings(), { active: () => note(), toggle });
    renderWithTheme(<NotesPanel {...props} close={vi.fn()} focusGame={focusGame} />);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Get the key' }));
    await waitFor(() => expect(toggle).toHaveBeenCalledWith(3, 1));
    await waitFor(() => expect(focusGame).toHaveBeenCalled());

    bridge.methods.active = () => note({ body: 'Before the boss\n- [x] Get the key\n- [x] Open the gate' });
    act(() => bridge.emitPlugin('notes', 'changed', null));
    await waitFor(() => expect(screen.getByTestId('notes-progress').textContent).toBe('2/2'));
  });

  it('hides the frame when the setting is off and closes from the frame', async () => {
    const close = vi.fn();
    installFakeBridge(settings(), { active: () => note() });
    const { unmount } = renderWithTheme(<NotesPanel {...props} close={close} focusGame={vi.fn()} />);
    fireEvent.click(await screen.findByTestId('notes-close'));
    expect(close).toHaveBeenCalledOnce();
    unmount();

    installFakeBridge(settings({ showFrame: false }), { active: () => note() });
    renderWithTheme(<NotesPanel {...props} close={close} focusGame={vi.fn()} />);
    await screen.findByText('Before the boss');
    await waitFor(() => expect(screen.queryByTestId('notes-frame')).toBeNull());
    expect(document.querySelectorAll('[data-ek-hit]')).toHaveLength(2);
  });

  it('draws headings, color, icons, a table and charts, and only checkboxes take the mouse', async () => {
    const body = [
      '# Act 2',
      '**Boss** {#AF6025}unique{/} :star: :nope:',
      '---',
      '| Map | Div |',
      '|---|---:|',
      '| Crypt | 4 |',
      '```chart bar',
      'Divine: 2',
      'Exalted: 14',
      '```',
      '```chart line',
      'A: 1, 2, 3',
      'B: 3, 2, 1',
      '```',
      '- [ ] Done',
    ].join('\n');
    installFakeBridge(settings({ showFrame: false }), { active: () => note({ body }) });
    renderWithTheme(<NotesPanel {...props} close={vi.fn()} focusGame={vi.fn()} />);
    expect((await screen.findByTestId('note-h1')).textContent).toBe('Act 2');
    expect(getComputedStyle(screen.getByText('Boss')).fontWeight).toBe('800');
    expect(getComputedStyle(screen.getByTestId('note-color')).color).toBe('rgb(175, 96, 37)');
    expect(screen.getByTestId('note-icon-star')).toBeTruthy();
    expect(screen.getByText(/:nope:/)).toBeTruthy();
    expect(screen.getByTestId('note-divider')).toBeTruthy();
    expect(screen.getByTestId('note-table').querySelectorAll('td')).toHaveLength(2);
    expect(screen.getAllByTestId('note-bar')).toHaveLength(2);
    expect(screen.getAllByTestId('note-line')).toHaveLength(2);
    expect(screen.getByTestId('note-chart-legend').textContent).toBe('AB');
    const hits = Array.from(document.querySelectorAll('[data-ek-hit]'));
    expect(hits).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: 'Done' }).closest('[data-ek-hit]')).toBeTruthy();
  });

  it('shows a chart problem in words', async () => {
    installFakeBridge(settings(), { active: () => note({ body: '```chart pie\na: 1\n```' }) });
    renderWithTheme(<NotesPanel {...props} close={vi.fn()} focusGame={vi.fn()} />);
    expect((await screen.findByTestId('note-chart-error')).textContent).toBe(
      'Chart: Unknown chart type "pie". Use bar or line.',
    );
  });

  it('draws an uploaded icon by its pack key and keeps an unknown pack key as text', async () => {
    const src = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=';
    installFakeBridge(
      { ...settings(), 'icons:custom': () => [{ name: 'boss', src, addedAt: 1 }] },
      { active: () => note({ body: 'Kill :custom/boss: then :custom/gone:' }) },
    );
    renderWithTheme(<NotesPanel {...props} close={vi.fn()} focusGame={vi.fn()} />);
    const img = await screen.findByTestId('note-icon-custom-boss');
    expect(img.getAttribute('src')).toBe(src);
    expect(img.getAttribute('alt')).toBe('boss');
    expect(screen.getByText(/:custom\/gone:/)).toBeTruthy();
  });

  it('shows a hint when there is no note', async () => {
    installFakeBridge(settings(), { active: () => null });
    renderWithTheme(<NotesPanel {...props} close={vi.fn()} focusGame={vi.fn()} />);
    expect(await screen.findByText('No notes yet. Add one on the Notes page.')).toBeTruthy();
  });
});
