import { toolSink } from '@divbelt/plugin-api/testing';
import type { BuildSnapshot } from '@divbelt/build';
import { createEventBus } from '@divbelt/core';
import type { MainContext } from '@divbelt/plugin-api';
import { describe, expect, it, vi } from 'vitest';
import { activateCompareItem, buildLabel } from '../src/main/index';
import type { CompareResult, SavedWorn } from '../src/shared/types';
import { build, data, itemText } from './fixtures';

function fakeCtx(opts: { build?: BuildSnapshot | null; base?: 'build' | 'saved'; data?: boolean } = {}) {
  const hotkeys = new Map<string, () => void>();
  const methods = new Map<string, (...a: unknown[]) => unknown>();
  const tools = toolSink();
  const emitted: Array<[string, unknown]> = [];
  const kv = new Map<string, unknown>();
  const settingsListeners: Array<(v: Record<string, unknown>) => void> = [];
  const settings: Record<string, unknown> = { comparisonBase: opts.base ?? 'build' };
  let active: BuildSnapshot | null = opts.build ?? null;
  let next: string | null = null;
  const bus = createEventBus();
  const overlay = { open: vi.fn(), close: vi.fn(), toggle: vi.fn(), isOpen: vi.fn(() => true) };
  const services = {
    captureItem: vi.fn(async () => next),
    data: vi.fn(async () => {
      if (opts.data === false) throw new Error('offline');
      return data;
    }),
    builds: { active: () => active, setActive: vi.fn() },
    hotkeyBindings: () => [
      { id: 'compare-item/save-worn', label: '', hotkey: 'Ctrl+Shift+E', pluginId: 'compare-item' },
    ],
  };
  const ctx = {
    pluginId: 'compare-item',
    bus,
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    store: {
      get: <T>(k: string, fallback: T): T => (kv.has(k) ? (structuredClone(kv.get(k)) as T) : fallback),
      set: (k: string, v: unknown) => void kv.set(k, structuredClone(v)),
      delete: (k: string) => void kv.delete(k),
      keys: () => [...kv.keys()],
      entries: () => [...kv.entries()],
      clear: () => kv.clear(),
    },
    settings: {
      get: () => settings,
      onChange: (fn: (v: Record<string, unknown>) => void) => (settingsListeners.push(fn), () => undefined),
    },
    hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => undefined) },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => void methods.set(m, fn),
    tool: tools.tool,
    emit: (n: string, p: unknown) => void emitted.push([n, p]),
    overlay,
    services,
  } as unknown as MainContext;
  activateCompareItem(ctx);
  const call = <T>(m: string, ...a: unknown[]) => methods.get(m)!(...a) as T;
  const current = () => call<CompareResult | null>('current');
  const press = async (hotkey: 'compare' | 'save-worn', text: string | null) => {
    next = text;
    const before = current()?.id ?? 0;
    hotkeys.get(hotkey)!();
    await vi.waitFor(() => {
      const r = current();
      expect(r && r.id > before && r.state !== 'loading').toBe(true);
    });
    return current()!;
  };
  return {
    tools,
    call,
    press,
    current,
    emitted,
    overlay,
    services,
    bus,
    setBuild: (b: BuildSnapshot | null) => {
      active = b;
      bus.emit('build:changed', { at: 1, label: null });
    },
    setBase: (v: 'build' | 'saved') => {
      settings.comparisonBase = v;
      for (const fn of settingsListeners) fn(settings);
    },
  };
}

