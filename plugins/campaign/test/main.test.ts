import { describe, expect, it, vi } from 'vitest';
import { createEventBus, type GameEvents } from '@divbelt/core';
import type { GameData } from '@divbelt/data';
import type { MainContext } from '@divbelt/plugin-api';
import { toolSink } from '@divbelt/plugin-api/testing';
import { kvStore, openDb } from '@divbelt/storage';
import { cleanSteps } from '../src/main/campaign-store';
import { wire } from '../src/main/index';
import { characterId } from '../src/shared/progress';
import { RUN_ID, STEP_MAX, type PageState, type PanelView } from '../src/shared/types';
import { areas } from './helpers';

function setup(opts: { data?: () => Promise<GameData>; db?: ReturnType<typeof openDb> } = {}) {
  const db = opts.db ?? openDb(':memory:');
  const bus = createEventBus<GameEvents>();
  const handlers = new Map<string, (...a: unknown[]) => unknown>();
  const hotkeys = new Map<string, () => void>();
  const emit = vi.fn();
  const warn = vi.fn();
  const overlay = { open: vi.fn(), close: vi.fn(), toggle: vi.fn(), isOpen: () => false };
  const data = opts.data ?? (async () => ({ areas: areas() }) as unknown as GameData);
  const tools = toolSink();
  const ctx = {
    tool: tools.tool,
    bus,
    store: kvStore(db, 'campaign'),
    emit,
    overlay,
    log: { debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() },
    settings: { get: () => ({ language: 'en', warnGap: 5 }), onChange: () => () => {} },
    services: { data: vi.fn(data), currentZone: () => null },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => handlers.set(m, fn),
    hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => {}) },
  } as unknown as MainContext;
  const { ready } = wire(ctx);
  const call = <T>(m: string, ...a: unknown[]) => handlers.get(m)!(...a) as T;
  return { db, bus, call, hotkeys, emit, warn, overlay, ready, ctx, tools };
}

