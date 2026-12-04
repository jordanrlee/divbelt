import { describe, expect, it, vi } from 'vitest';
import type { MainContext } from '@divbelt/plugin-api';
import { toolSink } from '@divbelt/plugin-api/testing';
import { kvStore, openDb } from '@divbelt/storage';
import { wire } from '../src/main/index';
import { PresetStore } from '../src/main/presets-store';
import { manifest } from '../src/shared/manifest';
import {
  activePreset,
  activeSlotRegex,
  addPreset,
  deletePreset,
  initialState,
  LABEL_MAX,
  newPreset,
  normalizeState,
  PRESET_MAX,
  renamePreset,
  setActive,
  setSlot,
  SLOT_COUNT,
  type PresetState,
} from '../src/shared/presets';
import type { CatalogResult } from '../src/shared/types';
import { MODS } from './fixtures';

describe('preset operations', () => {
  const two = (): PresetState => addPreset(initialState('a'), 'b', 'Maps');

  it('starts with one active preset of eight slots', () => {
    const s = initialState('a');
    expect(s.activeId).toBe('a');
    expect(s.presets[0]!.slots).toHaveLength(SLOT_COUNT);
    expect(activeSlotRegex(s, 0)).toBe('"movem"');
    expect(activeSlotRegex(s, 7)).toBe('');
    expect(activeSlotRegex(s, 99)).toBe('');
  });

  it('adds, renames, activates and deletes presets', () => {
    let s = two();
    expect(s.activeId).toBe('b');
    expect(activePreset(s).name).toBe('Maps');
    s = renamePreset(s, 'b', '  Endgame  ');
    expect(activePreset(s).name).toBe('Endgame');
    expect(renamePreset(s, 'b', '   ').presets[1]!.name).toBe('Endgame');
    s = setActive(s, 'a');
    expect(s.activeId).toBe('a');
    expect(setActive(s, 'zzz')).toBe(s);
    s = setActive(s, 'b');
    s = deletePreset(s, 'b');
    expect(s.presets.map((p) => p.id)).toEqual(['a']);
    expect(s.activeId).toBe('a');
    expect(deletePreset(s, 'a')).toBe(s);
  });

  it('refuses duplicate ids and stops at the preset limit', () => {
    const s = two();
    expect(addPreset(s, 'a', 'Again')).toBe(s);
    let full = initialState('p0');
    for (let i = 1; i < PRESET_MAX + 5; i++) full = addPreset(full, `p${i}`, `P${i}`);
    expect(full.presets).toHaveLength(PRESET_MAX);
  });

  it('sets slots, cleans their text and ignores bad indexes', () => {
    let s = two();
    s = setSlot(s, 'b', 2, { label: ' Life '.padEnd(80, 'x'), regex: '"m life"\n"y: r"' });
    const slot = activePreset(s).slots[2]!;
    expect(slot.label.length).toBeLessThanOrEqual(LABEL_MAX);
    expect(slot.label.startsWith('Life')).toBe(true);
    expect(slot.regex).toBe('"m life" "y: r"');
    expect(activeSlotRegex(s, 2)).toBe('"m life" "y: r"');
    expect(setSlot(s, 'b', 8, { label: 'x', regex: 'x' })).toBe(s);
    expect(setSlot(s, 'b', -1, { label: 'x', regex: 'x' })).toBe(s);
    expect(setSlot(s, 'b', 1.5, { label: 'x', regex: 'x' })).toBe(s);
  });

  it('repairs stored data', () => {
    expect(normalizeState(null)).toBeNull();
    expect(normalizeState({ presets: [] })).toBeNull();
    const s = normalizeState({
      presets: [
        { id: 'x', name: '', slots: [{ label: 7, regex: 'ok' }] },
        { id: 'x' },
        { name: 'no id' },
        null,
      ],
      activeId: 'gone',
    })!;
    expect(s.presets).toHaveLength(1);
    expect(s.activeId).toBe('x');
    expect(s.presets[0]!.name).toBe('Preset');
    expect(s.presets[0]!.slots[0]).toEqual({ label: '', regex: 'ok' });
    expect(s.presets[0]!.slots).toHaveLength(SLOT_COUNT);
    expect(newPreset('n', '').name).toBe('Preset');
  });
});

