import { describe, expect, it, vi } from 'vitest';
import type { MainContext } from '@divbelt/plugin-api';
import { exportBackup, importBackup, kvStore, openDb, resetNamespace } from '@divbelt/storage';
import { wire } from '../src/main/index';
import { runAction, type LaunchServices } from '../src/main/actions';
import { LayoutStore } from '../src/main/layout-store';
import { activeLayout, initialState, setItems, type WheelItem, type WheelState } from '../src/shared/layouts';
import { manifest } from '../src/shared/manifest';

const PANELS = [
  { id: 'notes/panel', title: 'Notes', pluginId: 'notes' },
  { id: 'selection-wheel/wheel', title: 'Selection wheel', pluginId: 'selection-wheel' },
];

const fakeServices = () => ({
  openPanel: vi.fn(),
  listPanels: vi.fn(() => PANELS),
  showAppPage: vi.fn(),
  openExternal: vi.fn(async () => undefined),
});

describe('runAction', () => {
  it('opens a panel of another tool', async () => {
    const s = fakeServices();
    expect(await runAction(s, { kind: 'panel', panelId: 'notes/panel' })).toEqual({
      ok: true,
      kind: 'panel',
    });
    expect(s.openPanel).toHaveBeenCalledWith('notes/panel');
  });

  it('refuses a panel that is gone and the wheel itself', async () => {
    const s = fakeServices();
    for (const panelId of ['price-check/panel', 'selection-wheel/wheel', ''])
      expect(await runAction(s, { kind: 'panel', panelId })).toEqual({ ok: false, reason: 'no-panel' });
    expect(s.openPanel).not.toHaveBeenCalled();
  });

  it('shows an app page and refuses an unknown one', async () => {
    const s = fakeServices();
    expect(await runAction(s, { kind: 'page', page: 'tool:notes/notes' })).toEqual({
      ok: true,
      kind: 'page',
    });
    expect(s.showAppPage).toHaveBeenCalledWith('tool:notes/notes');
    expect(await runAction(s, { kind: 'page', page: 'nowhere' })).toEqual({ ok: false, reason: 'bad-page' });
    expect(s.showAppPage).toHaveBeenCalledOnce();
  });

  it('opens an https link from the main side', async () => {
    const s = fakeServices();
    expect(await runAction(s, { kind: 'url', url: 'https://www.poe2wiki.net/' })).toEqual({
      ok: true,
      kind: 'url',
    });
    expect(s.openExternal).toHaveBeenCalledWith('https://www.poe2wiki.net/');
  });

  it('refuses links that are not https', async () => {
    const s = fakeServices();
    for (const url of [
      'http://example.com',
      'file:///C:/x.exe',
      'javascript:alert(1)',
      'https://',
      'ms-settings:',
    ])
      expect(await runAction(s, { kind: 'url', url }), url).toEqual({ ok: false, reason: 'bad-url' });
    expect(s.openExternal).not.toHaveBeenCalled();
  });

  it('reports a link that fails to open and a missing slice', async () => {
    const s: LaunchServices = {
      ...fakeServices(),
      openExternal: vi.fn(async () => Promise.reject(new Error('x'))),
    };
    expect(await runAction(s, { kind: 'url', url: 'https://a.com' })).toEqual({
      ok: false,
      reason: 'failed',
    });
    expect(await runAction(s, undefined)).toEqual({ ok: false, reason: 'no-slice' });
  });
});

describe('LayoutStore', () => {
  it('starts with the initial layout and keeps it', () => {
    const db = openDb(':memory:');
    const store = new LayoutStore(kvStore(db, 'selection-wheel'), () => 36);
    const s = store.get();
    expect(s).toEqual(initialState('l10'));
    expect(new LayoutStore(kvStore(db, 'selection-wheel'), () => 99).get()).toEqual(s);
  });

  it('repairs what it saves and keeps the old state on junk', () => {
    const db = openDb(':memory:');
    const store = new LayoutStore(kvStore(db, 'selection-wheel'));
    const before = store.get();
    expect(store.save({ layouts: 'nope' })).toBeNull();
    expect(store.get()).toEqual(before);
    const saved = store.save({ layouts: [{ id: 'x', name: 'X', items: [] }], activeId: 'x' })!;
    expect(saved.layouts[0]!.items).toHaveLength(2);
    expect(store.get()).toEqual(saved);
  });

  it('goes into backups, comes back on restore and leaves on tool reset', () => {
    const db = openDb(':memory:');
    const store = new LayoutStore(kvStore(db, 'selection-wheel'), () => 1);
    store.save({ layouts: [{ id: 'keep', name: 'Keep me', items: [] }], activeId: 'keep' });
    const backup = exportBackup(db);
    resetNamespace(db, 'selection-wheel');
    expect(store.get().layouts[0]!.name).toBe('Main');
    importBackup(db, backup);
    expect(store.get().layouts[0]!.name).toBe('Keep me');
  });
});

