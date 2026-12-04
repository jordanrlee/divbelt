import { STALE_AFTER_MS, type CurrencyUnit, type EconomySnapshot, type PriceEntry } from '@divbelt/economy';
import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { groupOf, keyOf, listGroups, queryEntries, toRow } from '../shared/groups';
import { clipRange, dayOf, mergeHistory } from '../shared/history';
import { manifest, PANEL } from '../shared/manifest';
import { addLine, cleanQty, parseLines, priceLines, removeLine, setQty } from '../shared/totals';
import {
  DEFAULT_SETTINGS,
  DEFAULT_VIEW,
  LIST_LIMIT,
  type CurrencyOption,
  type Detail,
  type EconomySettings,
  type ListQuery,
  type ListResult,
  type Overview,
  type RangeKey,
  type SortKey,
  type TotalsLine,
  type TotalsView,
  type ViewPrefs,
} from '../shared/types';
import { HistoryStore, MIGRATIONS } from './history-store';
import { fromServices, type EconomySource } from './source';
import { addEconomyTools } from './tools';

const TOTALS_KEY = 'totals';
const VIEW_KEY = 'view';
const WATCH_MS = 15_000;
const NO_PRICES = 'Prices could not be loaded. Check your internet connection, then press refresh.';
const ICON_HOST = 'https://web.poecdn.com/';
const SORTS: readonly SortKey[] = ['value', 'change', 'volume', 'name'];
const RANGES: readonly RangeKey[] = ['7', '30', '90', 'all'];
const UNIT_VALUES = ['app', 'auto', 'divine', 'exalted', 'chaos'] as const;

export function readSettings(ctx: MainContext): EconomySettings {
  const v = ctx.settings.get();
  const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
  return {
    unit: UNIT_VALUES.includes(v.unit as EconomySettings['unit'])
      ? (v.unit as EconomySettings['unit'])
      : DEFAULT_SETTINGS.unit,
    minListings: num(v.minListings, DEFAULT_SETTINGS.minListings),
    recordHistory: typeof v.recordHistory === 'boolean' ? v.recordHistory : DEFAULT_SETTINGS.recordHistory,
    historyDays: num(v.historyDays, DEFAULT_SETTINGS.historyDays),
  };
}

export function readView(v: unknown): ViewPrefs {
  const r = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  return {
    group: typeof r.group === 'string' && r.group ? r.group : DEFAULT_VIEW.group,
    sort: SORTS.includes(r.sort as SortKey) ? (r.sort as SortKey) : DEFAULT_VIEW.sort,
    range: RANGES.includes(r.range as RangeKey) ? (r.range as RangeKey) : DEFAULT_VIEW.range,
  };
}

export interface WireOptions {
  source?: EconomySource;
  now?: () => number;
  /** Milliseconds between checks for new prices; 0 turns the watch off. */
  watchMs?: number;
}

