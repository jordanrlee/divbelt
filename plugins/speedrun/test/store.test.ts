import { describe, expect, it, vi } from 'vitest';
import { createEventBus, type GameEvents, type SettingsValues, type ZoneChange } from '@divbelt/core';
import type { MainContext } from '@divbelt/plugin-api';
import { exportBackup, importBackup, kvStore, openDb, resetPluginTables, type Db } from '@divbelt/storage';
import { wire } from '../src/main/index';
import { MIGRATIONS, RunStore } from '../src/main/runs';
import type { LiveState, RunDetail, RunRecord, RunSummary, Split } from '../src/shared/types';

const zone = (name: string, areaId: string, elapsed: number): Split => ({
  name,
  areaId,
  kind: 'zone',
  elapsed,
  at: elapsed,
});

const fresh = () => {
  const db = openDb(':memory:');
  db.migrate(MIGRATIONS);
  return { db, runs: new RunStore(db) };
};

const add = (runs: RunStore, id: string, splits: Split[], over: Partial<RunRecord> = {}) =>
  runs.add({
    id,
    startedAt: over.startedAt ?? 1_000,
    endedAt: 2_000,
    totalMs: splits.at(-1)?.elapsed ?? 0,
    paused: over.paused ?? false,
    splits,
  });

const ROUTE = [zone('Clearfell', 'G1_2', 1_000), zone('The Grelwood', 'G1_4', 3_000)];

describe('RunStore', () => {
  it('keeps runs newest first and reads them back with splits', () => {
    const { runs } = fresh();
    add(runs, 'a', ROUTE, { startedAt: 1 });
    add(runs, 'b', [zone('Clearfell', 'G1_2', 900)], { startedAt: 2 });
    expect(runs.list().map((r) => r.id)).toEqual(['b', 'a']);
    expect(runs.get('a')).toMatchObject({ id: 'a', route: 'G1_2>G1_4', splits: ROUTE, marked: false });
    expect(runs.list()[1]).toMatchObject({ splitCount: 2, totalMs: 3_000 });
    expect(runs.get('nope')).toBeNull();
    expect(runs.all().map((r) => r.splits.length)).toEqual([1, 2]);
  });

  it('flags the fastest unpaused run per route as the personal best', () => {
    const { runs } = fresh();
    add(runs, 'slow', [zone('Clearfell', 'G1_2', 1_000), zone('The Grelwood', 'G1_4', 5_000)]);
    add(runs, 'fast', ROUTE);
    add(runs, 'paused', [zone('Clearfell', 'G1_2', 1_000), zone('The Grelwood', 'G1_4', 2_000)], {
      paused: true,
    });
    const pb = (id: string) => runs.list().find((r) => r.id === id)!.pb;
    expect([pb('slow'), pb('fast'), pb('paused')]).toEqual([false, true, false]);
    expect(runs.mark('slow', true)).toBe(true);
    expect([pb('slow'), pb('fast')]).toEqual([true, false]);
    runs.mark('paused', true);
    expect(
      runs
        .list()
        .filter((r) => r.marked)
        .map((r) => r.id),
    ).toEqual(['paused']);
    runs.mark('paused', false);
    expect(pb('fast')).toBe(true);
    expect(runs.mark('nope', true)).toBe(false);
  });

  it('picks a reference and never the run itself', () => {
    const { runs } = fresh();
    add(runs, 'fast', ROUTE);
    expect(runs.reference([zone('Clearfell', 'G1_2', 1)])?.id).toBe('fast');
    expect(runs.reference(ROUTE, 'fast')).toBeNull();
  });

  it('deletes runs', () => {
    const { runs } = fresh();
    add(runs, 'a', ROUTE);
    expect(runs.remove('a')).toBe(true);
    expect(runs.remove('a')).toBe(false);
    expect(runs.list()).toEqual([]);
  });

  it('reads broken split text as no splits', () => {
    const { db, runs } = fresh();
    add(runs, 'a', ROUTE);
    db.run("UPDATE speedrun_runs SET splits = 'nope'");
    expect(runs.get('a')!.splits).toEqual([]);
  });

  it('goes into backups and comes back on restore', () => {
    const { db, runs } = fresh();
    add(runs, 'a', ROUTE);
    runs.mark('a', true);
    const backup = exportBackup(db);
    resetPluginTables(db);
    expect(runs.list()).toEqual([]);
    importBackup(db, backup);
    expect(runs.get('a')).toMatchObject({ splits: ROUTE, marked: true });
  });
});