describe('compare item main side', () => {
  it('captures once, detects the slot and compares with the active build', async () => {
    const b = build('ix9r0wd9');
    const t = fakeCtx({ build: b });
    const r = await t.press('compare', itemText('enchant-corrupted'));
    expect(t.services.captureItem).toHaveBeenCalledTimes(1);
    expect(t.services.captureItem).toHaveBeenCalledWith();
    expect(r).toMatchObject({ state: 'done', base: 'build', baseLabel: buildLabel(b), hint: null });
    expect(r.hovered).toEqual({ name: 'Havoc Grip', baseType: 'Vaal Gloves', rarity: 'rare' });
    expect(r.slots).toHaveLength(1);
    expect(r.slots[0]).toMatchObject({ slot: 'gloves', label: 'Gloves', hint: null });
    expect(r.slots[0]!.worn).toEqual({ name: 'Torment Fingers', baseType: 'Massive Mitts', rarity: 'rare' });
    expect(r.slots[0]!.rows.length).toBeGreaterThan(5);
    expect(t.overlay.open).toHaveBeenCalledWith(
      'compare',
      expect.objectContaining({ id: expect.any(Number) }),
    );
  });

  it('compares item text from Claude with the active build without copying in the game', async () => {
    const b = build('ix9r0wd9');
    const t = fakeCtx({ build: b });
    expect(t.tools.names()).toEqual(['with_worn']);
    const r = await t.tools.call<{
      comparedWith: string;
      slots: Array<{ slot: string; worn: { name: string } }>;
    }>('with_worn', {
      text: itemText('enchant-corrupted'),
    });
    expect(r.comparedWith).toBe(buildLabel(b));
    expect(r.slots.map((x) => [x.slot, x.worn.name])).toEqual([['gloves', 'Torment Fingers']]);
    expect(t.services.captureItem).not.toHaveBeenCalled();
    expect(t.overlay.open).not.toHaveBeenCalled();
    await expect(t.tools.call('with_worn', { text: 'just some words here' })).rejects.toThrow(/not an item/);
  });

  it('compares a ring against both ring slots', async () => {
    const t = fakeCtx({ build: build('4s7us0qb') });
    const r = await t.press('compare', itemText('magic-ring'));
    expect(r.slots.map((s) => s.label)).toEqual(['Left ring', 'Right ring']);
    expect(r.slots.map((s) => s.worn?.name)).toEqual(['Hypnotic Knot', 'Doom Whorl']);
  });

  it('explains when no item is under the cursor or the item is not gear', async () => {
    const t = fakeCtx({ build: build('4s7us0qb') });
    expect(await t.press('compare', null)).toMatchObject({
      state: 'error',
      message: expect.stringContaining('No item'),
    });
    expect(await t.press('compare', 'hello')).toMatchObject({
      state: 'error',
      message: expect.stringContaining('not an item'),
    });
    expect(await t.press('compare', itemText('rare-jewel'))).toMatchObject({
      state: 'error',
      message: 'Compare works on gear, flasks and charms, not on jewels.',
    });
    expect(t.services.captureItem).toHaveBeenCalledTimes(3);
  });

  it('says what to do next when no build is active and nothing is saved', async () => {
    const t = fakeCtx();
    const r = await t.press('compare', itemText('rare-body-armour'));
    expect(r).toMatchObject({ state: 'done', base: 'saved' });
    expect(r.hint).toBe(
      'Import a build in Path of Building or Build import, or save your worn items with Ctrl+Shift+E.',
    );
    expect(r.slots[0]!.worn).toBeNull();
    expect(r.slots[0]!.rows.length).toBeGreaterThan(0);
  });

  it('says what to do next when the build has nothing in the slot', async () => {
    const b = build('ix9r0wd9');
    delete b.equipment.helmet;
    const t = fakeCtx({ build: b });
    const r = await t.press('compare', itemText('unique-helmet-corrupted'));
    expect(r.hint).toBeNull();
    expect(r.slots[0]!.hint).toBe(
      'The build has nothing in the helmet slot; import a newer build in Path of Building or Build import.',
    );
  });

  it('saves worn items by slot, fills free ring slots first and replaces the oldest after', async () => {
    const t = fakeCtx();
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(1000);
    expect(await t.press('save-worn', itemText('magic-ring'))).toMatchObject({
      state: 'saved',
      message: 'Saved as your worn left ring.',
    });
    now.mockReturnValue(2000);
    expect((await t.press('save-worn', itemText('negative-ranges-advanced'))).message).toBe(
      'Saved as your worn right ring.',
    );
    // the same ring again keeps its slot
    now.mockReturnValue(3000);
    expect((await t.press('save-worn', itemText('magic-ring'))).message).toBe(
      'Saved as your worn left ring.',
    );
    expect((await t.press('save-worn', itemText('rare-body-armour'))).message).toBe(
      'Saved as your worn body armour.',
    );
    expect(t.emitted.some(([n]) => n === 'worn-changed')).toBe(true);
    const saved = t.call<SavedWorn[]>('saved');
    expect(saved.map((s) => [s.slot, s.item.baseType])).toEqual([
      ['bodyArmour', "Falconer's Jacket"],
      ['ring1', 'Healthy Ruby Ring of the Lynx'],
      ['ring2', 'Unlucky Ring'],
    ]);
    // a third ring replaces the ring saved longest ago
    now.mockReturnValue(4000);
    const ring = itemText('magic-ring').replace('Healthy Ruby Ring of the Lynx', 'Ruby Ring');
    expect((await t.press('save-worn', ring)).message).toBe('Saved as your worn right ring.');
    expect(await t.press('save-worn', itemText('rare-jewel'))).toMatchObject({ state: 'error' });
  });

  it('compares with saved items without a build, and when the setting prefers them', async () => {
    const t = fakeCtx();
    await t.press('save-worn', itemText('rare-body-armour'));
    const r = await t.press('compare', itemText('rare-body-armour'));
    expect(r).toMatchObject({ base: 'saved', baseLabel: 'Saved worn items', hint: null });
    expect(r.slots[0]!.worn?.name).toBe('Tempest Cloak');
    expect(r.slots[0]!.rows.every((row) => row.diff === null || row.diff === 0)).toBe(true);

    const gloves = await t.press('compare', itemText('enchant-corrupted'));
    expect(gloves.slots[0]!.hint).toBe(
      'Nothing is saved for the gloves slot; hover the item you wear there and press Ctrl+Shift+E.',
    );

    t.setBuild(build('c75wj0yu'));
    await vi.waitFor(() => expect(t.current()?.base).toBe('build'));
    t.setBase('saved');
    await vi.waitFor(() => expect(t.current()?.base).toBe('saved'));
  });

  it('refreshes the comparison when the build changes', async () => {
    const t = fakeCtx({ build: build('ix9r0wd9') });
    const first = await t.press('compare', itemText('rare-body-armour'));
    t.setBuild(build('c75wj0yu'));
    await vi.waitFor(() => expect(t.current()!.id).toBeGreaterThan(first.id));
    expect(t.current()!.slots[0]!.worn?.name).toBe('Temporalis');
    expect(t.services.captureItem).toHaveBeenCalledTimes(1);
  });

  it('clears one saved item and all of them', async () => {
    const t = fakeCtx();
    await t.press('save-worn', itemText('rare-body-armour'));
    await t.press('save-worn', itemText('magic-ring'));
    t.call('clear', 'ring1');
    expect(t.call<SavedWorn[]>('saved').map((s) => s.slot)).toEqual(['bodyArmour']);
    t.call('clear-all');
    expect(t.call<SavedWorn[]>('saved')).toEqual([]);
  });

  it('matches stats by text when game data is unavailable', async () => {
    const t = fakeCtx({ build: build('ix9r0wd9'), data: false });
    const r = await t.press('compare', itemText('enchant-corrupted'));
    expect(r.state).toBe('done');
    expect(r.slots[0]!.rows.find((row) => row.text === '# to maximum Life')).toMatchObject({
      hovered: [93],
      worn: [172],
    });
  });

  it('names the active build for the page', () => {
    const t = fakeCtx({ build: build('c75wj0yu') });
    expect(t.call('active-build')).toBe('Blood Mage, level 95');
    expect(t.call('hotkeys')).toEqual({ compare: 'Ctrl+Shift+C', save: 'Ctrl+Shift+E' });
  });
});
