import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { defaultsOf, type SettingsValues } from '@divbelt/core';
import type { GameImage, MainContext, OcrLine } from '@divbelt/plugin-api';
import { kvStore, openDb } from '@divbelt/storage';
import plugin, { readLast, readSettings, wire } from '../src/main/index';
import { scanScreen, type ScanServices } from '../src/main/scanner';
import { manifest, PANEL } from '../src/shared/manifest';
import type { PoolView, ScanView } from '../src/shared/types';
import { line, panelScene, realIndex } from './fixtures';

const ROWS = [
  // row 1: sharp and soft reads agree
  ['+38% to Fire Resistance', '+38% to Flre Resistance'],
  // row 2: the sharp and soft reads lost the value; the close read of the left part has it
  [
    'increased Spirit Reservation Efficiency\nof Skills',
    'lncreased Spirit Reservation Efficiency of Skills',
    '38%',
  ],
  // row 3: both reads tie, so the sharp one stays
  ['+12 to Dexterity and lntelligence', '+12 to Dexterity and Intelligence'],
];
const HEADER = 'Doom Weave\nExpert Hexer|s Robe';
const TOOLTIP = 'Item Level: 82\nEnergy Shield: 312\n+31% to Cold Resistance';

const lines = (text: string): OcrLine[] => text.split('\n').map((t, i) => line(t, 0, i * 30));

/** Capture and OCR that answer like the game with the revealed choices open. */
function fakeScreen(over: { image?: GameImage | null; overview?: OcrLine[] } = {}) {
  const scene = panelScene();
  const replies = [...ROWS.flat(), HEADER, TOOLTIP];
  const sizes: Array<[number, number]> = [];
  const scales: Array<number | undefined> = [];
  let first = true;
  const services = {
    captureGame: vi.fn(async () => (over.image === undefined ? scene.image : over.image)),
    ocr: vi.fn(async (img: GameImage, opts?: { scale?: number }) => {
      scales.push(opts?.scale);
      sizes.push([img.width, img.height]);
      if (first) {
        first = false;
        return over.overview ?? scene.lines;
      }
      return lines(replies.shift() ?? '');
    }),
  } satisfies ScanServices;
  return { services, sizes, scales };
}

describe('scanner', () => {
  it('captures once, finds three rows and reads each row sharp and soft, and its left part only when it lacks a value', async () => {
    const { services, sizes, scales } = fakeScreen();
    const out = await scanScreen(services);
    expect(services.captureGame).toHaveBeenCalledOnce();
    expect(services.captureGame).toHaveBeenCalledWith();
    expect(out.status).toBe('ok');
    if (out.status !== 'ok') return;
    expect(out.choices).toEqual([
      '+38% to Fire Resistance',
      '38% increased Spirit Reservation Efficiency of Skills',
      '+12 to Dexterity and lntelligence',
    ]);
    expect(out.itemText).toBe(`${HEADER}\n${TOOLTIP}`);
    // overview, 2 + 3 + 2 row reads, header and tooltip
    expect(services.ocr).toHaveBeenCalledTimes(10);
    expect(sizes[0]).toEqual([1600, 900]);
    // the sharp read enlarges the row four times
    expect(sizes[1]).toEqual([out.rows[0]!.width * 4, out.rows[0]!.height * 4]);
    // every read goes to the engine at the size it was prepared at
    expect(new Set(scales)).toEqual(new Set([1]));
  });

  it('stops when the game is not found or the panel is not on screen', async () => {
    expect(await scanScreen(fakeScreen({ image: null }).services)).toEqual({ status: 'no-game' });
    const missing = fakeScreen({ overview: [] });
    expect(await scanScreen(missing.services)).toEqual({ status: 'not-found', rows: 0 });
    expect(missing.services.ocr).toHaveBeenCalledOnce();
  });
});

function setup(settings: SettingsValues = {}) {
  const db = openDb(':memory:');
  const handlers = new Map<string, (...a: unknown[]) => unknown>();
  const hotkeys = new Map<string, () => void>();
  const emit = vi.fn();
  const overlay = { open: vi.fn(), close: vi.fn(), toggle: vi.fn(), isOpen: () => false };
  let values: SettingsValues = { ...defaultsOf(manifest.settings!), ...settings };
  const listeners: Array<(v: SettingsValues) => void> = [];
  const store = kvStore(db, 'well-of-souls');
  const bases = [{ id: 'Metadata/Items/Armours/BodyArmours/FourBodyInt8', name: "Expert Hexer's Robe" }];
  const ix = realIndex();
  const robe = ix.pools.find((p) => p.itemClass === 'Body Armours' && p.tags[0] === 'int_armour')!;
  bases[0]!.id = `Metadata/Items/${robe.bases[0]}`;
  const ctx = {
    store,
    db,
    emit,
    overlay,
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    settings: {
      get: () => values,
      onChange: (fn: (v: SettingsValues) => void) => (listeners.push(fn), () => {}),
    },
    services: { data: async () => ({ bases: { all: () => bases } }) },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => handlers.set(m, fn),
    hotkeys: { on: (id: string, fn: () => void) => (hotkeys.set(id, fn), () => {}) },
  } as unknown as MainContext;
  const screen = fakeScreen();
  const w = wire(ctx, { load: async () => ix, services: screen.services, now: () => 1234 });
  const call = <T>(m: string, ...a: unknown[]) => handlers.get(m)!(...a) as Promise<T>;
  const set = (v: SettingsValues) => {
    values = { ...values, ...v };
    listeners.forEach((f) => f(values));
  };
  return { w, call, emit, overlay, hotkeys, screen, store, set, ctx };
}

