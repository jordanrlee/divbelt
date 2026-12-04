import { join } from 'node:path';
import { formatPrice, type PriceIndex } from '@divbelt/economy';
import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { readItemText } from '../shared/item';
import { manifest } from '../shared/manifest';
import {
  augmentView,
  cleanPlan,
  fits,
  limitProblem,
  limitWarnings,
  newPlan,
  resizeSockets,
  sumLines,
} from '../shared/plan';
import { slotById } from '../shared/slots';
import {
  DEFAULT_SETTINGS,
  MAX_COMPARE,
  type Augment,
  type AugmentsState,
  type AugmentView,
  type Catalog,
  type Plan,
  type PriceText,
  type Settings,
  type SortKey,
} from '../shared/types';
import { catalogFile, RepoeAugmentSource, type AugmentSource } from './source';

const PANEL = 'panel';
const LOADING = 'Game data is loading.';
const NO_DATA = 'Game data could not be loaded. Check the connection, then open the tool again.';
const NO_PRICES = 'Prices are not available. Pick a league in the app settings.';
const NO_HOVER = 'No item under the cursor. Hover an item, then press the hotkey.';
const RETRY_MS = 60_000;
const ICON_BATCH = 24;
const SORTS: readonly SortKey[] = ['level', 'name', 'price'];

