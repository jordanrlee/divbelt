import { toolSink } from '@divbelt/plugin-api/testing';
import { describe, expect, it, vi } from 'vitest';
import type { MainContext } from '@divbelt/plugin-api';
import { exportBackup, importBackup, kvStore, openDb, resetNamespace } from '@divbelt/storage';
import { wire } from '../src/main/index';
import { NotesStore } from '../src/main/notes-store';
import { BODY_MAX, TITLE_MAX, type Note, type NotesState } from '../src/shared/types';

const fresh = () => {
  const db = openDb(':memory:');
  let t = 1000;
  return { db, notes: new NotesStore(kvStore(db, 'notes'), () => ++t) };
};

describe('NotesStore', () => {
  it('creates notes in list order and edits them', () => {
    const { notes } = fresh();
    const a = notes.create('Act 1', '- [ ] Key');
    const b = notes.create('Maps');
    expect(notes.list().map((n) => n.title)).toEqual(['Act 1', 'Maps']);
    expect(b.sort).toBe(a.sort + 1);
    expect(b.id).not.toBe(a.id);
    const edited = notes.update(a.id, { body: 'changed' })!;
    expect(edited).toMatchObject({ title: 'Act 1', body: 'changed' });
    expect(edited.updatedAt).toBeGreaterThan(a.updatedAt);
    expect(notes.update(a.id, { title: 'Renamed' })!.body).toBe('changed');
    expect(notes.update(999, { title: 'x' })).toBeNull();
  });

  it('never reuses the id of a deleted note', () => {
    const { notes } = fresh();
    notes.create('A');
    const b = notes.create('B');
    notes.remove(b.id);
    expect(notes.create('C').id).toBeGreaterThan(b.id);
  });

  it('caps title and body length and normalises line ends', () => {
    const { notes } = fresh();
    const n = notes.create('t'.repeat(TITLE_MAX + 10), 'a\r\nb' + 'x'.repeat(BODY_MAX));
    expect(n.title).toHaveLength(TITLE_MAX);
    expect(n.body.startsWith('a\nb')).toBe(true);
    expect(n.body).toHaveLength(BODY_MAX);
  });

  it('toggles a checkbox line and refuses other lines', () => {
    const { notes } = fresh();
    const n = notes.create('List', 'Top\n- [ ] One');
    expect(notes.toggle(n.id, 1)).toBe(true);
    expect(notes.get(n.id)!.body).toBe('Top\n- [x] One');
    expect(notes.toggle(n.id, 0)).toBe(false);
    expect(notes.toggle(999, 1)).toBe(false);
  });

  it('moves notes up and down and stops at the ends', () => {
    const { notes } = fresh();
    const [a, b, c] = ['A', 'B', 'C'].map((t) => notes.create(t));
    expect(notes.move(c!.id, -1)).toBe(true);
    expect(notes.list().map((n) => n.title)).toEqual(['A', 'C', 'B']);
    expect(notes.move(a!.id, -1)).toBe(false);
    expect(notes.move(b!.id, 1)).toBe(false);
    expect(notes.move(a!.id, 1)).toBe(true);
    expect(notes.list().map((n) => [n.title, n.sort])).toEqual([
      ['C', 0],
      ['A', 1],
      ['B', 2],
    ]);
  });

  it('deletes notes and keeps them in the database', () => {
    const { db, notes } = fresh();
    const a = notes.create('A');
    notes.create('B');
    expect(notes.remove(a.id)).toBe(true);
    expect(notes.remove(a.id)).toBe(false);
    expect(new NotesStore(kvStore(db, 'notes')).list().map((n) => n.title)).toEqual(['B']);
  });

  it('skips broken rows instead of failing', () => {
    const db = openDb(':memory:');
    const kv = kvStore(db, 'notes');
    kv.set('notes', [{ id: 1, title: 'Good', body: '', updatedAt: 0 }, { id: 'x' }, null]);
    kv.set('activeId', 'nope');
    const notes = new NotesStore(kv);
    expect(notes.list().map((n) => n.title)).toEqual(['Good']);
    expect(notes.chosen()).toBeNull();
    kv.set('notes', 'not a list');
    expect(notes.list()).toEqual([]);
  });

  it('goes into backups and comes back on restore and leaves on tool reset', () => {
    const { db, notes } = fresh();
    notes.create('Keep me', '- [x] Done');
    notes.choose(1);
    const backup = exportBackup(db);
    resetNamespace(db, 'notes');
    expect(notes.list()).toEqual([]);
    importBackup(db, backup);
    expect(notes.list().map((n) => n.title)).toEqual(['Keep me']);
    expect(notes.chosen()).toBe(1);
  });
});

