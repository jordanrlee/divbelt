import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { buildGameData, type RepoeFiles } from '@divbelt/data';
import type { MainContext } from '@divbelt/plugin-api';
import { openDb } from '@divbelt/storage';
import type * as Trade from '@divbelt/trade';
import plugin from '../src/main/index';
import type { Draft, ImportReport, Outcome, TradeLink } from '../src/shared/types';

const search = vi.fn(async () => ({ id: 'QX', total: 1, result: [] }));
vi.mock('@divbelt/trade', async (orig) => ({
  ...(await orig<typeof Trade>()),
  TradeClient: class {
    search = search;
  },
}));

const root = join(__dirname, '../../..');
const fx = (p: string) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const data = buildGameData(
  {
    base_items: fx('packages/data/test/fixtures/base_items.json'),
    mods: fx('packages/data/test/fixtures/mods.json'),
    stat_descriptions: fx('packages/data/test/fixtures/stat_descriptions.json'),
    map_stat_descriptions: [],
    endgame_map_stat_descriptions: [],
    tablet_stat_descriptions: [],
    sanctum_relic_stat_descriptions: [],
    item_classes: {},
    uniques: {},
    world_areas: {},
  } as unknown as RepoeFiles,
  'test',
);
const url = (id: string) => `https://www.pathofexile.com/trade2/search/poe2/Standard/${id}`;

function activate(capture: string | null = null) {
  const methods = new Map<string, (...a: unknown[]) => unknown>();
  const hotkeys = new Map<string, () => void>();
  const order: string[] = [];
  const db = openDb(':memory:');
  db.migrate(plugin.migrations!);
  const ctx = {
    db,
    log: { error: vi.fn() },
    emit: vi.fn(),
    settings: { get: () => ({ minPercent: 90, includeImplicits: true, onlineOnly: true }) },
    hotkeys: { on: (id: string, fn: () => void) => void hotkeys.set(id, fn) },
    overlay: { open: vi.fn(() => order.push('open')), toggle: vi.fn() },
    handle: (m: string, fn: (...a: unknown[]) => unknown) => void methods.set(m, fn),
    services: {
      data: async () => data,
      economy: { league: () => 'Standard' },
      captureItem: vi.fn(async () => (order.push('capture'), capture)),
      openExternal: vi.fn(async () => undefined),
      clipboard: { writeText: vi.fn(async () => undefined) },
    },
  };
  void plugin.activate(ctx as unknown as MainContext);
  const call = <T>(m: string, ...a: unknown[]) => Promise.resolve(methods.get(m)!(...a)) as Promise<T>;
  return { ctx, hotkeys, order, call };
}

describe('trade links main', () => {
  it('captures the item before opening the panel, then saves the draft', async () => {
    const text = readFileSync(join(root, 'packages/item-parser/test/fixtures/rare-body-armour.txt'), 'utf8');
    const { hotkeys, order, call, ctx } = activate(text);
    hotkeys.get('save-item')!();
    await vi.waitFor(async () => expect((await call<Draft>('draft')).state).toBe('ready'));
    expect(order).toEqual(['capture', 'open']);
    const d = await call<Draft>('draft');
    const saved = await call<Draft>('save-draft', 'Jacket', d.spec);
    expect(saved).toMatchObject({ state: 'saved', url: url('QX') });
    expect(search).toHaveBeenCalledWith('Standard', expect.objectContaining({ query: expect.any(Object) }));
    expect(ctx.emit).toHaveBeenCalledWith('changed');
    expect(await call('rename-draft', 'Better jacket')).toMatchObject({ name: 'Better jacket' });
  });

  it('says when no item is under the cursor', async () => {
    const { hotkeys, call } = activate(null);
    hotkeys.get('save-item')!();
    await vi.waitFor(async () =>
      expect((await call<Draft>('draft')).error).toContain('No item under the cursor'),
    );
  });

  it('opens a saved link in the browser and records the use', async () => {
    const { call, ctx } = activate();
    const added = await call<Outcome<TradeLink>>('add-link', { name: 'A', url: url('a') });
    if (!added.ok) throw new Error(added.error);
    expect(await call('open-link', added.value.id)).toEqual({ ok: true, value: null });
    expect(ctx.services.openExternal).toHaveBeenCalledWith(url('a'));
    expect((await call<Outcome<null>>('open-link', 999)).ok).toBe(false);
  });

  it('imports and lists parse skips before store skips', async () => {
    const { call } = activate();
    await call('add-link', { name: 'A', url: url('a') });
    const out = await call<Outcome<ImportReport>>(
      'import',
      JSON.stringify([{ name: 'A again', url: url('a') }, { name: 'Bad' }, { name: 'B', url: url('b') }]),
    );
    expect(out).toEqual({
      ok: true,
      value: {
        added: [{ name: 'B', url: url('b') }],
        skipped: [
          { name: 'Bad', reason: 'It has no link.' },
          { name: 'A again', reason: 'Already saved as "A".' },
        ],
      },
    });
    const json = JSON.parse(await call<string>('export'));
    expect(json.links.map((l: { name: string }) => l.name)).toEqual(['A', 'B']);
  });

  it('toggles the favorites panel', () => {
    const { hotkeys, ctx } = activate();
    hotkeys.get('favorites')!();
    expect(ctx.overlay.toggle).toHaveBeenCalledWith('favorites');
  });
});