/** Wires game data, the socket plan, prices, the hotkeys and the panel to a plugin context. */
export function wire(
  ctx: MainContext,
  source?: AugmentSource,
  now: () => number = Date.now,
): { ready: () => Promise<void> } {
  const src =
    source ??
    new RepoeAugmentSource(ctx.services.http, catalogFile(join(ctx.paths.cache, 'augments', 'catalog.json')));
  let catalog: Catalog | null = null;
  let byKey = new Map<string, Augment>();
  let problem: string | null = LOADING;
  let failedAt = -Infinity;
  let loading: Promise<void> | null = null;
  let prices: PriceIndex | null = null;
  let priceProblem: string | null = null;
  let pricing: Promise<void> | null = null;
  let notice: string | null = null;
  let lookup: AugmentsState['lookup'] = null;
  let lookupSeq = 0;
  let iconsFor: string | null = null;
  const icons = new Map<string, string | null>();
  const changed = () => ctx.emit('changed');

  const plan = (): Plan => cleanPlan(ctx.store.get('plan', null));
  const savePlan = (p: Plan, message: string | null = null) => {
    ctx.store.set('plan', p);
    notice = message;
    lookup = null;
    changed();
  };
  const settings = (): Settings => {
    const v = ctx.settings.get();
    const level = typeof v.maxLevel === 'number' ? Math.min(100, Math.max(1, Math.round(v.maxLevel))) : null;
    return {
      showBonded: typeof v.showBonded === 'boolean' ? v.showBonded : DEFAULT_SETTINGS.showBonded,
      sort: SORTS.includes(v.sort as SortKey) ? (v.sort as SortKey) : DEFAULT_SETTINGS.sort,
      maxLevel: level ?? DEFAULT_SETTINGS.maxLevel,
    };
  };

  // icons load for the slot on screen only, in batches, so a slot change never waits on all art
  const loadIcons = async (slot: string) => {
    if (!catalog || iconsFor === slot) return;
    iconsFor = slot;
    let n = 0;
    for (const a of catalog.augments) {
      if (iconsFor !== slot) return;
      if (icons.has(a.key) || !a.art || !fits(a, slot)) continue;
      // the empty entry marks the icon as on its way, so a second pass skips it
      icons.set(a.key, null);
      try {
        icons.set(a.key, await ctx.services.icon(a.art));
      } catch (err) {
        icons.set(a.key, null);
        ctx.log.debug(`augments: no icon for ${a.name}`, err);
      }
      if (++n % ICON_BATCH === 0) changed();
    }
    if (n) changed();
  };

  const load = (): Promise<void> => {
    if (loading) return loading;
    loading = (async () => {
      let version: string | null = null;
      try {
        version = (await ctx.services.data()).version;
      } catch (err) {
        ctx.log.warn('augments: game data version is not known', err);
      }
      try {
        catalog = await src.load({ version });
        byKey = new Map(catalog.augments.map((a) => [a.key, a]));
        problem = null;
        iconsFor = null;
        void loadIcons(plan().slot);
      } catch (err) {
        ctx.log.warn('augments: game data failed to load', err);
        failedAt = now();
        if (!catalog) problem = NO_DATA;
      }
    })().finally(() => {
      loading = null;
      changed();
    });
    return loading;
  };

  const loadPrices = (refresh = false): Promise<void> => {
    if (pricing) return pricing;
    pricing = (async () => {
      try {
        prices = await ctx.services.economy.prices({ refresh });
        priceProblem = null;
      } catch (err) {
        ctx.log.warn('augments: prices failed to load', err);
        if (!prices) priceProblem = NO_PRICES;
      }
    })().finally(() => {
      pricing = null;
      changed();
    });
    return pricing;
  };

  let started = false;
  const ensure = () => {
    if (!started) {
      started = true;
      void loadPrices();
    }
    // a failed load waits a minute before the next request tries again, so a reload loop never forms
    if (!catalog && !loading && now() - failedAt >= RETRY_MS) void load();
  };

  const fmt = (v: number | null): PriceText | null => {
    const rates = prices?.snapshot.rates;
    return v === null || !rates ? null : formatPrice(v, rates, ctx.services.economy.baseCurrency());
  };
  const unitPrice = (name: string): number | null => prices?.find(name)?.value ?? null;

  const state = (): AugmentsState => {
    ensure();
    const p = plan();
    const s = settings();
    if (catalog) void loadIcons(p.slot);
    const views = new Map<string, AugmentView>();
    for (const a of catalog?.augments ?? []) {
      const v = augmentView(a, p.slot, { icon: icons.get(a.key) ?? null, price: fmt(unitPrice(a.name)) });
      if (v) views.set(a.key, v);
    }
    const sockets = p.sockets.map((k) => (k ? (views.get(k) ?? null) : null));
    const filled = sockets.filter((v): v is AugmentView => v !== null);
    const priced = filled.map((v) => unitPrice(v.name)).filter((v): v is number => v !== null);
    return {
      problem,
      loading: loading !== null,
      version: catalog?.version ?? null,
      plan: p,
      augments: [...views.values()].filter((v) => !v.level || v.level <= s.maxLevel),
      sockets,
      compare: p.compare.map((k) => views.get(k)).filter((v): v is AugmentView => !!v),
      totals: {
        lines: sumLines(filled.flatMap((v) => v.lines.map((l) => l.text))),
        bonded: s.showBonded ? sumLines(filled.flatMap((v) => v.bonded.map((l) => l.text))) : [],
        cost: priced.length ? fmt(priced.reduce((a, b) => a + b, 0)) : null,
        unpriced: filled.length - priced.length,
        filled: filled.length,
      },
      warnings: limitWarnings(byKey, p.sockets),
      notice,
      lookup,
      prices: {
        league: prices?.snapshot.league ?? null,
        fetchedAt: prices?.snapshot.fetchedAt ?? null,
        problem: priceProblem,
      },
      settings: s,
    };
  };

  const takeItemText = async (text: string | null, empty: string) => {
    if (!text?.trim()) return savePlan(plan(), empty);
    if (!catalog) await load();
    const res = readItemText(text, catalog?.augments ?? []);
    if (res.kind === 'problem') return savePlan(plan(), res.problem);
    if (res.kind === 'augment') {
      notice = null;
      lookup = { name: res.name, seq: ++lookupSeq };
      return changed();
    }
    const unknown = res.plan.item?.unknownLines ?? 0;
    savePlan(
      res.plan,
      unknown
        ? `${unknown} socketed ${unknown === 1 ? 'line' : 'lines'} could not be matched to one augment.`
        : null,
    );
  };

  ctx.bus.on('data:updated', () => {
    if (started) void load();
  });
  ctx.bus.on('economy:updated', () => {
    if (started) void loadPrices();
  });
  ctx.settings.onChange(changed);

  ctx.handle('state', state);
  ctx.handle('set-slot', (slotId: string) => {
    if (typeof slotId !== 'string' || !slotById(slotId) || slotId === plan().slot) return;
    savePlan(newPlan(slotId));
  });
  ctx.handle('set-socket-count', (count: number) => {
    if (typeof count !== 'number' || !Number.isFinite(count)) return;
    const p = plan();
    savePlan({ ...p, sockets: resizeSockets(p.sockets, count) });
  });
  ctx.handle('place', (index: number, key: string | null) => {
    const p = plan();
    if (!Number.isInteger(index) || index < 0 || index >= p.sockets.length) return;
    if (key !== null) {
      const a = typeof key === 'string' ? byKey.get(key) : undefined;
      if (!a || !fits(a, p.slot)) return savePlan(p, 'That augment does not fit this item.');
      const why = limitProblem(byKey, p.sockets, index, key);
      if (why) return savePlan(p, why);
    }
    const sockets = [...p.sockets];
    sockets[index] = key;
    savePlan({ ...p, sockets });
  });
  ctx.handle('clear-sockets', () => {
    const p = plan();
    savePlan({ ...p, sockets: p.sockets.map(() => null) });
  });
  ctx.handle('clear-item', () => savePlan({ ...plan(), item: null }));
  ctx.handle('toggle-compare', (key: string) => {
    const p = plan();
    if (typeof key !== 'string' || !byKey.has(key)) return;
    if (p.compare.includes(key)) return savePlan({ ...p, compare: p.compare.filter((k) => k !== key) });
    if (p.compare.length >= MAX_COMPARE)
      return savePlan(p, `Compare holds ${MAX_COMPARE} augments. Remove one first.`);
    savePlan({ ...p, compare: [...p.compare, key] });
  });
  ctx.handle('dismiss', () => {
    notice = null;
    changed();
  });
  ctx.handle('paste-item', async () => {
    let text: string | null = null;
    try {
      text = await ctx.services.clipboard.readText();
    } catch (err) {
      ctx.log.warn('augments: clipboard read failed', err);
    }
    await takeItemText(text, 'The clipboard is empty. Copy an item in the game with Ctrl+C first.');
  });
  ctx.handle('refresh-prices', () => loadPrices(true));
  ctx.handle('toggle-panel', () => ctx.overlay.toggle(PANEL));

  ctx.hotkeys.on('toggle', () => ctx.overlay.toggle(PANEL));
  ctx.hotkeys.on('capture', () => {
    void (async () => {
      ensure();
      const text = await ctx.services.captureItem();
      ctx.overlay.open(PANEL);
      await takeItemText(text, NO_HOVER);
    })().catch((err: unknown) => ctx.log.error('augments: capture failed', err));
  });

  return {
    ready: async () => {
      while (loading || pricing) await (loading ?? pricing);
    },
  };
}

export default definePlugin({
  manifest,
  activate(ctx) {
    wire(ctx);
  },
});