describe('PresetStore', () => {
  it('seeds, saves and reads back presets from the key/value store', () => {
    const db = openDb(':memory:');
    let t = 1000;
    const store = new PresetStore(kvStore(db, 'regex'), () => t++);
    const first = store.get();
    expect(first.presets).toHaveLength(1);
    const id = store.newId();
    expect(first.presets.some((p) => p.id === id)).toBe(false);
    store.update((s) => setSlot(addPreset(s, id, 'Vendor'), id, 4, { label: 'Res', regex: '"res"' }));
    const again = new PresetStore(kvStore(db, 'regex')).get();
    expect(again.presets.map((p) => p.name)).toEqual(['General', 'Vendor']);
    expect(again.activeId).toBe(id);
    expect(activeSlotRegex(again, 4)).toBe('"res"');
  });

  it('starts fresh when the stored value is broken', () => {
    const kv = kvStore(openDb(':memory:'), 'regex');
    kv.set('presets', { presets: 'nope' });
    expect(new PresetStore(kv).get().presets[0]!.name).toBe('General');
  });
});

describe('manifest', () => {
  it('declares eight slot hotkeys on Shift+1 to Shift+8 and a panel toggle', () => {
    const keys = manifest.hotkeys!.map((h) => [h.id, h.default]);
    expect(keys).toEqual([
      ...Array.from({ length: 8 }, (_v, i) => [`slot-${i + 1}`, `Shift+${i + 1}`]),
      ['toggle', 'Alt+R'],
    ]);
    expect(manifest.panels![0]!.interactive).toBe(true);
    expect(manifest.pages![0]!.title).toBe('Regex');
  });
});

