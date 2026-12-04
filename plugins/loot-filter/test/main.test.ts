import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createEventBus, type GameEvents, type SettingsValues } from '@divbelt/core';
import type { GameData } from '@divbelt/data';
import { PriceIndex, type EconomySnapshot } from '@divbelt/economy';
import type { MainContext } from '@divbelt/plugin-api';
import { toolSink } from '@divbelt/plugin-api/testing';
import { kvStore, openDb } from '@divbelt/storage';
import { detectFolder, listFilters, writeManaged } from '../src/main/files';
import { CODEC_PCM16 } from '../src/main/fsb';
import { priceLookup, wire } from '../src/main/index';
import { BANK_PATH } from '../src/main/sounds';
import { HEADER_MARK } from '../src/shared/layers';
import type {
  LookupResult,
  Overview,
  Profile,
  Review,
  RuleView,
  SoundFile,
  Status,
  TierFamily,
  TierPreview,
} from '../src/shared/types';
import { bank, fsb5, tone } from './fsb-fixture';

const TIERS = readFileSync(join(__dirname, 'fixtures', 'tiers.filter'), 'utf8');
const temp = () => mkdtempSync(join(tmpdir(), 'divbelt-filter-'));

const BASES = [
  { name: 'Iron Ring', itemClass: 'Ring' },
  { name: 'Gold Ring', itemClass: 'Ring' },
  { name: 'Chaos Orb', itemClass: 'StackableCurrency' },
];
const data = {
  bases: {
    all: () => BASES,
    fromMagicName: (n: string) => BASES.find((b) => n.includes(b.name)),
  },
  currencies: new Map([['Exalted Orb', { name: 'Exalted Orb', description: '', icon: null }]]),
  itemClasses: {
    Ring: { name: 'Rings', category: null, category_id: null },
    StackableCurrency: { name: 'Stackable Currency', category: null, category_id: null },
  },
} as unknown as GameData;

const entry = (name: string, value: number, baseType: string | null = null) => ({
  id: name,
  name,
  baseType,
  category: baseType ? 'unique' : 'currency',
  group: baseType ? 'UniqueAccessories' : 'Currency',
  detailsId: null,
  value,
  volume: null,
  listings: 10,
  change: null,
  sparkline: [],
  icon: null,
  corrupted: false,
});
const SNAPSHOT: EconomySnapshot = {
  league: 'Test league',
  fetchedAt: 1_000,
  rates: { exalted: 100, chaos: 20 },
  entries: [
    entry('Divine Orb', 1),
    entry('Mirror of Kalandra', 500),
    entry('Exalted Orb', 0.01),
    entry('Chaos Orb', 0.06),
    entry('Orb of Transmutation', 0.0005),
    entry('Orb of Augmentation', 0.08),
    entry('Ring of Riches', 3, 'Iron Ring'),
    entry('Other Ring', 0.2, 'Iron Ring'),
  ],
  failed: [],
};

const RING = `Item Class: Rings
Rarity: Normal
Iron Ring
--------
Item Level: 70
`;

function setup(
  opts: {
    folder?: string;
    home?: string;
    settings?: SettingsValues;
    item?: string | null;
    game?: string | null;
  } = {},
) {
  const db = openDb(':memory:');
  const handlers = new Map<string, (...a: unknown[]) => unknown>();
  const hotkeys = new Map<string, () => void>();
  const emit = vi.fn();
  const overlay = { open: vi.fn(), close: vi.fn(), toggle: vi.fn(), isOpen: vi.fn(() => false) };
  const settings: SettingsValues = { folder: opts.folder ?? '', currency: 'exalted', ...opts.settings };
  const showAppPage = vi.fn();
  let ids = 0;
  const tools = toolSink();
  const ctx = {
    pluginId: 'loot-filter',
    tool: tools.tool,
    bus: createEventBus<GameEvents>(),
    log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    store: kvStore(db, 'loot-filter'),
    db,
    settings: { get: () => settings, onChange: () => () => {} },
    hotkeys: {
      on: (id: string, fn: () => void) => {
        hotkeys.set(id, fn);
        return () => {};
      },
    },
    overlay,
    handle: (m: string, fn: (...a: never[]) => unknown) =>
      handlers.set(m, fn as (...a: unknown[]) => unknown),
    emit,
    services: {
      data: async () => data,
      economy: {
        league: () => 'Test league',
        baseCurrency: () => 'auto',
        prices: async () => new PriceIndex(SNAPSHOT),
        status: () => ({}),
      },
      captureItem: vi.fn(async () => (opts.item === undefined ? RING : opts.item)),
      currentZone: () => ({ name: 'Zone', areaLevel: 70, at: 0 }),
      showAppPage,
      gameFolder: async () => opts.game ?? null,
    },
    paths: { userData: '', cache: '', documents: '' },
  } as unknown as MainContext;
  wire(ctx, { home: opts.home ?? temp(), newId: () => `p${++ids}` });
  const call = async <T>(m: string, ...args: unknown[]) => (await handlers.get(m)!(...args)) as T;
  return { call, emit, overlay, hotkeys, showAppPage, ctx, tools };
}

