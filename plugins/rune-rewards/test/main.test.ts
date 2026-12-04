import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEventBus, type GameEvents } from '@divbelt/core';
import type { GameImage, MainContext, OcrLine } from '@divbelt/plugin-api';
import { kvStore, openDb } from '@divbelt/storage';
import { userMessage, wire } from '../src/main/index';
import type { ScanDeps } from '../src/main/scan';
import { defaultRegion } from '../src/shared/region';
import {
  REGION_PANEL,
  REWARDS_PANEL,
  type DebugData,
  type OcrFixture,
  type RuneView,
} from '../src/shared/types';
import { KEYBOARD_1080 } from './fixtures/panels';

const SOURCE = {
  rates: { exalted: 300, chaos: 30 },
  items: [
    { name: 'Divine Orb', detailsId: 'divine-orb', value: 1, icon: 'div.png' },
    { name: 'Exalted Orb', detailsId: 'exalted-orb', value: 1 / 300, icon: 'ex.png' },
    { name: 'Greater Exalted Orb', detailsId: null, value: 0.05, icon: 'gex.png' },
    { name: 'Chaos Orb', detailsId: 'chaos-orb', value: 1 / 30, icon: 'chaos.png' },
    { name: 'Orb of Alchemy', detailsId: 'orb-of-alchemy', value: 0.002, icon: null },
    { name: 'Masterwork Rune', detailsId: null, value: 0.6, icon: null },
  ],
};

const shot = (width = 1920, height = 1080, scale = 1): GameImage => ({
  width: width * scale,
  height: height * scale,
  scale,
  bgra: new Uint8Array(width * scale * height * scale * 4),
});

/** OCR that finds the fixture text only in a crop of the given width. */
const ocrFor =
  (width: number, lines: OcrLine[] = KEYBOARD_1080.lines) =>
  async (img: GameImage) =>
    img.width === width ? lines : [];

function setup(over: Partial<ScanDeps> = {}, settings: Record<string, unknown> = {}) {
  const db = openDb(':memory:');
  const bus = createEventBus<GameEvents>();
  const handlers = new Map<string, (...a: unknown[]) => unknown>();
  const hotkeys = new Map<string, () => void>();
  const emit = vi.fn();
  const open = new Set<string>();
  const overlay = {
    open: vi.fn((id: string) => open.add(id)),
    close: vi.fn((id: string) => open.delete(id)),
    toggle: vi.fn(),
    isOpen: (id: string) => open.has(id),
  };
  const clipboard = { readText: vi.fn(), writeText: vi.fn(async () => {}) };
  const ctx = {
    bus,
    store: kvStore(db, 'rune-rewards'),
    emit,
    overlay,
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    settings: { get: () => ({ hideAfter: 30, ...settings }), onChange: () => () => {} },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => handlers.set(m, fn),
    hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => {}) },
    services: {
      clipboard,
      hotkeyBindings: () => [{ id: 'rune-rewards/scan', label: '', hotkey: 'F6', pluginId: 'rune-rewards' }],
    },
  } as unknown as MainContext;
  const deps: ScanDeps = {
    capture: vi.fn(async () => shot()),
    ocr: vi.fn(ocrFor(293)),
    prices: async () => SOURCE,
    names: async () => ['Masterwork Rune'],
    icon: vi.fn(async (p: string) => `data:${p}`),
    ...over,
  };
  const wired = wire(ctx, deps, () => 5000);
  const call = <T>(m: string, ...a: unknown[]) => handlers.get(m)!(...a) as T;
  const view = () => call<RuneView>('view');
  return { call, view, hotkeys, emit, overlay, open, deps, clipboard, bus, wired };
}

afterEach(() => vi.useRealTimers());

