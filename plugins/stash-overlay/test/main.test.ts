import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEventBus, type GameEvents } from '@divbelt/core';
import type { MainContext } from '@divbelt/plugin-api';
import { kvStore, openDb } from '@divbelt/storage';
import { wire } from '../src/main/index';
import { defaultArea } from '../src/shared/geometry';
import type { HighlightResult, OverlayView } from '../src/shared/types';

function setup(settings: Record<string, unknown> = {}, db = openDb(':memory:')) {
  const bus = createEventBus<GameEvents>();
  const handlers = new Map<string, (...a: unknown[]) => unknown>();
  const hotkeys = new Map<string, () => void>();
  const emit = vi.fn();
  let open = false;
  const overlay = {
    open: vi.fn(() => (open = true)),
    close: vi.fn(() => (open = false)),
    toggle: vi.fn(() => (open = !open)),
    isOpen: () => open,
  };
  let t = 1_000_000;
  const ctx = {
    bus,
    store: kvStore(db, 'stash-overlay'),
    emit,
    overlay,
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    settings: {
      get: () => ({ highlightSeconds: 30, openOnHighlight: true, ...settings }),
      onChange: () => () => {},
    },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => handlers.set(m, fn),
    hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => {}) },
  } as unknown as MainContext;
  const clock = { now: () => t, advance: (ms: number) => (t += ms) };
  const wired = wire(ctx, clock.now);
  const call = <T>(m: string, ...a: unknown[]) => handlers.get(m)!(...a) as T;
  const view = () => call<OverlayView>('view');
  const game = (width: number, height: number) =>
    bus.emit('game:window', {
      found: true,
      focused: true,
      bounds: { x: 0, y: 0, width, height },
      fullscreen: false,
    });
  return { db, bus, call, view, game, hotkeys, emit, overlay, clock, wired };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('calibration', () => {
  it('starts with the default area for the last known window size', () => {
    const { view } = setup();
    expect(view()).toMatchObject({
      size: { width: 1920, height: 1080 },
      area: defaultArea({ width: 1920, height: 1080 }),
      calibrated: false,
      tab: 'normal',
      mode: 'view',
      slots: [],
      highlights: [],
    });
  });

  it('saves the area per window size and resets it', () => {
    const { call, view, game, emit } = setup();
    call('set-area', { x: 20, y: 150, width: 640, height: 630 });
    expect(view()).toMatchObject({ area: { x: 20, y: 150, width: 640, height: 630 }, calibrated: true });
    expect(emit).toHaveBeenCalledWith('changed');

    game(2560, 1440);
    expect(view()).toMatchObject({ size: { width: 2560, height: 1440 }, calibrated: false });
    expect(view().area).toEqual(defaultArea({ width: 2560, height: 1440 }));

    game(1920, 1080);
    expect(view().area).toEqual({ x: 20, y: 150, width: 640, height: 630 });
    call('reset-area');
    expect(view().calibrated).toBe(false);
  });

  it('answers an edit with the new view and a newer revision', () => {
    const { call, view } = setup();
    const before = view().rev;
    const after = call<OverlayView>('set-area', { x: 30, y: 150, width: 600, height: 600 });
    expect(after.rev).toBeGreaterThan(before);
    expect(after.area).toEqual({ x: 30, y: 150, width: 600, height: 600 });
    expect(call<OverlayView>('set-area', null).rev).toBe(after.rev);
  });

  it('clamps a saved area into the window and ignores bad input', () => {
    const { call, view } = setup();
    call('set-area', { x: -50, y: 2000, width: 10, height: 10 });
    expect(view().area).toEqual({ x: 0, y: 984, width: 96, height: 96 });
    call('set-area', { x: 'a' });
    expect(view().area.x).toBe(0);
  });

  it('remembers the window size across restarts and ignores a missing game', () => {
    const db = openDb(':memory:');
    const first = setup({}, db);
    first.game(2560, 1440);
    first.bus.emit('game:window', { found: false, focused: false, bounds: null, fullscreen: false });
    expect(setup({}, db).view().size).toEqual({ width: 2560, height: 1440 });
  });
});