describe('wire', () => {
  const setup = (dataFails = false) => {
    const db = openDb(':memory:');
    const handlers = new Map<string, (...a: unknown[]) => unknown>();
    const hotkeys = new Map<string, () => void>();
    let release: () => void = () => {};
    const pasteToGame = vi.fn(
      () =>
        new Promise<void>((r) => {
          release = r;
        }),
    );
    const writeText = vi.fn(async () => {});
    const emit = vi.fn();
    const overlay = { open: vi.fn(), close: vi.fn(), toggle: vi.fn(), isOpen: () => false };
    const data = vi.fn(async () => {
      if (dataFails) throw new Error('offline');
      return {
        mods: { all: () => MODS },
        bases: { all: () => [] },
      };
    });
    const tools = toolSink();
    const ctx = {
      pluginId: 'regex',
      tool: tools.tool,
      store: kvStore(db, 'regex'),
      db,
      log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      handle: (m: string, fn: (...a: unknown[]) => unknown) => handlers.set(m, fn),
      hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => {}) },
      overlay,
      emit,
      services: { pasteToGame, data, clipboard: { readText: vi.fn(), writeText } },
    } as unknown as MainContext;
    wire(ctx);
    const call = <T>(m: string, ...a: unknown[]) => handlers.get(m)!(...a) as T;
    return { call, hotkeys, pasteToGame, release: () => release(), emit, overlay, writeText, data, tools };
  };

  it('registers every manifest hotkey', () => {
    const { hotkeys } = setup();
    expect([...hotkeys.keys()].sort()).toEqual(manifest.hotkeys!.map((h) => h.id).sort());
  });

  it('pastes the active slot once per press and drops presses while a paste runs', async () => {
    const { hotkeys, pasteToGame, release } = setup();
    hotkeys.get('slot-1')!();
    hotkeys.get('slot-1')!();
    hotkeys.get('slot-2')!();
    expect(pasteToGame).toHaveBeenCalledTimes(1);
    expect(pasteToGame).toHaveBeenCalledWith('"movem"');
    release();
    await Promise.resolve();
    await Promise.resolve();
    hotkeys.get('slot-2')!();
    expect(pasteToGame).toHaveBeenCalledTimes(2);
    expect(pasteToGame).toHaveBeenLastCalledWith('"y: r"');
  });

  it('does nothing for an empty slot', () => {
    const { hotkeys, pasteToGame } = setup();
    hotkeys.get('slot-8')!();
    expect(pasteToGame).not.toHaveBeenCalled();
  });

  it('follows the active preset and pushes every change', () => {
    const { call, hotkeys, pasteToGame, emit } = setup();
    const s = call<PresetState>('add-preset', 'Maps');
    const id = s.activeId;
    call('set-slot', id, 0, { label: 'Maps', regex: '"r 1[56]\\)"' });
    expect(emit).toHaveBeenLastCalledWith('changed', expect.objectContaining({ activeId: id }));
    hotkeys.get('slot-1')!();
    expect(pasteToGame).toHaveBeenCalledWith('"r 1[56]\\)"');
    call('rename-preset', id, 'Endgame');
    expect(activePreset(call<PresetState>('state')).name).toBe('Endgame');
    const first = call<PresetState>('state').presets[0]!.id;
    call('activate', first);
    call('delete-preset', id);
    expect(call<PresetState>('state').presets).toHaveLength(1);
  });

  it('applies a slot from the panel, copies text and toggles the panel', async () => {
    const { call, hotkeys, pasteToGame, overlay, writeText, emit } = setup();
    void call('apply', 1);
    expect(pasteToGame).toHaveBeenCalledWith('"y: r"');
    await call('copy', '"abc"');
    expect(writeText).toHaveBeenCalledWith('"abc"');
    hotkeys.get('toggle')!();
    call('toggle-panel');
    expect(overlay.toggle).toHaveBeenCalledTimes(2);
    expect(call('view')).toEqual({ compact: false });
    call('set-compact', true);
    expect(call('view')).toEqual({ compact: true });
    expect(emit).toHaveBeenCalledWith('view', { compact: true });
  });

  it('builds the catalog once and reports a data failure', async () => {
    const ok = setup();
    const a = await ok.call<Promise<CatalogResult>>('catalog');
    await ok.call<Promise<CatalogResult>>('catalog');
    expect(a.error).toBeNull();
    expect(a.catalog.waystone.length).toBeGreaterThan(0);
    expect(ok.data).toHaveBeenCalledTimes(1);
    const bad = setup(true);
    const b = await bad.call<Promise<CatalogResult>>('catalog');
    expect(b.error).toMatch(/could not load/);
    expect(b.catalog.waystone).toEqual([]);
    await bad.call<Promise<CatalogResult>>('catalog');
    expect(bad.data).toHaveBeenCalledTimes(2);
  });

  it('lets Claude read the presets and save a slot within the game limit, and never paste', async () => {
    const { tools, call, emit, pasteToGame } = setup();
    expect(tools.names()).toEqual(['list', 'save']);
    expect(tools.def('list').access).toBe('read');
    expect(tools.def('save').access).toBe('change');
    const listed = (await tools.call('list', {})) as {
      activeId: string;
      limit: number;
      presets: Array<{ id: string; active: boolean; slots: Array<{ slot: number; search: string }> }>;
    };
    expect(listed.limit).toBe(250);
    expect(listed.presets[0]!.active).toBe(true);
    expect(listed.presets[0]!.slots[0]).toMatchObject({ slot: 1, search: '"movem"' });

    await expect(
      tools.call('save', { slot: 3, label: 'Fast boots', search: '"\\d\\d% inc.*spee"\n"!y: n"' }),
    ).resolves.toMatchObject({
      presetId: listed.activeId,
      message: 'Saved slot 3 of "General" (25 of 250 characters).',
    });
    expect(activeSlotRegex(call<PresetState>('state'), 2)).toBe('"\\d\\d% inc.*spee" "!y: n"');
    expect(emit).toHaveBeenCalledWith('changed', expect.objectContaining({ activeId: listed.activeId }));

    // a new preset gets the slot and the hotkeys keep the active preset
    const made = (await tools.call('save', {
      newPreset: 'Waystones',
      slot: 1,
      label: 'Quant',
      search: '"m q.*1[0-9]"',
    })) as {
      presetId: string;
    };
    const st = call<PresetState>('state');
    expect(st.activeId).toBe(listed.activeId);
    expect(st.presets.find((p) => p.id === made.presetId)!.slots[0]).toEqual({
      label: 'Quant',
      regex: '"m q.*1[0-9]"',
    });

    await expect(tools.call('save', { slot: 1, label: 'x', search: 'a'.repeat(251) })).rejects.toThrow(
      /251 characters; the game takes 250/,
    );
    await expect(tools.call('save', { presetId: 'nope', slot: 1, label: 'x', search: 'a' })).rejects.toThrow(
      /no preset "nope"/,
    );
    await expect(tools.call('save', { slot: 9, label: 'x', search: 'a' })).rejects.toThrow();
    expect(pasteToGame).not.toHaveBeenCalled();
  });
});
