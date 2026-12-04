import { describe, expect, it, vi } from 'vitest';
import { createEventBus, type GameEvents } from '@divbelt/core';
import { PriceIndex, type EconomySnapshot, type PriceEntry } from '@divbelt/economy';
import type { GameImage, MainContext } from '@divbelt/plugin-api';
import { bmpDataUrl, timeSlicer, wire } from '../src/main/index';
import { HIGHLIGHTS, RESULTS, type CaptureImage, type ScanView } from '../src/shared/types';
import { drawScene, loadIcons, type Placement } from './support/synth';

const icons = loadIcons();
const cdn = (name: string) => `https://web.poecdn.com/gen/image/${encodeURIComponent(name)}.png`;
const art = (name: string) => `Art/2DItems/${encodeURIComponent(name)}.dds`;

const entry = (name: string, group: string, value: number, category = group): PriceEntry => ({
  id: name,
  name,
  baseType: null,
  category,
  group,
  detailsId: null,
  value,
  volume: null,
  listings: 5,
  change: null,
  sparkline: [],
  icon: cdn(name),
  corrupted: false,
});

const snapshot: EconomySnapshot = {
  league: 'Test',
  fetchedAt: 1,
  rates: { exalted: 400, chaos: 8 },
  failed: [],
  entries: [
    entry('Mageblood', 'UniqueAccessories', 240, 'Belt'),
    entry('Headhunter', 'UniqueAccessories', 0.2, 'Belt'),
    entry('Tabula Rasa', 'UniqueArmours', 0.02, 'Body Armour'),
    entry('Omen of Light', 'Ritual', 0.5),
    // every other omen and ritual item of the fixtures, cheap
    ...icons
      .filter((i) => i.category !== 'Unique' && i.name !== 'Omen of Light')
      .map((i) => entry(i.name, 'Ritual', 0.01)),
  ],
};

const uniques = new Map(
  icons
    .filter((i) => i.category === 'Unique')
    .map((i) => [
      i.name,
      {
        id: i.name,
        name: i.name,
        item_class: 'Unknown',
        is_alternate_art: false,
        inventory_width: i.width,
        inventory_height: i.height,
        visual_identity: { dds_file: art(i.name), id: i.name },
      },
    ]),
);

const PLACED: Placement[] = [
  { name: 'Mageblood', col: 0, row: 0 },
  { name: 'Tabula Rasa', col: 2, row: 0 },
  { name: 'Omen of Light', col: 4, row: 0 },
  { name: 'Omen of Chance', col: 5, row: 0 },
  { name: 'Headhunter', col: 0, row: 3 },
  { name: 'Quill Rain', col: 6, row: 2 },
];

function setup(
  opts: {
    screen?: GameImage | null;
    settings?: Record<string, unknown>;
    icons?: boolean;
    scale?: number;
  } = {},
) {
  const scale = opts.scale ?? 1;
  const scene = drawScene(1920, 1080, icons, PLACED, { noise: 6 });
  const screen: GameImage | null = opts.screen === undefined ? { ...scene.image, scale } : opts.screen;
  const handlers = new Map<string, (...a: unknown[]) => unknown>();
  const hotkeys = new Map<string, () => void>();
  const open = new Set<string>();
  const overlay = {
    open: vi.fn((id: string) => void open.add(id)),
    close: vi.fn((id: string) => void open.delete(id)),
    toggle: vi.fn(),
    isOpen: (id: string) => open.has(id),
  };
  const iconPixels = vi.fn(async (path: string) => {
    if (opts.icons === false) return null;
    const name = decodeURIComponent(
      path.replace(/^.*\/(gen\/image\/|2DItems\/)/, '').replace(/\.(png|dds)$/, ''),
    );
    const i = icons.find((x) => x.name === name);
    return i ? { ...i.art, scale: 1 } : null;
  });
  const captureGame = vi.fn(async () => screen);
  const emit = vi.fn();
  const ctx = {
    pluginId: 'ritual-loot',
    bus: createEventBus<GameEvents>(),
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    emit,
    overlay,
    settings: { get: () => ({ ...opts.settings }), onChange: () => () => {} },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => handlers.set(m, fn),
    hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => {}) },
    services: {
      captureGame,
      iconPixels,
      icon: vi.fn(async (p: string) => `data:image/png;base64,${p.length}`),
      data: async () => ({ uniques }),
      economy: { prices: async () => new PriceIndex(snapshot), baseCurrency: () => 'auto' },
    },
  } as unknown as MainContext;
  wire(ctx, { tick: () => async () => {} });
  const call = <T>(m: string, ...a: unknown[]) => handlers.get(m)!(...a) as T;
  const view = () => call<ScanView>('view');
  const done = async () => {
    await vi.waitFor(() => expect(['done', 'error']).toContain(view().state), {
      timeout: 60_000,
      interval: 20,
    });
  };
  return { call, view, done, hotkeys, overlay, captureGame, iconPixels, emit, open };
}

