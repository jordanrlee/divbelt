import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { manifest } from '../shared/manifest';
import { nextNoteId, resolveActive, type Note, type NotePatch, type NotesState } from '../shared/types';
import { NotesStore } from './notes-store';
import { addNotesTools } from './tools';

const PANEL = 'panel';

/** Wires the notes store, the overlay choice and the hotkeys to a plugin context. */
export function wire(ctx: MainContext): void {
  const notes = new NotesStore(ctx.store);
  const activeId = (list: Note[]) => resolveActive(list, notes.chosen());
  const changed = () => ctx.emit('changed');
  const setActive = (id: number | null) => {
    notes.choose(id);
    changed();
  };

  ctx.handle('state', (): NotesState => {
    const list = notes.list();
    return { notes: list, activeId: activeId(list) };
  });
  ctx.handle('active', () => {
    const id = activeId(notes.list());
    return id === null ? null : notes.get(id);
  });
  ctx.handle('create', (title: string) => {
    const n = notes.create(typeof title === 'string' ? title : '');
    changed();
    return n;
  });
  ctx.handle('update', (id: number, patch: NotePatch) => {
    const n = notes.update(id, {
      title: typeof patch?.title === 'string' ? patch.title : undefined,
      body: typeof patch?.body === 'string' ? patch.body : undefined,
    });
    if (n) changed();
    return n;
  });
  ctx.handle('delete', (id: number) => {
    if (notes.remove(id)) changed();
  });
  ctx.handle('move', (id: number, delta: number) => {
    if (notes.move(id, delta < 0 ? -1 : 1)) changed();
  });
  ctx.handle('activate', (id: number) => setActive(Number.isInteger(id) ? id : null));
  ctx.handle('toggle', (id: number, line: number) => {
    if (notes.toggle(id, line)) changed();
  });
  ctx.handle('toggle-panel', () => ctx.overlay.toggle(PANEL));
  addNotesTools(ctx, notes, changed);

  ctx.hotkeys.on('toggle', () => ctx.overlay.toggle(PANEL));
  ctx.hotkeys.on('next', () => {
    const list = notes.list();
    setActive(nextNoteId(list, activeId(list)));
    if (!ctx.overlay.isOpen(PANEL)) ctx.overlay.open(PANEL);
  });
}

export default definePlugin({ manifest, activate: wire });
