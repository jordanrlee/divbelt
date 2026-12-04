import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseFilter, type Operator, type Visibility } from '@divbelt/filter';
import type { GameData } from '@divbelt/data';
import type { PriceIndex } from '@divbelt/economy';
import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { hash } from '../shared/blocks';
import { diffRows } from '../shared/diff';
import { applyProfile, baseFilter, type BaseFilter, type Layered } from '../shared/layers';
import { manifest } from '../shared/manifest';
import { managedName } from '../shared/naming';
import {
  DEFAULT_PROFILE_ID,
  editRule,
  emptyProfile,
  readProfiles,
  resetProfile,
  revertCategory,
  revertRule,
  styleCategory,
  summary,
} from '../shared/profiles';
import { cleanPatch } from '../shared/style';
import { mergeMoves, proposeMoves, tierFamilies, type PriceOf } from '../shared/tiers';
import {
  DEFAULT_SETTINGS,
  type BaseOption,
  type BaseOverride,
  type BlockRef,
  type CurrencyUnit,
  type LookupResult,
  type Overview,
  type Profile,
  type RangeEdit,
  type Review,
  type RuleView,
  type SoundFile,
  type Status,
  type TierFamily,
  type TierMove,
  type TierPreview,
  type TierRule,
} from '../shared/types';
import { overview, rulesIn } from '../shared/views';
import { detectFolder, listFilters, readFilterFile, readManaged, writeBlock, writeManaged } from './files';
import { lookupItem } from './lookup';
import { AlertSounds, customSound } from './sounds';
import { addLootFilterTools } from './tools';

const PANEL = 'lookup';
const PAGE = 'tool:loot-filter/editor';
const VISIBILITY = new Set<Visibility>(['Show', 'Hide', 'Minimal']);
const OPERATORS = new Set<Operator>(['==', '=', '!=', '!', '<', '<=', '>', '>=']);
const UNITS = new Set<CurrencyUnit>(['divine', 'exalted', 'chaos']);

export interface Deps {
  /** The user's home folder, where the game's Documents folder is found. */
  home: string;
  newId: () => string;
}

const isRef = (r: unknown): r is BlockRef =>
  !!r &&
  typeof r === 'object' &&
  Number.isInteger((r as BlockRef).index) &&
  typeof (r as BlockRef).hash === 'string';

const asRef = (r: unknown): BlockRef => {
  if (!isRef(r)) throw new Error('Unknown rule.');
  return { index: r.index, hash: r.hash };
};

const asVisibility = (v: unknown): Visibility | null =>
  typeof v === 'string' && VISIBILITY.has(v as Visibility) ? (v as Visibility) : null;

function asRanges(raw: unknown): Record<string, RangeEdit> {
  const out: Record<string, RangeEdit> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const r = v as Partial<RangeEdit> | null;
    if (!/^\d+$/.test(k) || !r || !OPERATORS.has(r.operator as Operator)) continue;
    if (typeof r.value === 'number' && Number.isFinite(r.value))
      out[k] = { operator: r.operator as Operator, value: Math.round(r.value) };
  }
  return out;
}

/** Highest divine price per base name, with uniques also priced by their base. */
export function priceLookup(index: PriceIndex, byBase: boolean): PriceOf {
  const map = new Map<string, number>();
  for (const e of index.snapshot.entries) {
    const key = (byBase ? e.baseType : e.baseType ? null : e.name)?.toLowerCase();
    if (!key) continue;
    if (!map.has(key) || map.get(key)! < e.value) map.set(key, e.value);
  }
  return (b) => map.get(b.toLowerCase());
}

