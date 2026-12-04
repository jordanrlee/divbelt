import { toolSink } from '@divbelt/plugin-api/testing';
import type { MainContext } from '@divbelt/plugin-api';
import { describe, expect, it, vi } from 'vitest';
import { activateItemInfo } from '../src/main/index';
import type { InfoResult } from '../src/shared/types';
import { data, itemText } from './fixtures';

function fakeCtx(capture: string | null) {
  const hotkeys = new Map<string, () => void>();
  const methods = new Map<string, (...a: unknown[]) => unknown>();
  const tools = toolSink();
  const emitted: Array<[string, unknown]> = [];
  const overlay = { open: vi.fn(), close: vi.fn(), toggle: vi.fn(), isOpen: vi.fn(() => false) };
  const services = {
    captureItem: vi.fn(async () => capture),
    data: vi.fn(async () => data),
    icon: vi.fn(async (p: string) => `data:image/png;base64,${p.length}`),
  };
  const ctx = {
    pluginId: 'item-info',
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => undefined) },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => void methods.set(m, fn),
    tool: tools.tool,
    emit: (n: string, p: unknown) => void emitted.push([n, p]),
    overlay,
    services,
  } as unknown as MainContext;
  activateItemInfo(ctx);
  const call = <T>(m: string, ...a: unknown[]) => methods.get(m)!(...a) as T;
  const press = async () => {
    hotkeys.get('show')!();
    await vi.waitFor(() => expect(['done', 'error']).toContain(call<InfoResult | null>('current')?.state));
  };
  return { tools, call, press, emitted, overlay, services };
}

describe('item info plugin', () => {
  it('captures once with the advanced copy and opens the info panel', async () => {
    const t = fakeCtx(itemText('rare-wand-advanced'));
    await t.press();
    expect(t.services.captureItem).toHaveBeenCalledTimes(1);
    expect(t.services.captureItem).toHaveBeenCalledWith({ advanced: true });
    const r = t.call<InfoResult>('current');
    expect(r).toMatchObject({ state: 'done', name: 'Storm Chant' });
    expect(r.icon).toMatch(/^data:image/);
    expect(t.overlay.open).toHaveBeenCalledWith('info', { id: r.id });
  });

  it('explains when no item is under the cursor', async () => {
    const t = fakeCtx(null);
    await t.press();
    expect(t.call<InfoResult>('current')).toMatchObject({
      state: 'error',
      error: expect.stringContaining('No item'),
    });
  });

  it('moves the result to the pinned panel and back', async () => {
    const t = fakeCtx(itemText('rare-body-armour'));
    await t.press();
    t.call('pin');
    expect(t.overlay.close).toHaveBeenCalledWith('info');
    expect(t.overlay.open).toHaveBeenLastCalledWith('pinned', expect.anything());
    expect(t.call<InfoResult>('pinned').name).toBe('Tempest Cloak');
    expect(t.emitted.at(-1)![0]).toBe('pinned');

    t.call('unpin');
    expect(t.call('pinned')).toBeNull();
    expect(t.overlay.close).toHaveBeenLastCalledWith('pinned');
    expect(t.overlay.open).toHaveBeenLastCalledWith('info', expect.anything());
    expect(t.call<InfoResult>('current').name).toBe('Tempest Cloak');
  });

  it('does not pin an error', async () => {
    const t = fakeCtx(null);
    await t.press();
    t.call('pin');
    expect(t.call('pinned')).toBeNull();
  });

  it('searches and looks up bases for the page', async () => {
    const t = fakeCtx(null);
    expect(await t.call<Promise<unknown[]>>('search', 'greaves')).toEqual([
      { kind: 'base', name: 'Iron Greaves', itemClass: 'Boots' },
    ]);
    const r = await t.call<Promise<InfoResult>>('lookup', 'base', 'Iron Greaves');
    expect(r).toMatchObject({ source: 'base', state: 'done' });
    expect(r.icon).toMatch(/^data:image/);
  });

  it('describes item text and looks up bases for Claude, without art or game input', async () => {
    const t = fakeCtx(null);
    expect(t.tools.names()).toEqual(['describe', 'lookup', 'search']);
    const d = await t.tools.call<Record<string, unknown>>('describe', {
      text: itemText('rare-wand-advanced'),
    });
    expect(d).toMatchObject({ source: 'item' });
    expect(d).not.toHaveProperty('icon');
    expect((d.mods as unknown[]).length).toBeGreaterThan(0);
    expect(t.services.captureItem).not.toHaveBeenCalled();
    expect(t.services.icon).not.toHaveBeenCalled();
    expect(await t.tools.call('search', { query: 'greaves' })).toEqual([
      { kind: 'base', name: 'Iron Greaves', itemClass: 'Boots' },
    ]);
    await expect(t.tools.call('lookup', { kind: 'base', name: 'Iron Greaves' })).resolves.toMatchObject({
      source: 'base',
    });
    await expect(t.tools.call('describe', { text: 'not an item at all' })).rejects.toThrow(
      'That is not an item.',
    );
  });
});