function gameFolder() {
  const home = temp();
  const folder = join(home, 'Documents', 'My Games', 'Path of Exile 2');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'Tiers.filter'), TIERS);
  return { home, folder };
}

describe('filter folder', () => {
  it('prefers the folder that holds the game config, then one with filters', () => {
    const home = temp();
    const docs = join(home, 'Documents', 'My Games', 'Path of Exile 2');
    const cloud = join(home, 'OneDrive', 'Documents', 'My Games', 'Path of Exile 2');
    expect(detectFolder(home)).toBeNull();
    mkdirSync(docs, { recursive: true });
    mkdirSync(cloud, { recursive: true });
    expect(detectFolder(home)).toBe(docs);
    writeFileSync(join(cloud, 'a.filter'), 'Show');
    expect(detectFolder(home)).toBe(cloud);
    writeFileSync(join(docs, 'poe2_production_Config.ini'), '');
    expect(detectFolder(home)).toBe(docs);
  });

  it('takes the game folder in the reported Documents folder over every guess', () => {
    const home = temp();
    const docs = join(home, 'Documents', 'My Games', 'Path of Exile 2');
    const moved = join(home, 'D', 'My Games', 'Path of Exile 2');
    mkdirSync(docs, { recursive: true });
    mkdirSync(moved, { recursive: true });
    writeFileSync(join(docs, 'poe2_production_Config.ini'), '');
    expect(detectFolder(home, join(home, 'D'))).toBe(moved);
    expect(detectFolder(home, join(home, 'missing'))).toBe(docs);
  });

  it('lists filters but not the managed files', async () => {
    const dir = temp();
    writeFileSync(join(dir, 'B.filter'), 'Show');
    writeFileSync(join(dir, 'A.filter'), 'Show');
    writeFileSync(join(dir, 'A (DivBelt).filter'), `${HEADER_MARK}.`);
    writeFileSync(join(dir, 'notes.txt'), '');
    expect((await listFilters(dir)).map((f) => f.name)).toEqual(['A.filter', 'B.filter']);
  });

  it('never writes over a file DivBelt did not write, nor any non-managed name', async () => {
    const dir = temp();
    writeFileSync(join(dir, 'Mine (DivBelt).filter'), 'Show # my own file');
    await expect(writeManaged(dir, 'Mine (DivBelt).filter', 'x', 'Show # my own file')).rejects.toThrow(
      /did not write it/,
    );
    expect(readFileSync(join(dir, 'Mine (DivBelt).filter'), 'utf8')).toBe('Show # my own file');
    await expect(writeManaged(dir, 'Mine.filter', `${HEADER_MARK}.`, null)).rejects.toThrow(
      /managed file names/,
    );
    await expect(writeManaged(dir, '../x (DivBelt).filter', `${HEADER_MARK}.`, null)).rejects.toThrow();
    expect(readdirSync(dir)).toEqual(['Mine (DivBelt).filter']);
  });

  it('writes only when the file still holds what the review saw', async () => {
    const dir = temp();
    await expect(
      writeManaged(dir, 'A (DivBelt).filter', `${HEADER_MARK}. one`, `${HEADER_MARK}. old`),
    ).rejects.toThrow(/changed since the review/);
    await writeManaged(dir, 'A (DivBelt).filter', `${HEADER_MARK}. one`, null);
    await writeManaged(dir, 'A (DivBelt).filter', `${HEADER_MARK}. two`, `${HEADER_MARK}. one`);
    expect(readFileSync(join(dir, 'A (DivBelt).filter'), 'utf8')).toBe(`${HEADER_MARK}. two`);
    expect(readdirSync(dir)).toEqual(['A (DivBelt).filter']);
  });
});

