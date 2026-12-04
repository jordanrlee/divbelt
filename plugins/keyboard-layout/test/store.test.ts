import { describe, expect, it, vi } from 'vitest';
import type { MainContext } from '@divbelt/plugin-api';
import { exportBackup, importBackup, kvStore, openDb, resetNamespace } from '@divbelt/storage';
import { wire } from '../src/main/index';
import { BindingsStore, cleanBinding } from '../src/main/bindings-store';
import { ACTION_MAX, NOTE_MAX, type KeyboardState } from '../src/shared/bindings';

const NS = 'keyboard-layout';
const fresh = () => {
  const db = openDb(':memory:');
  return { db, store: new BindingsStore(kvStore(db, NS)) };
};
const tag = (b: { key: string; layer: string; action: string }) => `${b.layer}+${b.key}:${b.action}`;

describe('cleanBinding', () => {
  it('trims text, caps length and drops what names no key or does nothing', () => {
    expect(cleanBinding({ key: 'Q', layer: '', action: '  Flask\n 1 ', note: ' full ' })).toEqual({
      key: 'Q',
      layer: '',
      action: 'Flask 1',
      note: 'full',
    });
    expect(
      cleanBinding({ key: 'Q', layer: 'Ctrl', action: 'a'.repeat(99), note: 'n'.repeat(999) }),
    ).toMatchObject({ action: 'a'.repeat(ACTION_MAX), note: 'n'.repeat(NOTE_MAX) });
    expect(cleanBinding({ key: 'Q', layer: '', action: 'x' })!.note).toBe('');
    expect(cleanBinding({ key: 'Nope', layer: '', action: 'x' })).toBeNull();
    expect(cleanBinding({ key: 'Q', layer: 'Shift+Ctrl', action: 'x' })).toBeNull();
    expect(cleanBinding({ key: 'Q', layer: '', action: '   ' })).toBeNull();
    expect(cleanBinding(null)).toBeNull();
  });
});

describe('BindingsStore', () => {
  it('adds, replaces on the same keys and removes', () => {
    const { store } = fresh();
    store.save({ key: 'Q', layer: '', action: 'Flask 1', note: '' });
    store.save({ key: 'W', layer: '', action: 'Flask 2', note: '' });
    store.save({ key: 'Q', layer: 'Ctrl', action: 'Other', note: '' });
    expect(store.list().map((b) => b.action)).toEqual(['Flask 1', 'Flask 2', 'Other']);
    store.save({ key: 'Q', layer: '', action: 'Life flask', note: 'big one' });
    expect(store.list().map((b) => b.action)).toEqual(['Life flask', 'Flask 2', 'Other']);
    expect(store.remove('Ctrl+Q')).toBe(true);
    expect(store.remove('Ctrl+Q')).toBe(false);
    expect(store.list().map((b) => b.action)).toEqual(['Life flask', 'Flask 2']);
    expect(store.save({ key: 'Q', layer: '', action: '' })).toBeNull();
  });

  it('moves an edited binding to new keys and keeps its place', () => {
    const { store } = fresh();
    store.save({ key: 'Q', layer: '', action: 'A', note: '' });
    store.save({ key: 'W', layer: '', action: 'B', note: '' });
    store.save({ key: 'E', layer: '', action: 'C', note: '' });
    store.save({ key: 'R', layer: 'Alt', action: 'B moved', note: '' }, 'W');
    expect(store.list().map(tag)).toEqual(['+Q:A', 'Alt+R:B moved', '+E:C']);
    store.save({ key: 'Q', layer: '', action: 'C over A', note: '' }, 'E');
    expect(store.list().map((b) => b.action)).toEqual(['C over A', 'B moved']);
  });

  it('skips broken and duplicate rows', () => {
    const db = openDb(':memory:');
    const kv = kvStore(db, NS);
    kv.set('bindings', [
      { key: 'Q', layer: '', action: 'Good', note: '' },
      { key: 'Q', layer: '', action: 'Duplicate', note: '' },
      { key: 1 },
      null,
    ]);
    expect(new BindingsStore(kv).list().map((b) => b.action)).toEqual(['Good']);
    kv.set('bindings', 'not a list');
    expect(new BindingsStore(kv).list()).toEqual([]);
  });

  it('goes into backups and leaves on tool reset', () => {
    const { db, store } = fresh();
    store.save({ key: 'Mouse4', layer: 'Shift', action: 'Portal', note: '' });
    const backup = exportBackup(db);
    resetNamespace(db, NS);
    expect(store.list()).toEqual([]);
    importBackup(db, backup);
    expect(store.list().map((b) => b.action)).toEqual(['Portal']);
  });
});

describe('wire', () => {
  const setup = () => {
    const db = openDb(':memory:');
    const handlers = new Map<string, (...a: unknown[]) => unknown>();
    const hotkeys = new Map<string, () => void>();
    const emit = vi.fn();
    const overlay = { open: vi.fn(), close: vi.fn(), toggle: vi.fn(), isOpen: () => false };
    const showAppPage = vi.fn();
    const bindings = [
      { id: `${NS}/toggle`, label: 'Show or hide the keyboard panel', hotkey: 'alt+k', pluginId: NS },
      { id: 'notes/next', label: 'Show the next note', hotkey: null, pluginId: 'notes' },
    ];
    const ctx = {
      store: kvStore(db, NS),
      emit,
      overlay,
      services: { hotkeyBindings: () => bindings, showAppPage },
      handle: (m: string, fn: (...a: unknown[]) => unknown) => handlers.set(m, fn),
      hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => {}) },
    } as unknown as MainContext;
    wire(ctx);
    const call = <T>(m: string, ...a: unknown[]) => handlers.get(m)!(...a) as T;
    return { call, hotkeys, emit, overlay, showAppPage };
  };

  it('serves bound tool hotkeys in canonical form and the game bindings', () => {
    const { call, emit } = setup();
    expect(call<KeyboardState>('state')).toEqual({
      tools: [
        { id: `${NS}/toggle`, pluginId: NS, label: 'Show or hide the keyboard panel', hotkey: 'Alt+K' },
      ],
      game: [],
    });
    call('save', { key: 'K', layer: 'Alt', action: 'Clash', note: '' });
    expect(emit).toHaveBeenCalledWith('changed');
    expect(call<KeyboardState>('state').game).toHaveLength(1);
    emit.mockClear();
    call('save', { key: 'K', layer: 'Alt', action: '' });
    call('remove', 'nothing');
    call('remove', 5);
    expect(emit).not.toHaveBeenCalled();
    call('remove', 'Alt+K');
    expect(emit).toHaveBeenCalledOnce();
    expect(call<KeyboardState>('state').game).toEqual([]);
  });

  it('opens the hotkey settings and toggles the panel', () => {
    const { call, hotkeys, overlay, showAppPage } = setup();
    call('open-hotkeys');
    expect(showAppPage).toHaveBeenCalledWith('settings');
    hotkeys.get('toggle')!();
    call('toggle-panel');
    expect(overlay.toggle).toHaveBeenCalledTimes(2);
    expect(overlay.toggle).toHaveBeenCalledWith('panel');
  });
});