describe('wire', () => {
  const setup = (settings: Record<string, unknown> = { iconsOnly: false, takeFocus: true }) => {
    const db = openDb(':memory:');
    const handlers = new Map<string, (...a: unknown[]) => unknown>();
    const hotkeys = new Map<string, () => void>();
    const open = new Set<string>();
    const services = fakeServices();
    const overlay = {
      open: vi.fn((id: string) => void open.add(id)),
      close: vi.fn((id: string) => void open.delete(id)),
      toggle: vi.fn(),
      isOpen: (id: string) => open.has(id),
    };
    const emit = vi.fn();
    const ctx = {
      store: kvStore(db, 'selection-wheel'),
      emit,
      overlay,
      services,
      settings: { get: () => settings, onChange: () => () => {} },
      handle: (m: string, fn: (...a: unknown[]) => unknown) => handlers.set(m, fn),
      hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => {}) },
    } as unknown as MainContext;
    wire(ctx);
    const call = <T>(m: string, ...a: unknown[]) => handlers.get(m)!(...a) as T;
    return { call, hotkeys, overlay, open, services, emit };
  };

  it('declares the hotkey and both wheel panels centered on the cursor', () => {
    expect(manifest.hotkeys).toEqual([
      { id: 'toggle', label: 'Open the selection wheel', default: 'Ctrl+Space' },
    ]);
    expect(manifest.panels!.map((p) => [p.id, p.anchor, p.interactive, p.transient, p.takesFocus])).toEqual([
      ['wheel', 'cursor-center', true, true, true],
      ['wheel-quiet', 'cursor-center', true, true, false],
    ]);
  });

  it('toggles the focus wheel or the quiet wheel by the setting', () => {
    const focus = setup();
    focus.hotkeys.get('toggle')!();
    expect([...focus.open]).toEqual(['wheel']);
    focus.hotkeys.get('toggle')!();
    expect([...focus.open]).toEqual([]);

    const quiet = setup({ takeFocus: false });
    quiet.hotkeys.get('toggle')!();
    expect([...quiet.open]).toEqual(['wheel-quiet']);
    quiet.hotkeys.get('toggle')!();
    expect(quiet.open.size).toBe(0);
  });

  it('runs a slice of the active layout and closes the wheel', async () => {
    const { call, hotkeys, open, services } = setup();
    hotkeys.get('toggle')!();
    const items: WheelItem[] = [
      { label: 'Notes', icon: 'note', action: { kind: 'panel', panelId: 'notes/panel' } },
      { label: 'Http', icon: 'link', action: { kind: 'url', url: 'http://bad.example' } },
    ];
    const s = call<WheelState>('state');
    call('save', setItems(s, s.activeId, items));
    expect(await call('run', 1)).toEqual({ ok: false, reason: 'bad-url' });
    expect(open.has('wheel')).toBe(true);
    expect(await call('run', 0)).toEqual({ ok: true, kind: 'panel' });
    expect(services.openPanel).toHaveBeenCalledWith('notes/panel');
    expect(open.has('wheel')).toBe(false);
    expect(await call('run', 9)).toEqual({ ok: false, reason: 'no-slice' });
  });

  it('saves repaired layouts, pushes them to the panel and lists other tools panels', () => {
    const { call, emit } = setup();
    const saved = call<WheelState>('save', { layouts: [{ id: 'z', name: 'Z', items: [] }], activeId: 'z' });
    expect(activeLayout(saved).items).toHaveLength(2);
    expect(emit).toHaveBeenCalledWith('changed', saved);
    expect(call<WheelState>('state')).toEqual(saved);
    emit.mockClear();
    expect(call<WheelState>('save', 'junk')).toEqual(saved);
    expect(emit).not.toHaveBeenCalled();
    expect(call('panels')).toEqual([PANELS[0]]);
  });
});
