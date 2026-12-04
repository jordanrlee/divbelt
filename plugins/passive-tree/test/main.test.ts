import { describe, expect, it, vi } from 'vitest';
import type { BuildSnapshot } from '@divbelt/build';
import { createEventBus, type GameEvents } from '@divbelt/core';
import type { MainContext } from '@divbelt/plugin-api';
import { kvStore, openDb } from '@divbelt/storage';
import { wire, type Sources } from '../src/main/index';
import type { LoadResult } from '../src/main/source';
import type { TreeStatus } from '../src/shared/types';
import { compact } from './helpers';

function setup(load: () => Promise<LoadResult>, build: Partial<BuildSnapshot> | null = null) {
  const bus = createEventBus<GameEvents>();
  const handlers = new Map<string, (...a: unknown[]) => unknown>();
  const emit = vi.fn();
  const showAppPage = vi.fn();
  const ctx = {
    bus,
    emit,
    store: kvStore(openDb(':memory:'), 'passive-tree'),
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => handlers.set(m, fn),
    paths: { userData: '', cache: '', documents: '' },
    services: { builds: { active: () => build, setActive: vi.fn() }, showAppPage },
  } as unknown as MainContext;
  const tree = { load: vi.fn(load) };
  const sprites = { load: vi.fn(async () => null) };
  let now = 1_000;
  wire(ctx, { tree, sprites } as unknown as Sources, () => now);
  const call = <T>(m: string, ...a: unknown[]) => handlers.get(m)!(...a) as T;
  return { call, emit, bus, tree, showAppPage, advance: (ms: number) => (now += ms) };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('passive tree main', () => {
  it('loads on first status, sends the compact tree and checks again after a day', async () => {
    const c = compact();
    const s = setup(async () => ({ tree: c, stale: null }));
    expect(s.call<TreeStatus>('status').phase).toBe('loading');
    await flush();
    const status = s.call<TreeStatus>('status');
    expect(status).toMatchObject({ phase: 'ready', version: 'v1', fetchedAt: 1_000, refreshing: false });
    expect(s.call('tree')).toBe(c);
    expect(s.emit).toHaveBeenCalledWith('status', expect.objectContaining({ phase: 'ready' }));
    expect(s.tree.load).toHaveBeenCalledOnce();
    s.advance(24 * 60 * 60 * 1000);
    s.call('status');
    await flush();
    expect(s.tree.load).toHaveBeenCalledTimes(2);
    await s.call<Promise<TreeStatus>>('refresh');
    expect(s.tree.load).toHaveBeenLastCalledWith({ refresh: true });
    expect(await s.call('sprites', 'other')).toBeNull();
  });

  it('reports an error without data and a stale copy with it', async () => {
    const s = setup(async () => {
      throw new Error('No tree here.');
    });
    s.call('status');
    await flush();
    expect(s.call<TreeStatus>('status')).toMatchObject({ phase: 'error', error: 'No tree here.' });
    expect(s.call('tree')).toBeNull();

    const t = setup(async () => ({ tree: compact(), stale: 'offline' }));
    t.call('status');
    await flush();
    expect(t.call<TreeStatus>('status')).toMatchObject({ phase: 'ready', stale: 'offline' });
  });

  it('shows the active build and tells the page when it changes', () => {
    const s = setup(async () => ({ tree: compact(), stale: null }), {
      source: 'pob',
      character: 'Hexa',
      className: 'Witch',
      ascendancy: 'Blood Mage',
      level: 90,
      tree: { version: '', classId: 1, ascendancyId: 2, nodes: [1, 2] },
    });
    expect(s.call('build')).toEqual({
      character: 'Hexa',
      className: 'Witch',
      ascendancy: 'Blood Mage',
      level: 90,
      source: 'Path of Building',
      nodes: [1, 2],
    });
    s.bus.emit('build:changed', { at: 1, label: 'Hexa' });
    expect(s.emit).toHaveBeenCalledWith('build');
    s.call('open-build-import');
    expect(s.showAppPage).toHaveBeenCalledWith('tool:build-import/import');
  });

  it('saves, renames and deletes plans and announces each change', () => {
    const s = setup(async () => ({ tree: compact(), stale: null }));
    const p = s.call<{ id: string }>('savePlan', { className: 'Witch', ascendancyId: null, nodes: [1] });
    expect(s.call<unknown[]>('plans')).toHaveLength(1);
    expect(s.call('renamePlan', p.id, 'Main')).toBe(true);
    expect(s.call('removePlan', p.id)).toBe(true);
    expect(s.emit.mock.calls.filter((c) => c[0] === 'plans')).toHaveLength(3);
    s.call('setDraft', { classIndex: 1, ascendancyId: null, nodes: [3], planId: null });
    expect(s.call('draft')).toEqual({ classIndex: 1, ascendancyId: null, nodes: [3], planId: null });
  });
});