describe('wire', () => {
  it('finds the game folder, lists filters and starts with the default profile', async () => {
    const { home, folder } = gameFolder();
    const w = setup({ home });
    const s = await w.call<Status>('status');
    expect(s).toMatchObject({
      folder,
      detected: true,
      active: 'default',
      source: null,
      target: null,
      error: null,
    });
    expect(s.files.map((f) => f.name)).toEqual(['Tiers.filter']);
    expect(await w.call('overview')).toBeNull();
  });

  it('uses the folder setting and says when the folder is missing', async () => {
    const w = setup({ folder: join(temp(), 'missing') });
    expect((await w.call<Status>('status')).error).toMatch(/cannot be read/);
    const none = setup({ home: temp() });
    expect((await none.call<Status>('status')).error).toMatch(/not found/);
  });

  it('edits a rule, reviews the diff, writes the managed file and leaves the base filter alone', async () => {
    const { home, folder } = gameFolder();
    const w = setup({ home });
    await w.call('set-source', 'Tiers.filter');
    const ov = await w.call<Overview>('overview');
    expect(ov.categories.map((c) => c.label)).toEqual([
      'Currency',
      'Decorators, rare',
      'Waystones',
      'Uniques',
      'Amulets, Rings',
      'Rings',
      'Body Armours',
    ]);
    const [t1] = await w.call<RuleView[]>('rules', 'type:currency');
    await w.call('edit-rule', t1!.ref, { style: { SetFontSize: ['44'], Bogus: ['1'] }, visibility: 'Show' });
    expect((await w.call<Profile>('profile')).rules).toEqual([
      { ref: t1!.ref, style: { SetFontSize: ['44'] } },
    ]);
    expect(w.emit).toHaveBeenCalledWith('changed');

    const review = await w.call<Review>('review');
    expect(review).toMatchObject({ target: 'Tiers (DivBelt).filter', against: 'base', blocked: null });
    expect(
      review.rows.filter((r) => r.kind !== 'context' && r.kind !== 'gap').map((r) => 'text' in r && r.text),
    ).toEqual([
      `${HEADER_MARK}. Base filter: "Tiers.filter". Profile: "Default".`,
      '# DivBelt writes this file again on each write; change the profile in DivBelt, not this file.',
      '\tSetFontSize 45',
      '\tSetFontSize 44',
    ]);
    await expect(w.call('write', 'wrong')).rejects.toThrow(/Review the changes/);
    expect(await w.call('write', review.hash)).toBe('Tiers (DivBelt).filter');
    expect(readFileSync(join(folder, 'Tiers.filter'), 'utf8')).toBe(TIERS);
    const managed = readFileSync(join(folder, 'Tiers (DivBelt).filter'), 'utf8');
    expect(managed.split('\n').slice(2).join('\n')).toBe(TIERS.replace('SetFontSize 45', 'SetFontSize 44'));

    const again = await w.call<Review>('review');
    expect(again).toMatchObject({ against: 'managed', added: 0, removed: 0, rows: [] });
    await w.call('revert-rule', t1!.ref);
    const back = await w.call<Review>('review');
    expect(back.rows.filter((r) => r.kind === 'added').map((r) => 'text' in r && r.text)).toEqual([
      '\tSetFontSize 45',
    ]);
  });

  it('refuses to write when a user file has the managed name', async () => {
    const { home, folder } = gameFolder();
    writeFileSync(join(folder, 'Tiers (DivBelt).filter'), 'Show # hand made');
    const w = setup({ home });
    await w.call('set-source', 'Tiers.filter');
    const review = await w.call<Review>('review');
    expect(review.blocked).toMatch(/did not write it/);
    await expect(w.call('write', review.hash)).rejects.toThrow(/did not write it/);
    expect(readFileSync(join(folder, 'Tiers (DivBelt).filter'), 'utf8')).toBe('Show # hand made');
  });

  it('refuses to write when the profile changed after the review', async () => {
    const { home } = gameFolder();
    const w = setup({ home });
    await w.call('set-source', 'Tiers.filter');
    const review = await w.call<Review>('review');
    await w.call('style-category', 'type:currency', { SetFontSize: ['20'] });
    await expect(w.call('write', review.hash)).rejects.toThrow(/changed since the review/);
  });

  it('keeps profiles apart and writes one managed file per profile', async () => {
    const { home } = gameFolder();
    const w = setup({ home });
    await w.call('set-source', 'Tiers.filter');
    expect(await w.call('add-profile', 'Maps')).toBe('p1');
    let s = await w.call<Status>('status');
    expect(s).toMatchObject({
      active: 'p1',
      source: 'Tiers.filter',
      target: 'Tiers (DivBelt, Maps).filter',
    });
    await w.call('style-category', 'type:uniques', { SetFontSize: ['20'] });
    await w.call('select-profile', 'default');
    expect((await w.call<Profile>('profile')).categories).toEqual({});
    await w.call('rename-profile', 'p1', 'Juice');
    expect(await w.call('delete-profile', 'default')).toBe(false);
    expect(await w.call('delete-profile', 'p1')).toBe(true);
    s = await w.call<Status>('status');
    expect(s.profiles.map((p) => p.name)).toEqual(['Default']);
  });

  it('adds base overrides from game data and goes back to the base filter', async () => {
    const { home } = gameFolder();
    const w = setup({ home });
    await w.call('set-source', 'Tiers.filter');
    expect(await w.call('bases')).toEqual([
      { name: 'Chaos Orb', itemClass: 'Stackable Currency' },
      { name: 'Gold Ring', itemClass: 'Rings' },
      { name: 'Iron Ring', itemClass: 'Rings' },
    ]);
    await w.call('set-override', {
      baseType: 'Iron Ring',
      visibility: 'Hide',
      style: { SetFontSize: ['20'] },
    });
    await expect(w.call('set-override', { baseType: '' })).rejects.toThrow(/Pick a base/);
    const review = await w.call<Review>('review');
    expect(review.added).toBeGreaterThan(10);
    await w.call('reset-profile');
    const p = await w.call<Profile>('profile');
    expect(p).toMatchObject({ overrides: [], rules: [], moves: [], categories: {}, source: 'Tiers.filter' });
  });

  it('proposes tier moves from prices and stores the picked ones', async () => {
    const { home } = gameFolder();
    const w = setup({ home });
    await w.call('set-source', 'Tiers.filter');
    const fams = await w.call<TierFamily[]>('families');
    const cur = fams.find((f) => f.key === 'type:currency')!;
    const [t1, t2, t3] = cur.tiers.map((t) => t.ref.hash);
    await w.call('set-tier-rule', 'type:currency', {
      unit: 'exalted',
      thresholds: { [t1!]: 50, [t2!]: 2, [t3!]: 0 },
    });
    const preview = await w.call<TierPreview>('propose-tiers', 'type:currency');
    expect(preview).toMatchObject({ league: 'Test league', unpriced: [], ambiguous: [] });
    expect(preview.proposals.map((p) => p.baseType)).toEqual(['Exalted Orb', 'Orb of Augmentation']);
    await w.call(
      'apply-moves',
      preview.proposals.slice(0, 1).map((p) => ({ baseType: p.baseType, from: p.from.ref, to: p.to.ref })),
    );
    const after = await w.call<TierFamily[]>('families');
    expect(after.find((f) => f.key === 'type:currency')!.tiers[2]!.bases).toContain('Exalted Orb');
    const second = await w.call<TierPreview>('propose-tiers', 'type:currency');
    expect(second.proposals.map((p) => p.baseType)).toEqual(['Orb of Augmentation']);
    await w.call('remove-move', 'Exalted Orb', t2);
    expect((await w.call<Profile>('profile')).moves).toEqual([]);
  });

  it('prices unique bases by their best unique', () => {
    const index = new PriceIndex(SNAPSHOT);
    expect(priceLookup(index, true)('Iron Ring')).toBe(3);
    expect(priceLookup(index, false)('Iron Ring')).toBeUndefined();
    expect(priceLookup(index, false)('divine orb')).toBe(1);
  });

  it('looks up the hovered item and adds a quick override', async () => {
    const { home } = gameFolder();
    const w = setup({ home });
    await w.call('set-source', 'Tiers.filter');
    w.hotkeys.get('lookup')!();
    await vi.waitFor(() => expect(w.emit).toHaveBeenCalledWith('lookup', expect.anything()));
    const r = await w.call<LookupResult>('lookup');
    expect(w.overlay.open).toHaveBeenCalledWith('lookup', { id: 1 });
    expect(r).toMatchObject({
      state: 'done',
      baseType: 'Iron Ring',
      rule: { visibility: 'Hide', category: 'Rings' },
    });
    await w.call('quick-override', 'Iron Ring', 'Show');
    expect((await w.call<LookupResult>('lookup')).override).toMatchObject({ visibility: 'Show' });
    await w.call('quick-override', 'Iron Ring', null);
    expect((await w.call<Profile>('profile')).overrides).toEqual([]);
    await w.call('open-editor');
    expect(w.showAppPage).toHaveBeenCalledWith('tool:loot-filter/editor');
  });

  it('says so when nothing is under the cursor', async () => {
    const { home } = gameFolder();
    const w = setup({ home, item: null });
    w.hotkeys.get('lookup')!();
    await vi.waitFor(() => expect(w.emit).toHaveBeenCalledWith('lookup', expect.anything()));
    expect(await w.call<LookupResult>('lookup')).toMatchObject({ state: 'error', message: /No item/ });
  });
});