describe('wire', () => {
  const setup = (
    opts: { db?: Db; settings?: SettingsValues; zone?: ZoneChange | null; now?: () => number } = {},
  ) => {
    const db = opts.db ?? openDb(':memory:');
    db.migrate(MIGRATIONS);
    const bus = createEventBus<GameEvents>();
    const handlers = new Map<string, (...a: unknown[]) => unknown>();
    const hotkeys = new Map<string, () => void>();
    const emit = vi.fn();
    const overlay = { open: vi.fn(), close: vi.fn(), toggle: vi.fn(), isOpen: () => false };
    const settings = { autoStart: false, levelSplits: false, panelSplits: 4, ...opts.settings };
    let ids = 0;
    const ctx = {
      bus,
      db,
      store: kvStore(db, 'speedrun'),
      emit,
      overlay,
      settings: { get: () => settings, onChange: () => () => {} },
      services: { currentZone: () => opts.zone ?? null },
      handle: (m: string, fn: (...a: unknown[]) => unknown) => handlers.set(m, fn),
      hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => {}) },
    } as unknown as MainContext;
    let t = 0;
    const now = opts.now ?? (() => t);
    wire(ctx, now, () => `run-${++ids}`);
    const call = <T>(m: string, ...a: unknown[]) => handlers.get(m)!(...a) as T;
    return { db, bus, call, hotkeys, emit, overlay, setNow: (v: number) => void (t = v) };
  };

  it('runs from the hotkeys and saves a run on stop', () => {
    const w = setup({ zone: { name: 'Clearfell Encampment', areaId: 'G1_town', at: 0 } });
    w.hotkeys.get('start-pause')!();
    w.bus.emit('zone:changed', { name: 'Clearfell', areaId: 'G1_2', at: 2_000 });
    w.bus.emit('zone:changed', { name: 'Clearfell Encampment', areaId: 'G1_town', at: 3_000 });
    w.setNow(4_000);
    w.hotkeys.get('split')!();
    w.setNow(5_000);
    expect(w.call('stop')).toBe(true);
    expect(w.emit).toHaveBeenCalledWith('history');
    const [summary] = w.call<RunSummary[]>('history');
    expect(summary).toMatchObject({ id: 'run-1', totalMs: 5_000, paused: false, splitCount: 2, pb: true });
    const detail = w.call<RunDetail>('run', 'run-1');
    expect(detail.run.splits.map((s) => [s.name, s.elapsed])).toEqual([
      ['Clearfell', 2_000],
      ['Split 1', 4_000],
    ]);
    expect(detail.reference).toBeNull();
    expect(w.call<LiveState>('state').timer.state).toBe('finished');
    expect(w.call<LiveState>('state').reference?.id).toBe('run-1');
  });

  it('marks a run that was paused', () => {
    const w = setup();
    w.call('start-pause');
    w.setNow(1_000);
    w.call('start-pause');
    w.setNow(9_000);
    w.call('start-pause');
    w.setNow(10_000);
    w.call('stop');
    expect(w.call<RunSummary[]>('history')[0]).toMatchObject({ paused: true, totalMs: 2_000, pb: false });
  });

  it('skips hideouts and starts in the first campaign zone when auto-start is on', () => {
    const w = setup({ settings: { autoStart: true } });
    w.bus.emit('zone:changed', { name: 'Clearfell Encampment', areaId: 'G1_town', at: 100 });
    expect(w.call<LiveState>('state').timer.state).toBe('idle');
    w.bus.emit('zone:changed', { name: 'The Riverbank', areaId: 'G1_1', at: 1_000 });
    w.bus.emit('zone:changed', { name: 'Canal Hideout', areaId: 'HideoutCanal', at: 1_500 });
    w.bus.emit('zone:changed', { name: 'Clearfell Encampment', areaId: 'G1_town', at: 2_000 });
    const { timer } = w.call<LiveState>('state');
    expect(timer).toMatchObject({ state: 'running', startedAt: 1_000 });
    expect(timer.splits.map((s) => s.name)).toEqual(['Clearfell Encampment']);
    w.bus.emit('zone:changed', { name: 'The Riverbank', areaId: 'G1_1', at: 3_000 });
    expect(w.call<LiveState>('state').timer.startedAt).toBe(1_000);
  });

  it('does not auto-start when the setting is off', () => {
    const w = setup();
    w.bus.emit('zone:changed', { name: 'The Riverbank', areaId: 'G1_1', at: 1_000 });
    expect(w.call<LiveState>('state').timer).toMatchObject({
      state: 'idle',
      zone: { name: 'The Riverbank' },
    });
  });

  it('splits on level-up only when the setting is on', () => {
    const off = setup();
    off.call('start-pause');
    off.bus.emit('character:level', { character: 'A', characterClass: 'Warrior', level: 2, at: 500 });
    expect(off.call<LiveState>('state').timer.splits).toEqual([]);

    const on = setup({ settings: { levelSplits: true } });
    on.call('start-pause');
    on.bus.emit('character:level', { character: 'A', characterClass: 'Warrior', level: 2, at: 500 });
    expect(on.call<LiveState>('state').timer.splits.map((s) => s.name)).toEqual(['Level 2']);
  });

  it('keeps a running run across a restart and resets it from the hotkey', () => {
    const db = openDb(':memory:');
    let t = 0;
    const first = setup({ db, now: () => t });
    first.call('start-pause');
    t = 2_000;
    first.call('split');
    const second = setup({ db, now: () => t });
    t = 7_000;
    const { timer } = second.call<LiveState>('state');
    expect(timer).toMatchObject({ state: 'running', startedAt: 0 });
    expect(timer.splits).toHaveLength(1);
    second.hotkeys.get('reset')!();
    expect(second.call<LiveState>('state').timer.state).toBe('idle');
    expect(second.call('history')).toEqual([]);
  });

  it('exports one run or all, marks and deletes, and toggles the panel', () => {
    const w = setup();
    for (const end of [3_000, 2_000]) {
      w.call('start-pause');
      w.setNow(end);
      w.call('stop');
      w.call('reset');
    }
    const all = JSON.parse(w.call<string>('export', null, 'json'));
    expect(all.runs).toHaveLength(2);
    expect(JSON.parse(w.call<string>('export', 'run-1', 'json')).runs[0].id).toBe('run-1');
    expect(w.call<string>('export', 'run-1', 'csv').split('\r\n')[1]).toMatch(/^run-1,/);
    expect(w.call<string>('export', 'gone', 'csv').split('\r\n')).toHaveLength(2);
    expect(w.call('mark', 'run-1', true)).toBe(true);
    expect(w.call<RunSummary[]>('history').find((r) => r.id === 'run-1')!.pb).toBe(true);
    expect(w.call('delete', 'run-1')).toBe(true);
    expect(w.call<RunSummary[]>('history').map((r) => r.id)).toEqual(['run-2']);
    w.hotkeys.get('toggle')!();
    w.call('toggle-panel');
    expect(w.overlay.toggle).toHaveBeenCalledTimes(2);
  });
});