describe('tabs, modes and slots', () => {
  it('switches the tab type and keeps it', () => {
    const { call, view } = setup();
    call('set-tab', 'quad');
    expect(view().tab).toBe('quad');
    call('set-tab', 'bogus');
    expect(view().tab).toBe('quad');
  });

  it('edits slots only on special tabs, sorted in reading order', () => {
    const { call, view } = setup();
    call('set-slots', [{ x: 0, y: 0, width: 0.1, height: 0.1 }]);
    expect(view().slots).toEqual([]);
    expect(call('set-mode', 'slots')).toBeUndefined();
    expect(view().mode).toBe('view');

    call('set-tab', 'currency');
    call('set-slots', [
      { x: 0.5, y: 0.1, width: 0.1, height: 0.1 },
      { x: 0.1, y: 0.1, width: 0.1, height: 0.1 },
      { x: 0.1, y: 0.1, width: 0.001, height: 0.1 },
      { nope: true },
    ]);
    expect(view().slots.map((s) => s.x)).toEqual([0.1, 0.5]);
    call('set-tab', 'essence');
    expect(view().slots).toEqual([]);
    call('set-tab', 'currency');
    expect(view().slots).toHaveLength(2);
    call('clear-slots');
    expect(view().slots).toEqual([]);
  });

  it('opens the panel for calibration and leaves slot mode when the tab is not special', () => {
    const { call, view, overlay } = setup();
    call('set-mode', 'calibrate');
    expect(view().mode).toBe('calibrate');
    expect(overlay.open).toHaveBeenCalledWith('grid');
    call('set-tab', 'currency');
    call('set-mode', 'slots');
    expect(view().mode).toBe('slots');
    call('set-tab', 'normal');
    expect(view().mode).toBe('view');
  });

  it('closes the panel and ends calibration on the hotkey', () => {
    const { call, view, hotkeys, overlay } = setup();
    hotkeys.get('toggle')!();
    expect(overlay.open).toHaveBeenCalledWith('grid');
    call('set-mode', 'calibrate');
    hotkeys.get('toggle')!();
    expect(overlay.close).toHaveBeenCalledWith('grid');
    expect(view().mode).toBe('view');
  });
});

describe('highlights', () => {
  it('lights cells, switches to their tab and opens the panel', () => {
    const { call, view, overlay } = setup();
    const r = call<HighlightResult>('highlight', { tab: 'quad', targets: [{ x: 3, y: 4 }], source: 'x' });
    expect(r).toEqual({ ok: true });
    expect(view().tab).toBe('quad');
    expect(view().highlights).toEqual([
      { source: 'x', tab: 'quad', targets: [{ x: 3, y: 4 }], tone: 'accent', expiresAt: 1_000_000 + 30_000 },
    ]);
    expect(overlay.open).toHaveBeenCalledWith('grid');
  });

  it('refuses a bad request with a reason', () => {
    const { call, view } = setup();
    expect(call('highlight', { tab: 'normal', targets: [{ x: 99, y: 0 }] })).toEqual({
      ok: false,
      error: 'no target fits the tab',
    });
    expect(view().highlights).toEqual([]);
  });

  it('expires highlights on time and tells the UI', () => {
    vi.useFakeTimers();
    const { call, view, clock, emit } = setup({ highlightSeconds: 5 });
    call('highlight', { tab: 'normal', targets: [{ x: 0, y: 0 }] });
    call('highlight', { tab: 'normal', targets: [{ x: 1, y: 1 }], source: 'keep', ttlMs: 0 });
    emit.mockClear();
    clock.advance(5000);
    vi.advanceTimersByTime(5000);
    expect(emit).toHaveBeenCalledWith('changed');
    expect(view().highlights.map((h) => h.source)).toEqual(['keep']);
  });

  it('clears by source or all, and does not open the panel when the setting is off', () => {
    const { call, view, overlay } = setup({ openOnHighlight: false });
    call('highlight', { tab: 'normal', targets: [{ x: 0, y: 0 }], source: 'a' });
    call('highlight', { tab: 'normal', targets: [{ x: 1, y: 0 }], source: 'b' });
    expect(overlay.open).not.toHaveBeenCalled();
    call('clear-highlights', 'a');
    expect(view().highlights.map((h) => h.source)).toEqual(['b']);
    call('clear-highlights');
    expect(view().highlights).toEqual([]);
  });

  it('takes requests from the bus', () => {
    const { bus, view } = setup();
    const raw = bus as unknown as { emit(k: string, p: unknown): void };
    raw.emit('stash:highlight', { tab: 'normal', targets: [{ x: 2, y: 2 }], source: 'other' });
    expect(view().highlights.map((h) => h.source)).toEqual(['other']);
    raw.emit('stash:clear-highlight', { source: 'other' });
    expect(view().highlights).toEqual([]);
  });

  it('runs a test highlight on grid tabs and asks for slots on empty special tabs', () => {
    const { call, view } = setup();
    expect(call('test-highlight')).toEqual({ ok: true });
    expect(view().highlights[0]).toMatchObject({ source: 'test', expiresAt: 1_000_000 + 10_000 });
    call('set-tab', 'ritual');
    expect(call('test-highlight')).toEqual({ ok: false, error: 'This tab has no slots yet.' });
    call('set-slots', [{ x: 0.1, y: 0.1, width: 0.1, height: 0.1 }]);
    expect(call('test-highlight')).toEqual({ ok: true });
    expect(view().highlights[0]!.targets).toEqual([{ slot: 0 }]);
  });

  it('stops its timer on dispose', () => {
    vi.useFakeTimers();
    const { call, wired, emit } = setup();
    call('highlight', { tab: 'normal', targets: [{ x: 0, y: 0 }] });
    wired.dispose();
    emit.mockClear();
    vi.advanceTimersByTime(60_000);
    expect(emit).not.toHaveBeenCalled();
  });
});
