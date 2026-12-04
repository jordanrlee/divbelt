import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { manifest } from '../shared/manifest';
import type { ActiveBuildView, CompactTree, PlanInput, PlanState, TreeStatus } from '../shared/types';
import { PlanStore } from './plans';
import { DAY } from '@divbelt/tree/node';
import { compactSource, SpriteSource, type LoadResult } from './source';

export interface Sources {
  tree: { load(opts?: { refresh?: boolean }): Promise<LoadResult> };
  sprites: Pick<SpriteSource, 'load'>;
}

/** The active build in the shape the page shows; null without one. */
export function buildView(ctx: MainContext): ActiveBuildView | null {
  const b = ctx.services.builds.active();
  if (!b) return null;
  return {
    character: b.character,
    className: b.className,
    ascendancy: b.ascendancy,
    level: b.level,
    source: b.source === 'pob' ? 'Path of Building' : b.origin,
    nodes: b.tree?.nodes ?? [],
  };
}

/** Wires the handlers; `sources` and `now` are seams for tests. */
export function wire(ctx: MainContext, sources?: Sources, now: () => number = Date.now): void {
  const dir = join(ctx.paths.cache, 'passive-tree');
  const src = sources ?? {
    tree: compactSource(ctx.services.passiveTree),
    sprites: new SpriteSource(ctx.services.http, dir),
  };
  const plans = new PlanStore(ctx.store, randomUUID, now);
  let tree: CompactTree | null = null;
  let status: TreeStatus = {
    phase: 'loading',
    version: null,
    fetchedAt: null,
    stale: null,
    error: null,
    refreshing: false,
  };
  let loadedAt = -Infinity;
  let running: Promise<void> | null = null;
  const setStatus = (s: Partial<TreeStatus>) => {
    status = { ...status, ...s };
    ctx.emit('status', status);
  };

  const load = (refresh: boolean): Promise<void> => {
    if (running) return running;
    setStatus({ refreshing: true, ...(tree ? {} : { phase: 'loading', error: null }) });
    running = src.tree
      .load({ refresh })
      .then(
        (r) => {
          tree = r.tree;
          setStatus({
            phase: 'ready',
            version: r.tree.version,
            fetchedAt: r.tree.fetchedAt,
            stale: r.stale,
            error: null,
          });
        },
        (err: unknown) => {
          ctx.log.warn('passive tree load failed', err);
          const error = err instanceof Error ? err.message : String(err);
          setStatus(tree ? { error } : { phase: 'error', error });
        },
      )
      .finally(() => {
        loadedAt = now();
        running = null;
        setStatus({ refreshing: false });
      });
    return running;
  };

  /** Loads on first use and checks again once a day while the app runs. */
  const ensure = () => {
    if (now() - loadedAt >= DAY) void load(false);
    return status;
  };

  ctx.handle('status', () => ensure());
  ctx.handle('refresh', async () => {
    await load(true);
    return status;
  });
  ctx.handle('tree', () => tree);
  ctx.handle('sprites', (version: string) =>
    tree && tree.version === version ? src.sprites.load(version) : null,
  );
  ctx.handle('build', () => buildView(ctx));
  ctx.handle('open-build-import', () => ctx.services.showAppPage('tool:build-import/import'));
  ctx.handle('plans', () => plans.list());
  ctx.handle('savePlan', (input: PlanInput, id?: string | null) => {
    const p = plans.save(input, id);
    if (p) ctx.emit('plans');
    return p;
  });
  ctx.handle('renamePlan', (id: string, name: string) => {
    const ok = plans.rename(id, name);
    if (ok) ctx.emit('plans');
    return ok;
  });
  ctx.handle('removePlan', (id: string) => {
    const ok = plans.remove(id);
    if (ok) ctx.emit('plans');
    return ok;
  });
  ctx.handle('draft', () => plans.draft());
  ctx.handle('setDraft', (d: PlanState & { planId: string | null }) => plans.setDraft(d));
  ctx.bus.on('build:changed', () => ctx.emit('build'));
}

export default definePlugin({
  manifest,
  activate(ctx) {
    wire(ctx);
  },
});
