import type { MainContext } from '@divbelt/plugin-api';
import type { KvStore } from '@divbelt/storage';
import { describe, expect, it } from 'vitest';
import plugin from '../src/main/index';
import type { TourInfo } from '../src/shared/tour';

function memoryStore(): KvStore {
  const m = new Map<string, string>();
  return {
    get: <T>(key: string, fallback: T): T => (m.has(key) ? (JSON.parse(m.get(key)!) as T) : fallback),
    set: (key, value) => void m.set(key, JSON.stringify(value)),
    delete: (key) => void m.delete(key),
    keys: () => [...m.keys()].sort(),
    entries: () => [...m.entries()].map(([k, v]) => [k, JSON.parse(v)] as [string, unknown]),
    clear: () => m.clear(),
  };
}

function activate(store = memoryStore()) {
  const methods = new Map<string, (...a: unknown[]) => unknown>();
  const ctx = { store, handle: (m: string, fn: (...a: unknown[]) => unknown) => void methods.set(m, fn) };
  void plugin.activate(ctx as unknown as MainContext);
  const call = (m: string) => methods.get(m)!() as TourInfo;
  return { call, store };
}

describe('help main', () => {
  it('declares the help page and no hotkeys', () => {
    expect(plugin.manifest.id).toBe('help');
    expect(plugin.manifest.pages).toEqual([{ id: 'help', title: 'Help', icon: 'help', pinned: true }]);
    expect(plugin.manifest.hotkeys ?? []).toEqual([]);
  });

  it('reports a fresh profile as not seen', () => {
    expect(activate().call('tour')).toEqual({ seen: false });
  });

  it('stores the tour as seen and keeps it across restarts', () => {
    const first = activate();
    expect(first.call('tour-seen')).toEqual({ seen: true });
    expect(first.call('tour')).toEqual({ seen: true });
    expect(activate(first.store).call('tour')).toEqual({ seen: true });
  });

  it('treats a damaged value as not seen', () => {
    const store = memoryStore();
    store.set('tourSeen', 'yes');
    expect(activate(store).call('tour')).toEqual({ seen: false });
  });
});