describe('wire', () => {
  const setup = () => {
    const db = openDb(':memory:');
    const handlers = new Map<string, (...a: unknown[]) => unknown>();
    const tools = toolSink();
    const hotkeys = new Map<string, () => void>();
    let open = false;
    const emit = vi.fn();
    const overlay = {
      open: vi.fn(() => void (open = true)),
      close: vi.fn(),
      toggle: vi.fn(() => void (open = !open)),
      isOpen: () => open,
    };
    const ctx = {
      store: kvStore(db, 'notes'),
      emit,
      overlay,
      handle: (m: string, fn: (...a: unknown[]) => unknown) => handlers.set(m, fn),
      tool: tools.tool,
      hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => {}) },
    } as unknown as MainContext;
    wire(ctx);
    const call = <T>(m: string, ...a: unknown[]) => handlers.get(m)!(...a) as T;
    return { tools, call, hotkeys, emit, overlay };
  };

  it('keeps the overlay choice and steps through notes with the hotkey', () => {
    const { call, hotkeys, emit, overlay } = setup();
    expect(call<NotesState>('state')).toEqual({ notes: [], activeId: null });
    expect(call('active')).toBeNull();
    const a = call<Note>('create', 'A');
    const b = call<Note>('create', 'B');
    expect(call<NotesState>('state').activeId).toBe(a.id);
    call('activate', b.id);
    expect(call<Note>('active').id).toBe(b.id);
    hotkeys.get('next')!();
    expect(call<Note>('active').id).toBe(a.id);
    expect(overlay.open).toHaveBeenCalledWith('panel');
    call('delete', a.id);
    expect(call<Note>('active').id).toBe(b.id);
    expect(emit).toHaveBeenCalledWith('changed');
  });

  it('toggles a checkbox from the overlay and the panel from the hotkey', () => {
    const { call, hotkeys, emit, overlay } = setup();
    const n = call<Note>('create', 'List');
    call('update', n.id, { body: '- [ ] One' });
    emit.mockClear();
    call('toggle', n.id, 0);
    expect(call<Note>('active').body).toBe('- [x] One');
    expect(emit).toHaveBeenCalledOnce();
    call('toggle', n.id, 5);
    expect(emit).toHaveBeenCalledOnce();
    hotkeys.get('toggle')!();
    expect(overlay.toggle).toHaveBeenCalledWith('panel');
  });
});

describe('Claude tools', () => {
  const setup = () => {
    const db = openDb(':memory:');
    const tools = toolSink();
    const emit = vi.fn();
    const ctx = {
      store: kvStore(db, 'notes'),
      emit,
      overlay: { open: vi.fn(), close: vi.fn(), toggle: vi.fn(), isOpen: () => false },
      handle: () => undefined,
      tool: tools.tool,
      hotkeys: { on: () => () => {} },
    } as unknown as MainContext;
    wire(ctx);
    return { tools, emit };
  };

  it('writes, appends to, lists and reads notes, and refreshes the page each time', async () => {
    const { tools, emit } = setup();
    expect(tools.names()).toEqual(['list', 'read', 'write']);
    expect(tools.def('write').access).toBe('change');
    const made = await tools.call<{ id: number }>('write', {
      title: 'Farming',
      body: '# Plan\n- [ ] Breach',
    });
    expect(emit).toHaveBeenCalledWith('changed');
    await tools.call('write', { id: made.id, body: '- [ ] Ritual', mode: 'append' });
    expect(await tools.call('read', { id: made.id })).toEqual({
      id: made.id,
      title: 'Farming',
      body: '# Plan\n- [ ] Breach\n\n- [ ] Ritual',
    });
    await tools.call('write', { id: made.id, body: 'new' });
    expect(await tools.call('list')).toEqual([
      expect.objectContaining({ id: made.id, title: 'Farming', characters: 3 }),
    ]);
    await expect(tools.call('read', { id: 99 })).rejects.toThrow(
      'There is no note 99. notes_list lists them.',
    );
    await expect(tools.call('write', { id: 99, body: 'x' })).rejects.toThrow(/There is no note 99/);
    await expect(tools.call('write', { id: made.id, body: 'x'.repeat(20001) })).rejects.toThrow();
  });
});