describe('scanning', { timeout: 60_000 }, () => {
  it('scans once per key press and lists the rewards, most valuable first', async () => {
    const s = setup();
    expect(s.view().state).toBe('idle');
    s.hotkeys.get('scan')!();
    s.hotkeys.get('scan')!();
    expect(s.view().state).toBe('working');
    expect(s.open.has(RESULTS)).toBe(true);
    await s.done();
    expect(s.captureGame).toHaveBeenCalledTimes(1);
    const v = s.view();
    expect(v.state).toBe('done');
    expect(v.items.map((i) => i.name)).toEqual([
      'Mageblood',
      'Omen of Light',
      'Headhunter',
      'Tabula Rasa',
      'Omen of Chance',
      'Quill Rain',
    ]);
    expect(v.items.every((i) => i.confident)).toBe(true);
    expect(v.items.find((i) => i.name === 'Quill Rain')).toMatchObject({
      value: null,
      cells: { col: 6, row: 2, w: 2, h: 4 },
    });
    expect(v.rates).toEqual(snapshot.rates);
    expect(v.debug?.regions).toBe(6);
    expect(v.debug?.gridPx).toEqual({ x: 306, y: 266, width: 633, height: 527 });
  });

  it('lights up items above the threshold and opens the highlights', async () => {
    const s = setup();
    s.hotkeys.get('scan')!();
    await s.done();
    const tiers = Object.fromEntries(s.view().items.map((i) => [i.name, i.tier]));
    expect(tiers).toMatchObject({
      Mageblood: 'divine',
      'Omen of Light': 'valuable',
      Headhunter: 'valuable',
      'Tabula Rasa': null,
      'Omen of Chance': null,
    });
    expect(s.open.has(HIGHLIGHTS)).toBe(true);
  });

  it('follows the threshold setting without a new scan', async () => {
    const s = setup({ settings: { threshold: 1000 } });
    s.hotkeys.get('scan')!();
    await s.done();
    expect(
      s
        .view()
        .items.filter((i) => i.tier)
        .map((i) => i.name),
    ).toEqual(['Mageblood']);
  });

  it('keeps the highlights closed when they are turned off', async () => {
    const s = setup({ settings: { highlights: false } });
    s.hotkeys.get('scan')!();
    await s.done();
    expect(s.open.has(HIGHLIGHTS)).toBe(false);
  });

  it('puts item boxes in game window units', async () => {
    const s = setup({ scale: 1.25 });
    s.hotkeys.get('scan')!();
    await s.done();
    const mage = s.view().items.find((i) => i.name === 'Mageblood')!;
    expect(mage.box.x).toBeCloseTo((306 + 3) / 1.25, 0);
    expect(mage.box.y).toBeCloseTo((266 + 3) / 1.25, 0);
  });

  it('prepares each icon once and reuses it on the next scan', async () => {
    const s = setup();
    s.hotkeys.get('scan')!();
    await s.done();
    const first = s.iconPixels.mock.calls.length;
    expect(first).toBe(icons.length);
    s.hotkeys.get('scan')!();
    await vi.waitFor(() => expect(s.captureGame).toHaveBeenCalledTimes(2));
    await s.done();
    expect(s.iconPixels.mock.calls.length).toBe(first);
    expect(s.view().catalogue).toEqual({ ready: icons.length, failed: 0 });
  });

  it('says so when the game window is missing', async () => {
    const s = setup({ screen: null });
    s.hotkeys.get('scan')!();
    await s.done();
    expect(s.view()).toMatchObject({ state: 'error', message: 'The game window was not found.' });
  });

  it('says so when no icon loads', async () => {
    const s = setup({ icons: false });
    s.hotkeys.get('scan')!();
    await s.done();
    expect(s.view().state).toBe('error');
    expect(s.view().message).toMatch(/No item icons/);
    expect(s.view().catalogue.failed).toBeGreaterThan(0);
  });

  it('says so when the window shows no rewards', async () => {
    const empty = drawScene(1920, 1080, icons, []).image;
    const s = setup({ screen: { ...empty, scale: 1 } });
    s.hotkeys.get('scan')!();
    await s.done();
    expect(s.view()).toMatchObject({ state: 'done', items: [] });
    expect(s.view().message).toMatch(/No rewards found/);
    expect(s.open.has(HIGHLIGHTS)).toBe(false);
  });
});

