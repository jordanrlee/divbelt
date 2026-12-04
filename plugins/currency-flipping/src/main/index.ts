import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { pairValues } from '../shared/flip';
import { categoryKey, manifest, PANEL } from '../shared/manifest';
import type { MarketItem } from '../shared/ninja';
import { ALL, CATEGORIES, categoryLabel, rankOpportunities, toOpportunity } from '../shared/rank';
import {
  CHECK_LIMIT,
  DEFAULT_SETTINGS,
  LIST_LIMIT,
  type Detail,
  type FlipSettings,
  type ListQuery,
  type ListResult,
  type MinLiquidity,
  type Opportunity,
  type Overview,
  type SortKey,
  type WatchEntry,
  type WatchView,
} from '../shared/types';
import { addWatch, parseWatch, removeWatch, settleWatch, watchRow } from '../shared/watchlist';
import { FlipClient, MIN_REFRESH_MS, type ClientOptions, type Market } from './client';

const WATCH_KEY = 'watchlist';
const ICON_HOST = 'https://web.poecdn.com/';
const TICK_MS = 60_000;
const SORTS: readonly SortKey[] = ['score', 'spread', 'volume', 'trend', 'name'];
const LIQUIDITY: readonly MinLiquidity[] = ['any', 'low', 'medium'];
const NO_DATA = 'Exchange rates could not be loaded. Check your internet connection, then press refresh.';