/** Wires the price views, the history recorder, the totals and the hotkey to a plugin context. */
export function wire(ctx: MainContext, opts: WireOptions = {}) {
  const source = opts.source ?? fromServices(ctx.services.economy);
  const now = opts.now ?? Date.now;
  const history = new HistoryStore(ctx.db);
  let seen: number | null = null;
  let statusSig = '';
  let current: { snap: EconomySnapshot; byKey: Map<string, PriceEntry> } | null = null;

  const indexOf = (snap: EconomySnapshot) => {
    if (current?.snap !== snap) {
      const byKey = new Map<string, PriceEntry>();
      for (const e of snap.entries) if (!byKey.has(keyOf(e))) byKey.set(keyOf(e), e);
      current = { snap, byKey };
    }
    return current.byKey;
  };

  const record = (snap: EconomySnapshot) => {
    const s = readSettings(ctx);
    if (!s.recordHistory) return;
    const rows = [...indexOf(snap).entries()].map(([key, e]) => ({ key, value: e.value }));
    try {
      history.record(snap.league, dayOf(snap.fetchedAt), rows);
      history.prune(dayOf(now()) - s.historyDays);
    } catch (err) {
      ctx.log.warn('price history was not saved', err);
    }
  };

  /** Notes a new snapshot once: records it and tells the UI. */
  const accept = (snap: EconomySnapshot) => {
    if (snap.league !== source.league() || snap.fetchedAt === seen) return;
    seen = snap.fetchedAt;
    record(snap);
    ctx.emit('prices');
  };

  const load = async (refresh = false): Promise<EconomySnapshot | null> => {
    try {
      const snap = await source.snapshot(refresh ? { refresh: true } : {});
      accept(snap);
      return snap;
    } catch (err) {
      ctx.log.warn('prices could not be loaded', err);
      return null;
    }
  };

  const unit = (): CurrencyUnit | 'auto' => {
    const u = readSettings(ctx).unit;
    return u === 'app' ? source.baseCurrency() : u;
  };

  const overview = (snap: EconomySnapshot | null): Overview => {
    const st = source.status();
    return {
      league: snap?.league ?? source.league(),
      unit: unit(),
      fetchedAt: snap?.fetchedAt ?? null,
      stale: !snap || now() - snap.fetchedAt >= STALE_AFTER_MS,
      loading: st.loading,
      error: !snap ? NO_PRICES : st.error ? 'The last update failed.' : null,
      failed: snap?.failed ?? [],
      rates: snap?.rates ?? { exalted: 0, chaos: 0 },
      groups: snap ? listGroups(snap.entries) : [],
      view: readView(ctx.store.get<unknown>(VIEW_KEY, null)),
    };
  };

  const lines = (): TotalsLine[] => parseLines(ctx.store.get<unknown>(TOTALS_KEY, []));
  const saveLines = (next: TotalsLine[]) => {
    ctx.store.set(TOTALS_KEY, next);
    ctx.emit('totals');
    return true;
  };

  /** Checks the host status without touching the network and picks up new prices. */
  const tick = async () => {
    const st = source.status();
    const sig = `${st.loading}|${st.error ?? ''}`;
    if (sig !== statusSig) {
      statusSig = sig;
      ctx.emit('status');
    }
    if (!st.loading && st.fetchedAt !== null && st.fetchedAt !== seen && st.league === source.league())
      await load();
  };

  ctx.handle('overview', async () => overview(await load()));
  ctx.handle('refresh', async () => overview(await load(true)));
  const list = async (q: ListQuery): Promise<ListResult> => {
    const snap = await load();
    if (!snap) return { rows: [], total: 0 };
    const query: ListQuery = {
      group: typeof q?.group === 'string' ? q.group : DEFAULT_VIEW.group,
      search: typeof q?.search === 'string' ? q.search.slice(0, 100) : '',
      sort: SORTS.includes(q?.sort) ? q.sort : 'value',
      limit: typeof q?.limit === 'number' ? q.limit : LIST_LIMIT,
    };
    return queryEntries(snap.entries, query, {
      minListings: readSettings(ctx).minListings,
      limit: LIST_LIMIT,
    });
  };
  const detail = async (key: string, range: RangeKey): Promise<Detail | null> => {
    const snap = await load();
    const entry = snap ? indexOf(snap).get(String(key)) : undefined;
    if (!snap || !entry) return null;
    let remote: Awaited<ReturnType<EconomySource['history']>> = [];
    try {
      remote = await source.history(entry, snap);
    } catch (err) {
      ctx.log.warn('price history could not be loaded', err);
    }
    const local = history.points(snap.league, keyOf(entry));
    const today = { day: dayOf(snap.fetchedAt), value: entry.value };
    const all = mergeHistory(remote, local, [today]);
    return { row: toRow(entry), points: clipRange(all, RANGES.includes(range) ? range : '7', today.day) };
  };
  ctx.handle('list', list);
  ctx.handle('detail', detail);
  addEconomyTools(ctx, {
    overview: async () => overview(await load()),
    list,
    detail,
  });
  ctx.handle('set-view', (patch: Partial<ViewPrefs>) => {
    const next = readView({ ...readView(ctx.store.get<unknown>(VIEW_KEY, null)), ...(patch ?? {}) });
    ctx.store.set(VIEW_KEY, next);
    return next;
  });
  ctx.handle('currencies', async (): Promise<CurrencyOption[]> => {
    const snap = await load();
    if (!snap) return [];
    return [...indexOf(snap).entries()]
      .filter(([, e]) => groupOf(e) === 'Currency' && e.value > 0)
      .sort((a, b) => b[1].value - a[1].value)
      .map(([key, e]) => ({ key, name: e.name, value: e.value }));
  });

  ctx.handle('totals', async (): Promise<TotalsView> => {
    const snap = await load();
    const byKey = snap ? indexOf(snap) : new Map<string, PriceEntry>();
    return priceLines(lines(), (k) => byKey.get(k));
  });
  ctx.handle('totals-add', async (key: string, qty: number) => {
    const snap = await load();
    const entry = snap ? indexOf(snap).get(String(key)) : undefined;
    if (!entry) return false;
    return saveLines(addLine(lines(), keyOf(entry), entry.name, qty ?? 1));
  });
  ctx.handle('totals-set', (key: string, qty: number) =>
    saveLines(setQty(lines(), String(key), cleanQty(qty))),
  );
  ctx.handle('totals-remove', (key: string) => saveLines(removeLine(lines(), String(key))));
  ctx.handle('totals-clear', () => saveLines([]));

  ctx.handle('icon', async (url: string) => {
    if (typeof url !== 'string' || !url.startsWith(ICON_HOST)) return null;
    try {
      return await ctx.services.icon(url);
    } catch {
      return null;
    }
  });
  ctx.handle('toggle-panel', () => ctx.overlay.toggle(PANEL));
  ctx.hotkeys.on('toggle', () => ctx.overlay.toggle(PANEL));

  const offSettings = ctx.settings.onChange(() => {
    try {
      history.prune(dayOf(now()) - readSettings(ctx).historyDays);
    } catch (err) {
      ctx.log.warn('price history was not pruned', err);
    }
    ctx.emit('prices');
  });

  // new prices arrive at once through the host event; the watch only follows loading and errors
  const offUpdated = ctx.bus.on('economy:updated', () => void tick());
  const watchMs = opts.watchMs ?? WATCH_MS;
  const timer = watchMs > 0 ? setInterval(() => void tick(), watchMs) : null;
  return {
    tick,
    history,
    dispose: () => {
      if (timer) clearInterval(timer);
      offSettings();
      offUpdated();
    },
  };
}

let wired: ReturnType<typeof wire> | null = null;

export default definePlugin({
  manifest,
  migrations: MIGRATIONS,
  activate: (ctx) => {
    wired = wire(ctx);
  },
  deactivate: () => {
    wired?.dispose();
    wired = null;
  },
});