describe('panel methods', { timeout: 60_000 }, () => {
  it('closes the highlights on dismiss, but not while a scan runs', async () => {
    const s = setup();
    s.hotkeys.get('scan')!();
    s.call('dismiss');
    expect(s.overlay.close).toHaveBeenCalledTimes(1);
    await s.done();
    expect(s.open.has(HIGHLIGHTS)).toBe(true);
    s.call('dismiss');
    expect(s.open.has(HIGHLIGHTS)).toBe(false);
  });

  it('hands out the last grid capture and item art', async () => {
    const s = setup();
    expect(s.call('capture')).toBeNull();
    s.hotkeys.get('scan')!();
    await s.done();
    const shot = s.call<CaptureImage>('capture');
    expect(shot).toMatchObject({ width: 633, height: 527 });
    expect(shot.url.startsWith('data:image/bmp;base64,')).toBe(true);
    await expect(s.call<Promise<string>>('icon', 'Art/x.dds')).resolves.toMatch(/^data:image\/png/);
  });

  it('scans from the page button too', async () => {
    const s = setup();
    s.call('scan');
    await s.done();
    expect(s.view().items.length).toBe(PLACED.length);
  });
});

describe('helpers', () => {
  it('writes a top-down 32-bit BMP', () => {
    const url = bmpDataUrl({ width: 2, height: 1, bgra: new Uint8Array([1, 2, 3, 255, 4, 5, 6, 255]) });
    const buf = Buffer.from(url.split(',')[1]!, 'base64');
    expect(buf.toString('ascii', 0, 2)).toBe('BM');
    expect(buf.readInt32LE(22)).toBe(-1);
    expect(buf.readUInt16LE(28)).toBe(32);
    expect([...buf.subarray(54)]).toEqual([1, 2, 3, 255, 4, 5, 6, 255]);
  });

  it('keeps the event loop free while a long job runs in slices', async () => {
    const tick = timeSlicer(10);
    let maxGap = 0;
    let last = performance.now();
    const timer = setInterval(() => {
      const t = performance.now();
      maxGap = Math.max(maxGap, t - last);
      last = t;
    }, 1);
    const end = performance.now() + 150;
    while (performance.now() < end) {
      for (let i = 0; i < 1e4; i++) Math.sqrt(i);
      await tick();
    }
    clearInterval(timer);
    expect(maxGap).toBeLessThan(60);
  });
});