const num = (v: unknown, d: number, lo: number, hi: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

export function readSettings(ctx: MainContext): FlipSettings {
  const v = ctx.settings.get();
  const picked = CATEGORIES.filter((c) => {
    const on = v[categoryKey(c)];
    return typeof on === 'boolean' ? on : DEFAULT_SETTINGS.categories.includes(c);
  });
  const minutes = Number(v.refreshMinutes);
  return {
    categories: picked,
    refreshMinutes: Number.isFinite(minutes) && minutes >= 60 ? minutes : DEFAULT_SETTINGS.refreshMinutes,
    minVolume: num(v.minVolume, DEFAULT_SETTINGS.minVolume, 0, 1e6),
    costPct: num(v.costPct, DEFAULT_SETTINGS.costPct, 0, 50),
  };
}

export interface WireOptions extends ClientOptions {
  /** Milliseconds between checks for old rates; 0 turns the timer off. */
  tickMs?: number;
}

/** Wires the market data, the opportunity list, the item detail and the watchlist to a plugin context. */
export function wire(ctx: MainContext, opts: WireOptions = {}) {
  const client = new FlipClient(ctx.services.http, opts);
  const now = opts.now ?? Date.now;
  let market: Market | null = null;
  let error: string | null = null;
  let loading = false;
  let checking: { done: number; total: number } | null = null;
  let filling = false;

  const league = () => ctx.services.economy.league();
  const maxAge = () => readSettings(ctx).refreshMinutes * 60_000;

  const load = async (force = false): Promise<Market | null> => {
    const s = readSettings(ctx);
    loading = true;
    try {
      market = await client.market(league(), s.categories, force ? MIN_REFRESH_MS : maxAge());
      error = market.failed.length ? 'Some categories did not load.' : null;
    } catch (err) {
      ctx.log.warn('exchange rates could not be loaded', err);
      error = NO_DATA;
      if (market?.league !== league()) market = null;
    } finally {
      loading = false;
    }
    return market;
  };

  const watched = (): WatchEntry[] => parseWatch(ctx.store.get<unknown>(WATCH_KEY, []));
  const saveWatch = (list: WatchEntry[]) => {
    ctx.store.set(WATCH_KEY, list);
    ctx.emit('watch');
  };

  const pairsOf = (m: Market, item: MarketItem) =>
    item.detailsId ? client.cachedMarkets(m.league, item.category, item.detailsId)?.pairs : undefined;

  const rowsOf = (m: Market): Opportunity[] => {
    const s = readSettings(ctx);
    const keys = new Set(watched().map((w) => w.key));
    return m.items.map((it) => toOpportunity(it, pairsOf(m, it), m.rates, s.costPct, keys.has(it.key)));
  };

  const rowOf = (m: Market, key: string): Opportunity | undefined => {
    const it = m.items.find((i) => i.key === key);
    if (!it) return undefined;
    const s = readSettings(ctx);
    const keys = new Set(watched().map((w) => w.key));
    return toOpportunity(it, pairsOf(m, it), m.rates, s.costPct, keys.has(it.key));
  };

  /** Loads the markets of one item; true when it sent a request. */
  const fetchMarkets = async (m: Market, item: MarketItem, maxAgeMs: number): Promise<boolean> => {
    if (!item.detailsId) return false;
    const before = client.sent;
    await client.markets(m.league, item.category, item.detailsId, maxAgeMs);
    return client.sent !== before;
  };

  /** Loads the markets of every watched item in the background, one request at a time. */
  const fillWatch = async (maxAgeMs: number) => {
    if (filling) return;
    const m = market;
    if (!m) return;
    filling = true;
    let changed = false;
    try {
      for (const w of watched()) {
        const it = m.items.find((i) => i.key === w.key);
        if (!it) continue;
        try {
          changed = (await fetchMarkets(m, it, maxAgeMs)) || changed;
        } catch (err) {
          ctx.log.warn('watched item markets could not be loaded', err);
        }
      }
      if (changed) {
        let list = watched();
        for (const w of list) {
          const row = rowOf(m, w.key);
          if (row) list = settleWatch(list, row);
        }
        ctx.store.set(WATCH_KEY, list);
        ctx.emit('prices');
      }
    } finally {
      filling = false;
    }
  };

  const overview = (m: Market | null): Overview => {
    const s = readSettings(ctx);
    return {
      league: m?.league ?? league(),
      fetchedAt: m?.fetchedAt ?? null,
      error: m ? error : NO_DATA,
      loading,
      rates: m?.rates ?? { exalted: 0, chaos: 0 },
      categories: s.categories.map((c) => ({ key: c, label: categoryLabel(c) })),
      failed: m?.failed ?? [],
      settings: s,
      checking,
    };
  };

  ctx.handle('overview', async () => overview(await load()));
  ctx.handle('refresh', async () => {
    const m = await load(true);
    void fillWatch(MIN_REFRESH_MS);
    ctx.emit('prices');
    return overview(m);
  });

  ctx.handle('list', async (q: Partial<ListQuery>): Promise<ListResult> => {
    const m = await load();
    if (!m) return { rows: [], total: 0, unchecked: 0 };
    const s = readSettings(ctx);
    const query: ListQuery = {
      category: typeof q?.category === 'string' && q.category ? q.category : ALL,
      search: typeof q?.search === 'string' ? q.search.slice(0, 100) : '',
      minVolume: num(q?.minVolume, s.minVolume, 0, 1e6),
      minSpread: typeof q?.minSpread === 'number' ? num(q.minSpread, 0, -100, 1e4) : null,
      minLiquidity: LIQUIDITY.includes(q?.minLiquidity as MinLiquidity)
        ? (q!.minLiquidity as MinLiquidity)
        : 'low',
      sort: SORTS.includes(q?.sort as SortKey) ? (q!.sort as SortKey) : 'score',
    };
    return rankOpportunities(rowsOf(m), query, LIST_LIMIT);
  });

  ctx.handle('detail', async (key: string): Promise<Detail | null> => {
    const m = await load();
    const it = m?.items.find((i) => i.key === key);
    if (!m || !it?.detailsId) return null;
    let sent: boolean;
    try {
      sent = await fetchMarkets(m, it, maxAge());
    } catch (err) {
      ctx.log.warn('item markets could not be loaded', err);
      return null;
    }
    const markets = client.cachedMarkets(m.league, it.category, it.detailsId);
    const row = rowOf(m, key);
    if (!markets || !row) return null;
    if (row.watched) ctx.store.set(WATCH_KEY, settleWatch(watched(), row));
    if (sent) ctx.emit('prices');
    return {
      row,
      pairs: pairValues(markets.pairs, m.rates),
      inactive: markets.pairs.filter((p) => !(p.rate > 0)).map((p) => p.currency),
      fetchedAt: markets.fetchedAt,
    };
  });

  ctx.handle('check', async (keys: string[]): Promise<number> => {
    const m = market ?? (await load());
    if (!m || checking || !Array.isArray(keys)) return 0;
    const todo = keys
      .map((k) => m.items.find((i) => i.key === k))
      .filter(
        (i): i is MarketItem =>
          Boolean(i?.detailsId) && !client.cachedMarkets(m.league, i!.category, i!.detailsId!),
      )
      .slice(0, CHECK_LIMIT);
    if (!todo.length) return 0;
    checking = { done: 0, total: todo.length };
    ctx.emit('progress');
    try {
      for (const it of todo) {
        try {
          await fetchMarkets(m, it, maxAge());
        } catch (err) {
          ctx.log.warn('item markets could not be loaded', err);
        }
        checking = { done: checking.done + 1, total: todo.length };
        ctx.emit('progress');
      }
    } finally {
      checking = null;
      ctx.emit('progress');
      ctx.emit('prices');
    }
    return todo.length;
  });

  ctx.handle('watchlist', async (): Promise<WatchView> => {
    const m = await load();
    const list = watched();
    if (m) void fillWatch(maxAge());
    return {
      rows: list.map((w) => watchRow(w, m ? rowOf(m, w.key) : undefined)),
      rates: m?.rates ?? { exalted: 0, chaos: 0 },
      fetchedAt: m?.fetchedAt ?? null,
    };
  });
  ctx.handle('watch-add', async (key: string): Promise<boolean> => {
    const m = await load();
    const it = m?.items.find((i) => i.key === key);
    if (!m || !it) return false;
    try {
      await fetchMarkets(m, it, maxAge());
    } catch (err) {
      ctx.log.warn('item markets could not be loaded', err);
    }
    const row = rowOf(m, key)!;
    saveWatch(addWatch(watched(), row, now()));
    ctx.emit('prices');
    return true;
  });
  ctx.handle('watch-remove', (key: string) => {
    saveWatch(removeWatch(watched(), String(key)));
    ctx.emit('prices');
    return true;
  });

  ctx.handle('icon', async (url: string) => {
    if (typeof url !== 'string' || !url.startsWith(ICON_HOST)) return null;
    try {
      return await ctx.services.icon(url);
    } catch {
      return null;
    }
  });
  ctx.handle('toggle-panel', () => ctx.overlay.toggle(PANEL));
  ctx.handle('open-page', () => ctx.services.showAppPage(`tool:${manifest.id}/${manifest.pages![0]!.id}`));
  ctx.hotkeys.on('toggle', () => ctx.overlay.toggle(PANEL));

  const offSettings = ctx.settings.onChange(() => ctx.emit('prices'));

  /** Updates the rates and the watched markets once they are older than the refresh interval. */
  const tick = async () => {
    const s = readSettings(ctx);
    if (!market && !watched().length) return;
    if (client.age(league(), s.categories) < maxAge()) return;
    await load();
    await fillWatch(maxAge());
    ctx.emit('prices');
  };
  const tickMs = opts.tickMs ?? TICK_MS;
  const timer = tickMs > 0 ? setInterval(() => void tick(), tickMs) : null;

  return {
    client,
    tick,
    fillWatch,
    dispose: () => {
      if (timer) clearInterval(timer);
      offSettings();
    },
  };
}

let wired: ReturnType<typeof wire> | null = null;

export default definePlugin({
  manifest,
  activate: (ctx) => {
    wired = wire(ctx);
  },
  deactivate: () => {
    wired?.dispose();
    wired = null;
  },
});