describe('Claude tools', () => {
  type ToolRule = {
    index: number;
    hash: string;
    label: string;
    visibility: string;
    numbers: Array<{ at: number; keyword: string; value: number }>;
    style: Record<string, string[]>;
  };

  it('reads the setup and rules, and changes only the profile until the player writes', async () => {
    const { home, folder } = gameFolder();
    const w = setup({ home });
    const { tools } = w;
    expect(tools.names()).toEqual([
      'apply_tier_moves',
      'edit_rule',
      'remove_base',
      'revert_rule',
      'rules',
      'set_base',
      'status',
      'tier_prices',
    ]);
    expect(['status', 'rules', 'tier_prices'].map((n) => tools.def(n).access)).toEqual([
      'read',
      'read',
      'read',
    ]);
    expect(await tools.call('status', {})).toMatchObject({ baseFilter: null, filters: ['Tiers.filter'] });
    await expect(tools.call('rules', { search: 'divine' })).rejects.toThrow('Pick a base filter first.');

    await w.call('set-source', 'Tiers.filter');
    const st = (await tools.call('status', {})) as {
      writesTo: string;
      categories: Array<{ key: string; rules: number }>;
    };
    expect(st.writesTo).toBe('Tiers (DivBelt).filter');
    expect(st.categories[0]).toEqual({ key: 'type:currency', label: 'Currency', rules: 3, edited: false });

    const found = (await tools.call('rules', { search: 'Divine Orb' })) as {
      count: number;
      rules: ToolRule[];
    };
    expect(found.count).toBe(1);
    const t1 = found.rules[0]!;
    expect(t1.style.SetFontSize).toEqual(['45']);
    await tools.call('edit_rule', {
      index: t1.index,
      hash: t1.hash,
      style: {
        fontSize: 44,
        sound: { id: 6, volume: 200 },
        minimapIcon: { size: 'Small', color: 'Purple', shape: 'Moon' },
        beam: null,
      },
    });
    const edited = (await w.call<Profile>('profile')).rules[0]!;
    expect(edited.style).toEqual({
      SetFontSize: ['44'],
      PlayAlertSound: ['6', '200'],
      PlayAlertSoundPositional: null,
      CustomAlertSound: null,
      CustomAlertSoundOptional: null,
      MinimapIcon: ['2', 'Purple', 'Moon'],
      PlayEffect: null,
    });

    const way = ((await tools.call('rules', { category: 'type:waystones' })) as { rules: ToolRule[] })
      .rules[0]!;
    expect(way.numbers.map((n) => n.keyword)).toEqual(['WaystoneTier', 'WaystoneTier']);
    const res = (await tools.call('edit_rule', {
      index: way.index,
      hash: way.hash,
      visibility: 'Hide',
      numbers: [{ at: way.numbers[0]!.at, operator: '>=', value: 8 }],
    })) as { rule: ToolRule };
    expect(res.rule).toMatchObject({ visibility: 'Hide', numbers: [{ value: 8 }, { value: 11 }] });
    await expect(
      tools.call('edit_rule', {
        index: way.index,
        hash: way.hash,
        numbers: [{ at: 99, operator: '>=', value: 1 }],
      }),
    ).rejects.toThrow(/no number at 99/);
    await expect(
      tools.call('edit_rule', { index: way.index, hash: 'stale', visibility: 'Show' }),
    ).rejects.toThrow(/base filter changed/);
    await expect(
      tools.call('edit_rule', { index: t1.index, hash: t1.hash, style: { fontSize: 99 } }),
    ).rejects.toThrow();

    await tools.call('set_base', { baseType: 'Gold Ring', visibility: 'Hide' });
    await expect(tools.call('set_base', { baseType: 'Golden Ring', visibility: 'Hide' })).rejects.toThrow(
      /not an item base/,
    );
    await expect(tools.call('set_base', { baseType: 'Iron Ring', visibility: null })).rejects.toThrow(
      /visibility or a style/,
    );
    // currency is not an equipment base but the filter matches it by BaseType too
    await tools.call('set_base', {
      baseType: 'Exalted Orb',
      visibility: null,
      style: { beam: { color: 'Yellow' } },
    });
    await tools.call('remove_base', { baseType: 'Exalted Orb' });
    expect((await w.call<Profile>('profile')).overrides).toEqual([
      { baseType: 'Gold Ring', visibility: 'Hide', style: {} },
    ]);
    await tools.call('revert_rule', { index: way.index, hash: way.hash });
    expect((await w.call<Profile>('profile')).rules).toHaveLength(1);

    // nothing reached the game folder; the player reviews and writes on the page
    expect(readdirSync(folder)).toEqual(['Tiers.filter']);
    const review = await w.call<Review>('review');
    expect(review.added).toBeGreaterThan(0);
    await tools.call('remove_base', { baseType: 'Gold Ring' });
    expect((await w.call<Profile>('profile')).overrides).toEqual([]);
  });

  it('proposes price tiers and moves only the bases Claude names', async () => {
    const { home } = gameFolder();
    const w = setup({ home });
    await w.call('set-source', 'Tiers.filter');
    const fams = (await w.tools.call('tier_prices', {})) as Array<{ category: string; tiers: unknown[] }>;
    expect(fams.map((f) => f.category)).toContain('type:currency');
    const cur = (await w.call<TierFamily[]>('families')).find((f) => f.key === 'type:currency')!;
    const [t1, t2, t3] = cur.tiers.map((t) => t.ref.hash);
    await w.call('set-tier-rule', 'type:currency', {
      unit: 'exalted',
      thresholds: { [t1!]: 50, [t2!]: 2, [t3!]: 0 },
    });
    const p = (await w.tools.call('tier_prices', { category: 'type:currency' })) as {
      moves: Array<{ baseType: string }>;
    };
    expect(p.moves.map((m) => m.baseType)).toEqual(['Exalted Orb', 'Orb of Augmentation']);
    await expect(
      w.tools.call('apply_tier_moves', {
        category: 'type:currency',
        baseTypes: ['Exalted Orb', 'Mirror of Kalandra'],
      }),
    ).resolves.toMatchObject({ moved: [{ baseType: 'Exalted Orb' }], notMoved: ['Mirror of Kalandra'] });
    expect((await w.call<Profile>('profile')).moves.map((m) => m.baseType)).toEqual(['Exalted Orb']);
  });
});

describe('sound previews', () => {
  it('serves the built-in sounds from the game folder and custom files from the filter folder', async () => {
    const { home, folder } = gameFolder();
    const game = temp();
    mkdirSync(join(game, ...BANK_PATH.slice(0, -1)), { recursive: true });
    writeFileSync(
      join(game, ...BANK_PATH),
      bank(fsb5([{ name: 'AlertSound_07', data: tone(64), frames: 64 }], CODEC_PCM16)),
    );
    writeFileSync(join(folder, 'drop.wav'), 'RIFF');
    const w = setup({ home, game });
    expect(await w.call<SoundFile>('alert-sound', 7)).toMatchObject({ mime: 'audio/wav' });
    expect(await w.call<SoundFile>('custom-sound', 'drop.wav')).toEqual({
      mime: 'audio/wav',
      data: Buffer.from('RIFF').toString('base64'),
    });
    await expect(setup({ home, game: null }).call('alert-sound', 7)).rejects.toThrow(/was not found/);
  });
});
