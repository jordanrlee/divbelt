import { join } from 'node:path';
import { anointments } from '@divbelt/build';
import { formatPrice, type PriceIndex } from '@divbelt/economy';
import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { pathTo, treeWindow, type PassiveTree } from '@divbelt/tree';
import { emotionFor, finderNotables, searchNotables, spaced, type FinderNotable } from '../shared/finder';
import { manifest } from '../shared/manifest';
import { planRecipe, priceOf } from '../shared/plan';
import { checkRecipe, cleanCount, cleanOwned, cleanRecipes } from '../shared/recipes';
import {
  DEFAULT_SETTINGS,
  RECIPES_MAX,
  type BuildReach,
  type EmotionView,
  type FinderResult,
  type GameSnapshot,
  type InstillingState,
  type Notable,
  type NotableHit,
  type NotablePlace,
  type Owned,
  type PriceText,
  type Recipe,
  type RecipeView,
} from '../shared/types';
import { RepoeSource, snapshotFile, type InstillingSource } from './source';

const PANEL = 'panel';
const LOADING = 'Game data is loading.';
const NO_DATA = 'Game data could not be loaded. Check the connection, then open the tool again.';
const NO_PRICES = 'Prices are not available. Pick a league in the app settings.';
const NO_TREE = 'The passive tree could not be loaded. Check the connection, then search again in a minute.';
const RETRY_MS = 60_000;
const HITS_MAX = 50;
const STATUS_ORDER = { ready: 0, upgrade: 1, missing: 2 } as const;