describe('scan', () => {
  it('reads the default region once per press, prices the rewards and opens the panel', async () => {
    const t = setup();
    const done = t.call<Promise<unknown>>('scan', true);
    expect(t.view().scanning).toBe(true);
    expect(t.open.has(REWARDS_PANEL)).toBe(true);
    await done;
    const v = t.view();
    expect(t.deps.capture).toHaveBeenCalledTimes(1);
    expect(v.scanning).toBe(false);
    expect(v.hotkey).toBe('F6');
    const scan = v.scan!;
    expect(scan).toMatchObject({
      status: 'ok',
      source: 'keyboard',
      region: defaultRegion(v.size, 'keyboard'),
    });
    expect(scan.rewards.map((r) => [r.name, r.count, r.status, r.rank])).toEqual([
      ['Greater Exalted Orb', 3, 'priced', 4],
      ['Chaos Orb', 10, 'priced', 3],
      ['Divine Orb', 2, 'priced', 1],
      ['Unique Helmet', 1, 'no-price', null],
      ['Masterwork Rune', 1, 'priced', 2],
      ['Orb of Alchemy', 4, 'priced', 5],
    ]);
    expect(scan.rewards.find((r) => r.best)?.name).toBe('Divine Orb');
    expect(scan.rewards[0]?.icon).toBe('data:gex.png');
    expect(scan.rows[0]).toMatchObject({ x: 253, y: 149, width: 293, height: 48 });
    expect(scan.rows[4]).toMatchObject({ highTier: true, height: 81 });
    expect(t.emit).toHaveBeenCalledWith('scanned');
  });

  it('ignores a press while a scan runs', async () => {
    const t = setup();
    t.hotkeys.get('scan')!();
    t.hotkeys.get('scan')!();
    await vi.waitFor(() => expect(t.view().scanning).toBe(false));
    expect(t.deps.capture).toHaveBeenCalledTimes(1);
  });

  it('falls back to the controller region when the keyboard region holds no rewards', async () => {
    const t = setup({ ocr: vi.fn(ocrFor(375)) });
    await t.call('scan', true);
    expect(t.view().scan).toMatchObject({ status: 'ok', source: 'controller' });
    expect(t.deps.ocr).toHaveBeenCalledTimes(2);
  });

  it('reads only the chosen game UI region', async () => {
    const t = setup({ ocr: vi.fn(ocrFor(375)) }, { layout: 'keyboard' });
    await t.call('scan', true);
    expect(t.view().scan).toMatchObject({ status: 'empty', source: 'keyboard' });
    expect(t.deps.ocr).toHaveBeenCalledTimes(1);
  });

  it('reads the fitted region of this window size and maps it at display scaling', async () => {
    const t = setup({ capture: vi.fn(async () => shot(1920, 1080, 1.25)), ocr: vi.fn(ocrFor(375)) });
    const r = t.call<RuneView>('set-region', { x: 100, y: 200, width: 300, height: 500 });
    expect(r.calibrated).toBe(true);
    await t.call('scan', true);
    const scan = t.view().scan!;
    expect(scan).toMatchObject({
      status: 'ok',
      source: 'custom',
      region: { x: 100, y: 200, width: 300, height: 500 },
    });
    expect(scan.rows[0]).toMatchObject({ x: 100, y: 200, width: 300, height: 48 });
    t.call('reset-region');
    expect(t.view().calibrated).toBe(false);
  });

  it('says when the game is missing or the scan fails', async () => {
    const t = setup({ capture: async () => null });
    await t.call('scan', true);
    expect(t.view().scan).toMatchObject({ status: 'no-game', message: 'The game window was not found.' });
    const u = setup({ ocr: async () => Promise.reject(new Error('Windows OCR is not available.')) });
    await u.call('scan', true);
    expect(u.view().scan?.status).toBe('error');
    expect(u.view().scan?.message).toContain('Windows OCR is not available.');
  });

  it('keeps the rewards without prices when prices fail to load', async () => {
    const t = setup({ prices: () => Promise.reject(new Error('offline')) });
    await t.call('scan', true);
    const scan = t.view().scan!;
    expect(scan.priceNote).toBe('Prices are not available: offline');
    expect(scan.rewards.every((r) => r.status !== 'priced')).toBe(true);
  });

  it('keeps debug data with the crop as a PNG and copies it as a test fixture', async () => {
    const t = setup();
    await t.call('scan', true);
    const d = t.call<DebugData>('debug');
    expect(d.image?.startsWith('data:image/png;base64,iVBORw0KGgo')).toBe(true);
    expect([d.width, d.height, d.scale, d.gameHeight]).toEqual([293, 562, 1, 1080]);
    expect(d.rows).toHaveLength(6);
    expect(await t.call('copy-fixture')).toBe(true);
    const copied = JSON.parse((t.clipboard.writeText.mock.calls[0] as unknown as [string])[0]) as OcrFixture;
    expect(copied.gameHeight).toBe(1080);
    expect(copied.expected[0]).toEqual({ name: 'Greater Exalted Orb', count: 3 });
  });
});

describe('panels', () => {
  it('hides the prices after the set time', async () => {
    vi.useFakeTimers();
    const t = setup({}, { hideAfter: 10 });
    await t.call('scan', true);
    expect(t.open.has(REWARDS_PANEL)).toBe(true);
    vi.advanceTimersByTime(10_000);
    expect(t.open.has(REWARDS_PANEL)).toBe(false);
  });

  it('keeps the prices open when the time is 0 and closes them on request', async () => {
    vi.useFakeTimers();
    const t = setup({}, { hideAfter: 0 });
    await t.call('scan', true);
    vi.advanceTimersByTime(600_000);
    expect(t.open.has(REWARDS_PANEL)).toBe(true);
    t.call('close');
    expect(t.open.has(REWARDS_PANEL)).toBe(false);
  });

  it('opens the region panel to fit and tests without the price panel', async () => {
    const t = setup();
    await t.call('scan', true);
    t.call('set-mode', 'calibrate');
    expect(t.view().mode).toBe('calibrate');
    expect(t.open.has(REGION_PANEL)).toBe(true);
    expect(t.open.has(REWARDS_PANEL)).toBe(false);
    await t.call('scan', false);
    expect(t.open.has(REWARDS_PANEL)).toBe(false);
    t.call('set-mode', 'view');
    expect(t.open.has(REGION_PANEL)).toBe(false);
  });

  it('follows the game window size and saves regions per size', () => {
    const t = setup();
    t.call('set-region', { x: 10, y: 10, width: 200, height: 200 });
    t.bus.emit('game:window', {
      found: true,
      focused: true,
      bounds: { x: 0, y: 0, width: 2560, height: 1440 },
      fullscreen: false,
    });
    expect(t.view()).toMatchObject({ size: { width: 2560, height: 1440 }, calibrated: false });
    expect(t.view().region).toEqual(defaultRegion({ width: 2560, height: 1440 }, 'keyboard'));
    t.bus.emit('game:window', {
      found: true,
      focused: true,
      bounds: { x: 0, y: 0, width: 1920, height: 1080 },
      fullscreen: false,
    });
    expect(t.view().region).toEqual({ x: 10, y: 10, width: 200, height: 200 });
  });
});

describe('scan error text', () => {
  it('shows plain sentences and hides codes and paths', () => {
    expect(userMessage(new Error('Windows OCR is not available.'))).toBe('Windows OCR is not available.');
    expect(userMessage(new Error("UNKNOWN: unknown error, open 'C:\\Temp\\frame.png'"))).toBe(
      'The scan failed. See Logs for details.',
    );
    expect(userMessage(new Error('Could not read C\\frame.png.'))).toBe(
      'The scan failed. See Logs for details.',
    );
  });
});
