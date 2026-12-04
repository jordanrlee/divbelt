// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { Note, NotesState } from '../src/shared/types';
import { NotesPage } from '../src/ui/NotesPage';

const note = (id: number, title: string, body = ''): Note => ({ id, title, body, sort: id, updatedAt: 0 });

/** A fake main side that keeps notes in memory and pushes "changed" like the real one. */
function fakeNotes(initial: Note[]) {
  let notes = [...initial];
  let activeId: number | null = notes[0]?.id ?? null;
  let next = 100;
  const bridge = installFakeBridge(
    {},
    {
      state: (): NotesState => ({ notes, activeId }),
      create: vi.fn(() => {
        const n = note(next++, '');
        notes = [...notes, n];
        changed();
        return n;
      }),
      update: vi.fn((id: number, patch: Partial<Note>) => {
        notes = notes.map((n) => (n.id === id ? { ...n, ...patch } : n));
        changed();
        return notes.find((n) => n.id === id);
      }),
      delete: vi.fn((id: number) => {
        notes = notes.filter((n) => n.id !== id);
        changed();
      }),
      move: vi.fn(),
      activate: vi.fn((id: number) => {
        activeId = id;
        changed();
      }),
      'toggle-panel': vi.fn(),
    },
  );
  const changed = () => queueMicrotask(() => bridge.emitPlugin('notes', 'changed', null));
  return {
    bridge,
    get: () => notes,
    setBody: (id: number, body: string) => {
      notes = notes.map((n) => (n.id === id ? { ...n, body } : n));
      changed();
    },
  };
}

const render = () => renderWithTheme(<NotesPage pluginId="notes" pageId="notes" />);