describe('main side', () => {
  it('shows a hint before the first scan', async () => {
    const { call } = setup();
    const v = await call<ScanView>('view');
    expect(v.status).toBe('idle');
    expect(v.choices).toEqual([]);
  });

  it('scans once per key press, opens the panel and shows the matched choices', async () => {
    const { call, hotkeys, overlay, emit, screen, store } = setup();
    hotkeys.get('scan')!();
    // a press while a scan runs is ignored
    hotkeys.get('scan')!();
    expect(overlay.open).toHaveBeenCalledWith(PANEL);
    expect((await call<ScanView>('view')).status).toBe('scanning');
    await vi.waitFor(() => expect(emit).toHaveBeenCalledTimes(2));
    expect(screen.services.captureGame).toHaveBeenCalledOnce();
    const v = await call<ScanView>('view');
    expect(v).toMatchObject({
      status: 'ok',
      at: 1234,
      itemLabel: 'Body Armour',
      bonePart: 'Rib',
      warning: null,
    });
    expect(v.item).toMatchObject({ baseName: "Expert Hexer's Robe", itemLevel: 82, defence: 'int_armour' });
    expect(v.choices.map((c) => c.tier)).toEqual([2, 1, 1]);
    expect(v.choices.map((c) => c.exclusive)).toEqual([false, true, true]);
    expect(readLast(store.get('last', null))?.choices).toHaveLength(3);
  });

  it('applies new options to the last read without reading the screen again', async () => {
    const { w, call, set, screen, emit } = setup();
    await w.scan();
    set({ omen: 'ulaman' });
    expect(emit).toHaveBeenLastCalledWith('scan');
    const v = await call<ScanView>('view');
    expect(v.omen).toBe('ulaman');
    // the kurgal and amanamu choices cannot be offered under this omen
    expect(v.choices.map((c) => c.weight === null)).toEqual([false, true, true]);
    expect(screen.services.captureGame).toHaveBeenCalledOnce();
    const pool = await call<PoolView>('pool');
    expect(pool.candidates.every((c) => c.family === 'none' || c.family === 'ulaman')).toBe(true);
  });

  it('reports a missing panel and a failed read in plain words', async () => {
    const a = setup();
    a.screen.services.ocr.mockImplementationOnce(async () => []);
    await a.w.scan();
    expect(await a.call<ScanView>('view')).toMatchObject({ status: 'not-found' });
    const b = setup();
    b.screen.services.captureGame.mockRejectedValueOnce(new Error('boom'));
    await b.w.scan();
    expect((await b.call<ScanView>('view')).message).toBe('The screen could not be read: boom');
  });

  it('reads settings with defaults for bad values and ignores a malformed saved read', () => {
    const { ctx } = setup({ bone: 'golden', omen: 7, itemClass: '', showTags: 'yes' });
    expect(readSettings(ctx)).toEqual({ bone: 'preserved', omen: 'none', itemClass: 'auto', showTags: true });
    expect(readLast({ at: 1, choices: [3], item: { classes: [] }, itemText: '' })).toBeNull();
    expect(readLast(null)).toBeNull();
  });

  it('declares a hotkey no other tool uses by default, and a click-through panel', () => {
    expect(plugin.manifest.hotkeys![0]).toMatchObject({ id: 'scan', default: 'Ctrl+Shift+W' });
    const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
    const others = readdirSync(root)
      .filter((d) => d !== 'well-of-souls' && existsSync(join(root, d, 'src/shared/manifest.ts')))
      .flatMap((d) =>
        [
          ...readFileSync(join(root, d, 'src/shared/manifest.ts'), 'utf8').matchAll(/default: '([^']+)'/g),
        ].map((m) => m[1]!.toLowerCase()),
      );
    expect(others.length).toBeGreaterThan(10);
    expect(others).not.toContain('ctrl+shift+w');
    expect(plugin.manifest.panels![0]).toMatchObject({ interactive: false, transient: true });
  });
});