describe('campaign main', () => {
  it('queues game events until the route is built, then applies them in order', async () => {
    const { bus, call, ready, warn } = setup();
    bus.emit('zone:changed', { name: 'The Riverbank', areaId: 'G1_1', areaLevel: 1, at: 1 });
    bus.emit('character:level', { character: 'Ann', characterClass: 'Ranger', level: 2, at: 2 });
    expect(call<PanelView>('panel').problem).toBe('The route is loading.');
    await ready();
    const v = call<PanelView>('panel');
    expect(v.problem).toBeNull();
    expect(v.zone?.name).toBe('The Riverbank');
    expect(v.character).toEqual({ name: 'Ann', className: 'Ranger', level: 2 });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('is not in the game data'));
  });

  it('loads again when the game data changes during a load', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const data = vi.fn(async () => {
      await gate;
      return { areas: areas() } as unknown as GameData;
    });
    const { bus, call, ready, ctx } = setup({ data });
    bus.emit('data:updated', { version: '2', at: 1 });
    release();
    await ready();
    expect(ctx.services.data).toHaveBeenCalledTimes(2);
    expect(call<PanelView>('panel').problem).toBeNull();
  });

  it('serves the page state, resets a record and saves user steps', async () => {
    const { bus, call, ready, emit } = setup();
    await ready();
    bus.emit('zone:changed', { name: 'Clearfell', areaId: 'G1_2', areaLevel: 2, at: 1 });
    bus.emit('zone:changed', { name: 'Mud Burrow', areaId: 'G1_3', areaLevel: 3, at: 2 });
    expect(emit).toHaveBeenCalledWith('changed');
    let s = call<PageState>('state');
    expect(s.active).toBe(RUN_ID);
    expect(s.route?.acts[0]?.title).toBe('Act 1');
    expect(s.records[0]!.visited).toEqual(['G1_2', 'G1_3']);

    call('reset', RUN_ID);
    s = call<PageState>('state');
    expect(s.records[0]!.visited).toEqual(['G1_3']);

    expect(call('set-steps', 'G1_3', ['  Talk  to   the   guard ', '', 7])).toEqual(['Talk to the guard']);
    expect(call<PanelView>('panel').zone?.userSteps).toEqual(['Talk to the guard']);
    expect(call('set-steps', '../x', ['no'])).toEqual([]);
    call('set-steps', 'G1_3', []);
    expect(call<PageState>('state').userSteps).toEqual({});
  });

  it('marks extras done on the active or the given record and keeps them', async () => {
    const { bus, call, ready, db } = setup();
    await ready();
    bus.emit('zone:changed', { name: 'Freythorn', areaId: 'G1_12', areaLevel: 11, at: 1 });
    bus.emit('character:level', { character: 'Ann', characterClass: 'Ranger', level: 11, at: 2 });
    call('set-extra', 'a1-king-in-the-mists', true);
    expect(call<PanelView>('panel').zone?.extras.find((e) => e.id === 'a1-king-in-the-mists')?.done).toBe(
      true,
    );
    call('set-extra', 'no-such-extra', true);
    call('set-extra', 'a1-crowbell', 'yes');
    call('set-extra', 'a1-crowbell', true, 'nobody');
    call('set-extra', 'a1-crowbell', true, characterId('Ann'));
    const ann = () => call<PageState>('state').records.find((r) => r.id === characterId('Ann'))!;
    expect(ann().extrasDone).toEqual(['a1-king-in-the-mists', 'a1-crowbell']);
    const again = setup({ db });
    await again.ready();
    const kept = again.call<PageState>('state').records.find((r) => r.id === characterId('Ann'))!;
    expect(kept.extrasDone).toEqual(['a1-king-in-the-mists', 'a1-crowbell']);
  });

  it('keeps character records across a restart and starts a fresh run', async () => {
    const first = setup();
    await first.ready();
    first.bus.emit('zone:changed', { name: 'Clearfell', areaId: 'G1_2', at: 1 });
    first.bus.emit('character:level', { character: 'Ann', characterClass: 'Ranger', level: 3, at: 2 });
    const again = setup({ db: first.db });
    await again.ready();
    const s = again.call<PageState>('state');
    expect(s.active).toBe(RUN_ID);
    expect(s.records.map((r) => r.id)).toEqual([RUN_ID, characterId('Ann')]);
    expect(s.records[1]!.visited).toEqual(['G1_2']);
  });

  it('reports missing game data and tries again on the next request', async () => {
    let fail = true;
    const data = async () => {
      if (fail) throw new Error('offline');
      return { areas: areas() } as unknown as GameData;
    };
    const { call, ready, ctx } = setup({ data });
    await ready();
    fail = false;
    expect(call<PanelView>('panel').problem).toMatch(/Game data is not loaded/);
    await ready();
    expect(call<PanelView>('panel').problem).toBeNull();
    expect(ctx.services.data).toHaveBeenCalledTimes(2);
  });

  it('toggles the panel from the hotkey and the page', () => {
    const { call, hotkeys, overlay } = setup();
    hotkeys.get('toggle')!();
    call('toggle-panel');
    expect(overlay.toggle).toHaveBeenCalledTimes(2);
    expect(overlay.toggle).toHaveBeenCalledWith('panel');
  });

  it('caps step lines', () => {
    expect(cleanSteps(['x'.repeat(STEP_MAX + 5)])[0]).toHaveLength(STEP_MAX);
    expect(cleanSteps('nope')).toEqual([]);
  });

  it('gives Claude the progress with the rewards not marked done in visited zones', async () => {
    const { bus, call, tools } = setup();
    expect(tools.names()).toEqual(['progress']);
    expect(tools.def('progress').access).toBe('read');
    bus.emit('zone:changed', { name: 'Clearfell', areaId: 'G1_2', areaLevel: 2, at: 1 });
    bus.emit('zone:changed', { name: 'Freythorn', areaId: 'G1_12', areaLevel: 11, at: 2 });
    bus.emit('character:level', { character: 'Ann', characterClass: 'Ranger', level: 9, at: 3 });
    // the tool waits for the route to load
    const first = (await tools.call('progress', {})) as {
      character: unknown;
      zone: { name: string; extras: Array<{ id: string }> };
      acts: Array<{ title: string; visited: number; total: number }>;
      notDone: Array<{ zone: string; act: string; kind: string }>;
      notDoneCount: number;
    };
    expect(first.character).toEqual({ name: 'Ann', className: 'Ranger', level: 9 });
    expect(first.zone.name).toBe('Freythorn');
    expect(first.acts[0]).toMatchObject({ title: 'Act 1', visited: 2 });
    expect(first.notDone.map((e) => e.zone)).toEqual(['Clearfell', 'Clearfell', 'Freythorn', 'Freythorn']);
    expect(first.notDone[2]).toMatchObject({ act: 'Act 1', kind: 'spirit' });

    call('set-extra', 'a1-king-in-the-mists', true);
    const after = (await tools.call('progress', {})) as {
      notDone: Array<{ kind: string }>;
      notDoneCount: number;
    };
    expect(after.notDoneCount).toBe(3);
    expect(after.notDone.map((e) => e.kind)).not.toContain('spirit');
  });

  it('tells Claude why there is no route when the game data is missing', async () => {
    const { tools } = setup({ data: async () => Promise.reject(new Error('offline')) });
    await expect(tools.call('progress', {})).resolves.toMatchObject({
      problem: 'Game data is not loaded yet. Check the connection, then open the panel again.',
    });
  });
});