describe('NotesPage', () => {
  it('lists notes and edits the selected one', async () => {
    const fake = fakeNotes([note(1, 'Act 1', '- [x] Key\n- [ ] Boss'), note(2, 'Maps')]);
    render();
    expect(await screen.findByTestId('notes-row-1')).toBeTruthy();
    expect(within(screen.getByTestId('notes-row-1')).getByText('1/2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Maps' }));
    const title = (await screen.findByTestId('notes-title')) as HTMLInputElement;
    await waitFor(() => expect(title.value).toBe('Maps'));
    fireEvent.change(title, { target: { value: 'Maps to run' } });
    fireEvent.change(screen.getByTestId('notes-body'), { target: { value: '- [ ] Tower' } });
    await waitFor(() => expect(fake.bridge.methods.update).toHaveBeenCalledOnce());
    expect(fake.bridge.methods.update).toHaveBeenCalledWith(2, { title: 'Maps to run', body: '- [ ] Tower' });
    await waitFor(() => expect(within(screen.getByTestId('notes-row-2')).getByText('0/1')).toBeTruthy());
  });

  it('takes a checkbox toggled in the overlay into the editor', async () => {
    const fake = fakeNotes([note(1, 'Act 1', '- [ ] Key')]);
    render();
    const body = (await screen.findByTestId('notes-body')) as HTMLTextAreaElement;
    await waitFor(() => expect(body.value).toBe('- [ ] Key'));
    act(() => fake.setBody(1, '- [x] Key'));
    await waitFor(() => expect(body.value).toBe('- [x] Key'));
  });

  it('adds a note and selects it', async () => {
    const fake = fakeNotes([note(1, 'Act 1')]);
    render();
    fireEvent.click(await screen.findByTestId('notes-add'));
    await waitFor(() => expect(fake.bridge.methods.create).toHaveBeenCalledOnce());
    expect(await screen.findByTestId('notes-row-100')).toBeTruthy();
    await waitFor(() => expect((screen.getByTestId('notes-title') as HTMLInputElement).value).toBe(''));
  });

  it('picks the overlay note and reorders', async () => {
    const fake = fakeNotes([note(1, 'Act 1'), note(2, 'Maps')]);
    render();
    await screen.findByTestId('notes-row-2');
    expect(getComputedStyle(screen.getByTestId('notes-shown-1')).visibility).toBe('visible');
    expect(getComputedStyle(screen.getByTestId('notes-shown-2')).visibility).toBe('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Maps' }));
    fireEvent.click(await screen.findByTestId('notes-show'));
    await waitFor(() => expect(fake.bridge.methods.activate).toHaveBeenCalledWith(2));
    fireEvent.click(screen.getByTestId('notes-up-2'));
    expect(fake.bridge.methods.move).toHaveBeenCalledWith(2, -1);
  });

  it('asks before deleting and can be dismissed with Escape', async () => {
    const fake = fakeNotes([note(1, 'Act 1'), note(2, 'Maps')]);
    render();
    fireEvent.click(await screen.findByTestId('notes-editor-delete'));
    expect(await screen.findByText('Delete "Act 1" for good?')).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(fake.bridge.methods.delete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('notes-editor-delete'));
    fireEvent.click(await screen.findByTestId('notes-confirm-delete'));
    await waitFor(() => expect(fake.bridge.methods.delete).toHaveBeenCalledWith(1));
    await waitFor(() => expect(screen.queryByTestId('notes-row-1')).toBeNull());
  });

  it('formats and inserts from the toolbar and saves the result', async () => {
    const fake = fakeNotes([note(1, 'Act 1', 'boss')]);
    render();
    const body = (await screen.findByTestId('notes-body')) as HTMLTextAreaElement;
    await waitFor(() => expect(body.value).toBe('boss'));
    body.setSelectionRange(0, 4);
    fireEvent.click(screen.getByTestId('notes-tool-bold'));
    expect(body.value).toBe('**boss**');
    expect(body.value.slice(body.selectionStart, body.selectionEnd)).toBe('boss');

    fireEvent.click(screen.getByTestId('notes-tool-heading'));
    expect(body.value).toBe('# **boss**');

    body.setSelectionRange(body.value.length, body.value.length);
    fireEvent.click(screen.getByTestId('notes-tool-check'));
    expect(body.value).toBe('- [ ] # **boss**');

    body.setSelectionRange(body.value.length, body.value.length);
    fireEvent.click(screen.getByTestId('notes-tool-divider'));
    fireEvent.click(screen.getByTestId('notes-tool-table'));
    expect(body.value).toBe(
      '- [ ] # **boss**\n---\n| Item | Count | Note |\n|---|---:|---|\n|  |  |  |\n|  |  |  |\n',
    );
    expect(body.selectionStart).toBe(body.value.length);

    fireEvent.click(screen.getByTestId('notes-tool-chart'));
    fireEvent.click(await screen.findByTestId('notes-chart-line'));
    expect(body.value).toContain('\n```chart line\ntitle: Maps per hour\n');
    await waitFor(() => expect(fake.get()[0]!.body).toBe(body.value));
  });

  it('colors the selection with the picker and inserts an icon from search', async () => {
    fakeNotes([note(1, 'Act 1', 'loot')]);
    render();
    const body = (await screen.findByTestId('notes-body')) as HTMLTextAreaElement;
    await waitFor(() => expect(body.value).toBe('loot'));
    body.setSelectionRange(0, 4);
    fireEvent.click(screen.getByTestId('notes-tool-color'));
    fireEvent.click(await screen.findByTestId('notes-color-preset-rare'));
    fireEvent.click(screen.getByTestId('notes-color-save'));
    expect(body.value).toBe('{#FFFF77}loot{/}');

    body.setSelectionRange(0, 0);
    fireEvent.click(screen.getByTestId('notes-tool-icon'));
    fireEvent.change(await screen.findByTestId('notes-icons-search'), { target: { value: 'divine' } });
    expect(screen.queryByTestId('notes-icons-star')).toBeNull();
    fireEvent.click(screen.getByTestId('notes-icons-diamond'));
    expect(body.value).toBe(':diamond:{#FFFF77}loot{/}');
  });

  it('previews the note and checks a box from the preview', async () => {
    const fake = fakeNotes([note(1, 'Act 1', '# Plan\n- [ ] Key\n| a | b |')]);
    render();
    await waitFor(() =>
      expect((screen.getByTestId('notes-body') as HTMLTextAreaElement).value).toContain('Plan'),
    );
    fireEvent.click(screen.getByTestId('notes-mode-preview'));
    const preview = await screen.findByTestId('notes-preview');
    expect(within(preview).getByTestId('note-h1').textContent).toBe('Plan');
    expect(within(preview).getByTestId('note-table')).toBeTruthy();
    expect(screen.getByTestId('notes-tool-bold').hasAttribute('disabled')).toBe(true);
    fireEvent.click(within(preview).getByRole('checkbox', { name: 'Key' }));
    await waitFor(() => expect(fake.get()[0]!.body).toBe('# Plan\n- [x] Key\n| a | b |'));
    fireEvent.click(screen.getByTestId('notes-mode-write'));
    await waitFor(() => expect(screen.queryByTestId('notes-preview')).toBeNull());
  });

  it('shows an empty list', async () => {
    fakeNotes([]);
    render();
    expect(await screen.findByText('No notes yet. Add one with the plus button.')).toBeTruthy();
  });
});