/** Wires the editor, the managed file, the tier tools and the item lookup to a plugin context. */
export function wire(ctx: MainContext, deps: Deps = { home: homedir(), newId: randomUUID }): void {
  let profiles = readProfiles(ctx.store.get<unknown>('profiles', []));
  if (!profiles.some((p) => p.id === DEFAULT_PROFILE_ID))
    profiles.unshift(emptyProfile(DEFAULT_PROFILE_ID, 'Default'));
  let activeId = ctx.store.get<string>('active', DEFAULT_PROFILE_ID);
  let baseCache: { key: string; base: BaseFilter } | null = null;
  let layerCache: { key: string; layered: Layered } | null = null;
  let classes: Map<string, string> | null = null;
  let bases: BaseOption[] | null = null;
  let pending: { hash: string; text: string; existing: string | null; target: string } | null = null;
  let lookup: LookupResult | null = null;
  let lookups = 0;

  const active = (): Profile => profiles.find((p) => p.id === activeId) ?? profiles[0]!;
  const save = (next: Profile) => {
    profiles = profiles.map((p) => (p.id === next.id ? next : p));
    ctx.store.set('profiles', profiles);
    ctx.emit('changed');
  };
  const folder = (): { path: string | null; detected: boolean } => {
    const set = ctx.settings.get().folder;
    if (typeof set === 'string' && set.trim()) return { path: set.trim(), detected: false };
    return { path: detectFolder(deps.home, ctx.paths.documents), detected: true };
  };
  const target = (p: Profile) =>
    p.source ? managedName(p.source, p.name, p.id === DEFAULT_PROFILE_ID) : null;

  const loadData = async (): Promise<GameData | null> => {
    try {
      return await ctx.services.data();
    } catch (err) {
      ctx.log.warn('game data unavailable for the loot filter', err);
      return null;
    }
  };
  const loadClasses = async () => {
    if (classes) return classes;
    const data = await loadData();
    const map = new Map<string, string>();
    for (const b of data?.bases.all() ?? [])
      map.set(b.name, data!.itemClasses[b.itemClass]?.name ?? b.itemClass);
    if (data) classes = map;
    return map;
  };

  const base = async (): Promise<BaseFilter> => {
    const p = active();
    const dir = folder().path;
    if (!dir) throw new Error('The filter folder was not found. Set it in Settings.');
    if (!p.source) throw new Error('Pick a base filter first.');
    const { text, modified } = await readFilterFile(dir, p.source);
    const key = `${dir}|${p.source}|${modified}|${text.length}`;
    if (baseCache?.key !== key) baseCache = { key, base: baseFilter(p.source, parseFilter(text)) };
    return baseCache.base;
  };
  const layer = async (): Promise<{ base: BaseFilter; layered: Layered }> => {
    const b = await base();
    const p = active();
    const cls = p.overrides.length ? await loadClasses() : new Map<string, string>();
    const key = `${baseCache!.key}|${JSON.stringify(p)}|${cls.size}`;
    if (layerCache?.key !== key)
      layerCache = { key, layered: applyProfile(b, p, (name) => cls.get(name) ?? null) };
    return { base: b, layered: layerCache.layered };
  };

  const status = async (): Promise<Status> => {
    const { path, detected } = folder();
    const p = active();
    let files: Status['files'] = [];
    let error: string | null = null;
    if (!path) error = 'The game folder was not found in Documents. Set the filter folder in Settings.';
    else {
      try {
        files = await listFilters(path);
      } catch {
        error = `The filter folder "${path}" cannot be read.`;
      }
    }
    return {
      folder: path,
      detected,
      files,
      profiles: profiles.map(summary),
      active: p.id,
      source: p.source,
      target: target(p),
      error,
    };
  };
  ctx.handle('status', status);

  ctx.handle('overview', async (): Promise<Overview | null> => {
    if (!active().source) return null;
    const { base: b, layered } = await layer();
    return overview(b, layered, active());
  });
  ctx.handle('rules', async (key: string): Promise<RuleView[]> => {
    if (!active().source) return [];
    const { base: b, layered } = await layer();
    return rulesIn(b, layered, String(key));
  });
  ctx.handle('profile', () => active());

  ctx.handle('set-source', (name: string) => {
    save({ ...active(), source: typeof name === 'string' && name ? name : null });
  });
  ctx.handle('select-profile', (id: string) => {
    if (!profiles.some((p) => p.id === id)) return;
    activeId = id;
    ctx.store.set('active', id);
    ctx.emit('changed');
  });
  ctx.handle('add-profile', (name: string) => {
    const clean =
      String(name ?? '')
        .trim()
        .slice(0, 40) || `Profile ${profiles.length + 1}`;
    const p = emptyProfile(deps.newId(), clean, active().source);
    profiles = [...profiles, p];
    activeId = p.id;
    ctx.store.set('active', p.id);
    save(p);
    return p.id;
  });
  ctx.handle('rename-profile', (id: string, name: string) => {
    const p = profiles.find((x) => x.id === id);
    const clean = String(name ?? '')
      .trim()
      .slice(0, 40);
    if (p && clean) save({ ...p, name: clean });
  });
  ctx.handle('delete-profile', (id: string) => {
    if (id === DEFAULT_PROFILE_ID || !profiles.some((p) => p.id === id)) return false;
    profiles = profiles.filter((p) => p.id !== id);
    if (activeId === id) activeId = DEFAULT_PROFILE_ID;
    ctx.store.set('active', activeId);
    ctx.store.set('profiles', profiles);
    ctx.emit('changed');
    return true;
  });
  ctx.handle('reset-profile', () => save(resetProfile(active())));

  const editRuleNow = async (
    rawRef: unknown,
    change: { visibility?: unknown; style?: unknown; ranges?: unknown },
  ) => {
    const ref = asRef(rawRef);
    const b = await base();
    const orig = b.doc.blocks[ref.index];
    const visibility = asVisibility(change?.visibility) ?? undefined;
    save(
      editRule(active(), ref, {
        visibility,
        style: change?.style ? cleanPatch(change.style) : undefined,
        ranges: change?.ranges ? asRanges(change.ranges) : undefined,
        originalVisibility: orig?.visibility,
      }),
    );
  };
  ctx.handle('edit-rule', editRuleNow);
  ctx.handle('revert-rule', (rawRef: unknown) => save(revertRule(active(), asRef(rawRef))));
  ctx.handle('style-category', (key: string, patch: unknown) =>
    save(styleCategory(active(), String(key), cleanPatch(patch))),
  );
  ctx.handle('revert-category', (key: string) => save(revertCategory(active(), String(key))));

  ctx.handle('bases', async (): Promise<BaseOption[]> => {
    if (bases) return bases;
    const cls = await loadClasses();
    const list = [...cls].map(([name, itemClass]) => ({ name, itemClass }));
    list.sort((a, b) => a.name.localeCompare(b.name));
    if (classes) bases = list;
    return list;
  });
  const setOverride = (o: BaseOverride) => {
    const p = active();
    const rest = p.overrides.filter((x) => x.baseType !== o.baseType);
    save({ ...p, overrides: [...rest, o].sort((a, b) => a.baseType.localeCompare(b.baseType)) });
  };
  ctx.handle('set-override', (raw: { baseType?: unknown; visibility?: unknown; style?: unknown }) => {
    const baseType = typeof raw?.baseType === 'string' ? raw.baseType.trim() : '';
    if (!baseType || /["\r\n]/.test(baseType)) throw new Error('Pick a base.');
    setOverride({ baseType, visibility: asVisibility(raw.visibility), style: cleanPatch(raw.style) });
  });
  ctx.handle('remove-override', (baseType: string) => {
    const p = active();
    save({ ...p, overrides: p.overrides.filter((o) => o.baseType !== baseType) });
  });

  ctx.handle('families', async (): Promise<TierFamily[]> => {
    if (!active().source) return [];
    const { base: b, layered } = await layer();
    return tierFamilies(b, layered);
  });
  ctx.handle('set-tier-rule', (key: string, raw: { unit?: unknown; thresholds?: unknown }) => {
    const unit = UNITS.has(raw?.unit as CurrencyUnit) ? (raw.unit as CurrencyUnit) : 'divine';
    const thresholds: TierRule['thresholds'] = {};
    for (const [h, v] of Object.entries((raw?.thresholds as Record<string, unknown>) ?? {}))
      thresholds[h] = typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
    const p = active();
    save({ ...p, tierRules: { ...p.tierRules, [String(key)]: { unit, thresholds } } });
  });
  const proposeTiers = async (key: string): Promise<TierPreview> => {
    const { base: b, layered } = await layer();
    const family = tierFamilies(b, layered).find((f) => f.key === key);
    if (!family) throw new Error('That category has no tiers.');
    const fallback = ctx.settings.get().currency;
    const rule = active().tierRules[key] ?? {
      unit: UNITS.has(fallback as CurrencyUnit) ? (fallback as CurrencyUnit) : DEFAULT_SETTINGS.currency,
      thresholds: {},
    };
    const prices = await ctx.services.economy.prices();
    const result = proposeMoves(family, rule, priceLookup(prices, family.unique), prices.snapshot.rates);
    return { ...result, league: prices.snapshot.league, fetchedAt: prices.snapshot.fetchedAt };
  };
  ctx.handle('propose-tiers', proposeTiers);
  ctx.handle('apply-moves', (raw: unknown) => {
    const added: TierMove[] = (Array.isArray(raw) ? raw : []).flatMap((m: Partial<TierMove>) =>
      typeof m?.baseType === 'string' && isRef(m.from) && isRef(m.to)
        ? [{ baseType: m.baseType, from: asRef(m.from), to: asRef(m.to) }]
        : [],
    );
    const p = active();
    save({ ...p, moves: mergeMoves(p.moves, added) });
  });
  ctx.handle('remove-move', (baseType: string, fromHash: string) => {
    const p = active();
    save({ ...p, moves: p.moves.filter((m) => !(m.baseType === baseType && m.from.hash === fromHash)) });
  });

  const reviewNow = async (): Promise<{ review: Review; text: string; existing: string | null }> => {
    const dir = folder().path;
    const p = active();
    const name = target(p);
    if (!dir || !name) throw new Error('Pick a base filter first.');
    const { base: b, layered } = await layer();
    const existing = await readManaged(dir, name);
    const before = existing ?? b.doc.lines.join(b.doc.eol);
    const rows = diffRows(before, layered.text);
    const review: Review = {
      target: name,
      against: existing === null ? 'base' : 'managed',
      rows,
      added: rows.filter((r) => r.kind === 'added').length,
      removed: rows.filter((r) => r.kind === 'removed').length,
      hash: hash(layered.text),
      blocked: writeBlock(name, existing),
    };
    return { review, text: layered.text, existing };
  };
  ctx.handle('review', async (): Promise<Review> => {
    const { review, text, existing } = await reviewNow();
    pending = { hash: review.hash, text, existing, target: review.target };
    return review;
  });
  ctx.handle('write', async (reviewed: string) => {
    const dir = folder().path;
    const p = active();
    if (!dir || !pending || pending.hash !== reviewed || pending.target !== target(p))
      throw new Error('Review the changes before writing.');
    const now = await reviewNow();
    if (now.review.hash !== pending.hash)
      throw new Error('The filter changed since the review. Review again.');
    await writeManaged(dir, pending.target, pending.text, pending.existing);
    const written = pending.target;
    pending = null;
    ctx.emit('written', { target: written, path: join(dir, written) });
    return written;
  });

  const runLookup = async () => {
    const id = ++lookups;
    const publish = (r: LookupResult) => {
      if (id < lookups) return;
      lookup = r;
      ctx.emit('lookup', r);
    };
    const fail = (message: string) =>
      publish({
        id,
        state: 'error',
        message,
        name: null,
        baseType: null,
        rarity: 'normal',
        rule: null,
        style: {},
        override: null,
      });
    const text = await ctx.services.captureItem();
    ctx.overlay.open(PANEL, { id });
    if (!text) return fail('No item under the cursor. Hover an item, then press the hotkey.');
    try {
      const { layered } = await layer();
      const found = lookupItem(
        id,
        text,
        layered.text,
        await loadData(),
        ctx.services.currentZone()?.areaLevel,
      );
      publish({ ...found, override: active().overrides.find((o) => o.baseType === found.baseType) ?? null });
    } catch (err) {
      fail(err instanceof Error ? err.message : String(err));
    }
  };
  ctx.hotkeys.on('lookup', () => void runLookup());
  ctx.handle('lookup', () => lookup);
  ctx.handle('quick-override', async (baseType: string, visibility: unknown) => {
    const v = asVisibility(visibility);
    const p = active();
    const prior = p.overrides.find((o) => o.baseType === baseType);
    if (!v) save({ ...p, overrides: p.overrides.filter((o) => o.baseType !== baseType) });
    else setOverride({ baseType, visibility: v, style: prior?.style ?? {} });
    if (lookup?.baseType === baseType) {
      lookup = { ...lookup, override: active().overrides.find((o) => o.baseType === baseType) ?? null };
      ctx.emit('lookup', lookup);
    }
  });
  const alerts = new AlertSounds(() => ctx.services.gameFolder());
  ctx.handle('alert-sound', (id: number): Promise<SoundFile> => alerts.get(Number(id)));
  ctx.handle('custom-sound', (file: string): Promise<SoundFile> =>
    customSound(folder().path, String(file ?? '')),
  );

  ctx.handle('open-editor', () => ctx.services.showAppPage(PAGE));
  ctx.handle('open-settings', () => ctx.services.showAppPage('settings'));

  ctx.settings.onChange(() => ctx.emit('changed'));

  addLootFilterTools(ctx, {
    status,
    active,
    save,
    layer,
    known: async () => {
      const data = await loadData();
      return new Set([...(data?.bases.all() ?? []).map((b) => b.name), ...(data?.currencies.keys() ?? [])]);
    },
    editRule: editRuleNow,
    setOverride,
    proposeTiers,
  });
}

export default definePlugin({ manifest, activate: (ctx) => wire(ctx) });