/** Wires game data, owned counts, recipes, prices and the panel to a plugin context. */
export function wire(
  ctx: MainContext,
  source?: InstillingSource,
  now: () => number = Date.now,
): { ready: () => Promise<void> } {
  const src =
    source ??
    new RepoeSource(ctx.services.http, snapshotFile(join(ctx.paths.cache, 'instilling', 'game.json')));
  let snap: GameSnapshot | null = null;
  let notables = new Map<number, Notable>();
  let problem: string | null = LOADING;
  let failedAt = -Infinity;
  let loading: Promise<void> | null = null;
  let prices: PriceIndex | null = null;
  let priceProblem: string | null = null;
  let pricing: Promise<void> | null = null;
  const icons = new Map<string, string | null>();
  let tree: PassiveTree | null = null;
  let finder: FinderNotable[] = [];
  let finderById = new Map<number, FinderNotable>();
  let treeProblem: string | null = null;
  let treeFailedAt = -Infinity;
  let treeLoading: Promise<void> | null = null;
  const changed = () => ctx.emit('changed');

  const owned = (): Owned => cleanOwned(ctx.store.get('owned', {}));
  const recipes = (): Recipe[] => cleanRecipes(ctx.store.get('recipes', []));
  const useBench = () => {
    const v = ctx.settings.get().useBench;
    return typeof v === 'boolean' ? v : DEFAULT_SETTINGS.useBench;
  };

  const loadIcons = async (s: GameSnapshot) => {
    for (const e of s.emotions) {
      if (icons.has(e.key) || !e.art) continue;
      try {
        icons.set(e.key, await ctx.services.icon(e.art));
      } catch (err) {
        icons.set(e.key, null);
        ctx.log.debug(`instilling: no icon for ${e.name}`, err);
      }
    }
    changed();
  };

  const load = (): Promise<void> => {
    if (loading) return loading;
    loading = (async () => {
      let version: string | null = null;
      try {
        version = (await ctx.services.data()).version;
      } catch (err) {
        ctx.log.warn('instilling: game data version is not known', err);
      }
      try {
        snap = await src.load({ version });
        notables = new Map(snap.notables.map((n) => [n.hash, n]));
        problem = null;
        void loadIcons(snap);
      } catch (err) {
        ctx.log.warn('instilling: game data failed to load', err);
        failedAt = now();
        if (!snap) problem = NO_DATA;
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
        ctx.log.warn('instilling: prices failed to load', err);
        if (!prices) priceProblem = NO_PRICES;
      }
    })().finally(() => {
      pricing = null;
      changed();
    });
    return pricing;
  };

  const loadTree = (): Promise<void> => {
    if (treeLoading) return treeLoading;
    treeLoading = (async () => {
      try {
        tree = (await ctx.services.passiveTree.load()).tree;
        finder = finderNotables(tree);
        finderById = new Map(finder.map((n) => [n.hash, n]));
        treeProblem = null;
      } catch (err) {
        ctx.log.warn('instilling: passive tree failed to load', err);
        treeFailedAt = now();
        if (!tree) treeProblem = NO_TREE;
      }
    })().finally(() => {
      treeLoading = null;
      changed();
    });
    return treeLoading;
  };

  let started = false;
  const ensure = () => {
    if (!started) {
      started = true;
      void loadPrices();
    }
    // a failed load waits a minute before the next request tries again, so a reload loop never forms
    if (!snap && !loading && now() - failedAt >= RETRY_MS) void load();
  };

  /** Unit prices and price text in the app's currency, from the current prices. */
  const priceTools = () => {
    const emotions = snap?.emotions ?? [];
    const rates = prices?.snapshot.rates ?? null;
    const unit = ctx.services.economy.baseCurrency();
    const unitPrice = (key: string): number | null => {
      const e = emotions.find((x) => x.key === key);
      return (e && prices?.find(e.name)?.value) ?? null;
    };
    const fmt = (v: number | null): PriceText | null =>
      v === null || !rates ? null : formatPrice(v, rates, unit);
    return { emotions, unitPrice, fmt };
  };

  const anointedNames = (): Set<string> => {
    const build = ctx.services.builds.active();
    return new Set((build ? anointments(build) : []).map((a) => a.name.toLowerCase()));
  };

  const state = (): InstillingState => {
    ensure();
    const { emotions, unitPrice, fmt } = priceTools();
    const have = owned();
    const bench = useBench();

    const emotionViews: EmotionView[] = emotions.map((e) => ({
      ...e,
      owned: have[e.key] ?? 0,
      icon: icons.get(e.key) ?? null,
      price: fmt(unitPrice(e.key)),
    }));
    const build = ctx.services.builds.active();
    const anoints = build ? anointments(build).map((a) => a.name) : [];
    const anointed = new Set(anoints.map((n) => n.toLowerCase()));
    const recipeViews: RecipeView[] = recipes().map((r) => {
      const n = notables.get(r.notable);
      const plan = planRecipe(r.emotions, have, emotions, bench);
      return {
        id: r.id,
        notable: r.notable,
        name: n?.name ?? r.name,
        lines: n?.lines ?? [],
        emotions: r.emotions,
        status: plan.status,
        missing: plan.missing,
        upgrades: plan.upgrades,
        cost: fmt(
          priceOf(
            r.emotions.map((key) => ({ key, count: 1 })),
            unitPrice,
          ),
        ),
        missingCost: fmt(priceOf(plan.missing, unitPrice)),
        stale: !!snap && !n,
        onBuild: anointed.has((n?.name ?? r.name).toLowerCase()),
      };
    });
    recipeViews.sort(
      (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name),
    );
    const held = emotions
      .filter((e) => have[e.key] && unitPrice(e.key) !== null)
      .map((e) => ({ key: e.key, count: have[e.key]! }));
    return {
      problem,
      loading: loading !== null,
      version: snap?.version ?? null,
      emotions: emotionViews,
      recipes: recipeViews,
      prices: {
        league: prices?.snapshot.league ?? null,
        fetchedAt: prices?.snapshot.fetchedAt ?? null,
        problem: priceProblem,
      },
      useBench: bench,
      // owning nothing is worth zero, not unknown
      ownedValue: fmt(held.length ? priceOf(held, unitPrice) : 0),
      buildAnointments: anoints,
    };
  };

  ctx.bus.on('data:updated', () => {
    if (started) void load();
  });
  ctx.bus.on('economy:updated', () => {
    if (started) void loadPrices();
  });
  ctx.settings.onChange(changed);
  ctx.bus.on('build:changed', changed);

  const hitOf = (n: FinderNotable, anointed: ReadonlySet<string>): NotableHit => {
    const { emotions, unitPrice, fmt } = priceTools();
    const parts =
      n.recipe?.map((token) => {
        const e = emotionFor(token, emotions);
        const name = e?.name ?? spaced(token);
        const raw = (e ? unitPrice(e.key) : prices?.find(name)?.value) ?? null;
        return { key: e?.key ?? null, name, icon: e ? (icons.get(e.key) ?? null) : null, raw };
      }) ?? null;
    const raws = parts?.map((p) => p.raw) ?? [];
    const total = parts && raws.every((v) => v !== null) ? raws.reduce<number>((a, v) => a + v!, 0) : null;
    return {
      hash: n.hash,
      name: n.name,
      lines: n.lines,
      recipe: parts?.map(({ raw, ...p }) => ({ ...p, price: fmt(raw) })) ?? null,
      total: fmt(total),
      onBuild: anointed.has(n.name.toLowerCase()),
    };
  };

  const find = (query: unknown): FinderResult => {
    ensure();
    if (!tree && !treeLoading && now() - treeFailedAt >= RETRY_MS) void loadTree();
    const q = typeof query === 'string' ? query.slice(0, 200) : '';
    const anointed = anointedNames();
    return {
      problem: tree ? null : treeProblem,
      loading: !tree && treeLoading !== null,
      hits: searchNotables(finder, q, HITS_MAX).map((n) => hitOf(n, anointed)),
    };
  };

  const place = (hash: unknown): NotablePlace | null => {
    if (!tree || typeof hash !== 'number' || !finderById.has(hash)) return null;
    const build = ctx.services.builds.active();
    const allocated = new Set(build?.tree?.nodes ?? []);
    const who = build ? build.character || build.ascendancy || build.className || 'Your build' : '';
    let reach: BuildReach = { kind: 'none' };
    let path: number[] = [];
    if (build && allocated.size) {
      const found = pathTo(tree, allocated, hash);
      if (found === null) reach = { kind: 'unreachable', build: who };
      else if (!found.length) reach = { kind: 'allocated', build: who };
      else {
        path = found;
        reach = { kind: 'path', build: who, points: found.length };
      }
    }
    const view = treeWindow(tree, hash, allocated, path);
    return view ? { view, reach } : null;
  };

  ctx.handle('state', state);
  ctx.handle('find', find);
  ctx.handle('place', place);
  ctx.handle('notables', (): Notable[] => {
    ensure();
    return snap?.notables ?? [];
  });
  ctx.handle('set-owned', (key: string, count: number) => {
    if (typeof key !== 'string' || !snap?.emotions.some((e) => e.key === key)) return;
    const next = owned();
    const n = cleanCount(count);
    if (n > 0) next[key] = n;
    else delete next[key];
    ctx.store.set('owned', next);
    changed();
  });
  ctx.handle('clear-owned', () => {
    ctx.store.set('owned', {});
    changed();
  });
  ctx.handle('save-recipe', (draft: unknown): { problem: string | null } => {
    if (!snap) return { problem: problem ?? LOADING };
    const list = recipes();
    const res = checkRecipe(draft, list, notables, snap.emotions, () => crypto.randomUUID());
    if (!res.ok) return { problem: res.problem };
    const at = list.findIndex((r) => r.id === res.recipe.id);
    if (at < 0 && list.length >= RECIPES_MAX) return { problem: 'The recipe list is full.' };
    if (at >= 0) list[at] = res.recipe;
    else list.push(res.recipe);
    ctx.store.set('recipes', list);
    changed();
    return { problem: null };
  });
  ctx.handle('remove-recipe', (id: string) => {
    const list = recipes();
    const next = list.filter((r) => r.id !== id);
    if (next.length === list.length) return;
    ctx.store.set('recipes', next);
    changed();
  });
  ctx.handle('refresh-prices', () => loadPrices(true));
  ctx.handle('toggle-panel', () => ctx.overlay.toggle(PANEL));
  ctx.hotkeys.on('toggle', () => ctx.overlay.toggle(PANEL));

  return {
    ready: async () => {
      while (loading || pricing || treeLoading) await (loading ?? pricing ?? treeLoading);
    },
  };
}

export default definePlugin({
  manifest,
  activate(ctx) {
    wire(ctx);
  },
});
