import { BUNDLED_ESSENCES, CURRENCIES, OMENS } from '@divbelt/crafting';
import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import essenceBelt from '../../crafts/essence-belt.json';
import fracturedAmulet from '../../crafts/fractured-amulet.json';
import starterRing from '../../crafts/starter-ring.json';
import { costOf } from '../shared/cost';
import { serializeCraft } from '../shared/format';
import { manifest } from '../shared/manifest';
import { clampStep, moveStep, type ReplayState } from '../shared/replay';
import type { CostView, ExportResult, NameLists, ReplayView } from '../shared/types';
import { exportCraft, exportFolder, importFiles, type IncomingFile } from './files';
import { CraftStore, MIGRATIONS, strip } from './store';

export const EXAMPLES: unknown[] = [starterRing, essenceBelt, fracturedAmulet];
const PANEL = 'replay';
const SEEDED = 'examples-loaded';
const REPLAY = 'replay';
/** How long the cost waits for prices before it answers that they are still loading. */
const PRICE_WAIT_MS = 8000;

const isId = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0;

/** Wires the craft library, file import and export, prices and the replay panel to a plugin context. */
export function wire(ctx: MainContext, now?: () => string, opts: { priceWaitMs?: number } = {}): void {
  const priceWait = opts.priceWaitMs ?? PRICE_WAIT_MS;
  let pricesPending = false;
  const store = new CraftStore(ctx.db, now);
  const changed = () => ctx.emit('changed');

  if (!ctx.store.get<boolean>(SEEDED, false)) {
    for (const e of EXAMPLES) {
      const r = store.add(e, true);
      if ('errors' in r) ctx.log.error('an example craft is invalid', r.errors);
    }
    ctx.store.set(SEEDED, true);
  }

  const replayState = (): ReplayState | null => ctx.store.get<ReplayState | null>(REPLAY, null);
  const replayView = (): ReplayView | null => {
    const s = replayState();
    const craft = s ? store.get(s.id) : null;
    if (!s || !craft) return null;
    const step = clampStep(s, craft.steps.length).step;
    return { id: craft.id, title: craft.title, steps: craft.steps, step };
  };
  const setReplay = (s: ReplayState | null) => {
    ctx.store.set(REPLAY, s);
    ctx.emit('replay', replayView());
  };
  const step = (delta: 1 | -1) => {
    const view = replayView();
    if (!view) return;
    const next = moveStep({ id: view.id, step: view.step }, delta, view.steps.length);
    if (next.step !== view.step) setReplay(next);
    if (!ctx.overlay.isOpen(PANEL)) ctx.overlay.open(PANEL);
  };

  ctx.handle('list', () => store.list());
  ctx.handle('get', (id: number) => (isId(id) ? store.get(id) : null));
  ctx.handle('save', (id: number | null, craft: unknown) => {
    const r = isId(id) ? store.update(id, craft) : store.add(craft);
    if ('craft' in r) {
      changed();
      if (replayState()?.id === r.craft.id) ctx.emit('replay', replayView());
    }
    return r;
  });
  ctx.handle('duplicate', (id: number) => {
    const c = isId(id) ? store.duplicate(id) : null;
    if (c) changed();
    return c;
  });
  ctx.handle('delete', (id: number) => {
    if (!isId(id) || !store.remove(id)) return false;
    changed();
    if (replayState()?.id === id) {
      setReplay(null);
      ctx.overlay.close(PANEL);
    }
    return true;
  });
  ctx.handle('rate', (id: number, rating: number | null) => {
    if (!isId(id)) return null;
    const ok = rating === null || (Number.isInteger(rating) && rating >= 1 && rating <= 5);
    const c = ok ? store.setRating(id, rating) : null;
    if (c) changed();
    return c;
  });
  ctx.handle('import', (files: IncomingFile[]) => {
    const results = importFiles(store, Array.isArray(files) ? files : []);
    if (results.some((r) => r.ok)) changed();
    return results;
  });
  ctx.handle('export-folder', () => exportFolder(ctx.settings.get().exportFolder, ctx.paths.documents));
  ctx.handle('pick-folder', async (current: string) => {
    const start =
      typeof current === 'string' && current.trim()
        ? current.trim()
        : exportFolder(ctx.settings.get().exportFolder, ctx.paths.documents);
    return ctx.services.pickFolder({ title: 'Choose the export folder', defaultPath: start });
  });
  ctx.handle('export', async (id: number, folder: string): Promise<ExportResult> => {
    const c = isId(id) ? store.get(id) : null;
    if (!c) return { ok: false, path: null, error: 'That craft is no longer in the library.' };
    const target =
      typeof folder === 'string' && folder.trim()
        ? folder.trim()
        : exportFolder(ctx.settings.get().exportFolder, ctx.paths.documents);
    return exportCraft(target, strip(c));
  });
  ctx.handle('copy', async (id: number) => {
    const c = isId(id) ? store.get(id) : null;
    if (!c) return false;
    await ctx.services.clipboard.writeText(serializeCraft(strip(c)));
    return true;
  });
  ctx.handle('names', async (): Promise<NameLists> => {
    const currencies = [
      ...CURRENCIES.filter((c) => c.group !== 'essence' && c.group !== 'reveal').map((c) => c.name),
      ...OMENS.map((o) => o.name),
      ...BUNDLED_ESSENCES.essences.map((e) => e.name),
    ];
    let bases: string[] = [];
    try {
      const data = await ctx.services.data();
      bases = data.bases.all().map((b) => b.name);
    } catch (err) {
      ctx.log.warn('game data unavailable for base names', err);
    }
    const sorted = (list: string[]) => [...new Set(list)].sort((a, b) => a.localeCompare(b));
    return { bases: sorted(bases), currencies: sorted(currencies) };
  });
  ctx.handle('cost', async (id: number): Promise<CostView | null> => {
    const c = isId(id) ? store.get(id) : null;
    if (!c) return null;
    const unit = ctx.services.economy.baseCurrency();
    const league = ctx.services.economy.league();
    const blank = (error: string | null): CostView => ({
      ...costOf(c.materials, () => null),
      rates: null,
      unit,
      league,
      pending: error === null,
      error,
    });
    try {
      const load = ctx.services.economy.prices();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<null>((r) => (timer = setTimeout(() => r(null), priceWait)));
      const index = await Promise.race([load, late]).finally(() => clearTimeout(timer));
      if (!index) {
        // the page reloads the cost once the prices arrive, or once loading fails
        if (!pricesPending) {
          pricesPending = true;
          void load
            .then(
              () => ctx.emit('prices'),
              () => ctx.emit('prices'),
            )
            .finally(() => (pricesPending = false));
        }
        return blank(null);
      }
      const r = costOf(c.materials, (name) => index.find(name)?.value ?? null);
      return { ...r, rates: index.snapshot.rates, unit, league, pending: false, error: null };
    } catch (err) {
      return blank(err instanceof Error ? err.message : String(err));
    }
  });

  ctx.handle('replay', () => replayView());
  ctx.handle('start-replay', (id: number) => {
    const c = isId(id) ? store.get(id) : null;
    if (!c) return false;
    setReplay({ id: c.id, step: 0 });
    ctx.overlay.open(PANEL);
    return true;
  });
  ctx.handle('step', (delta: number) => step(delta < 0 ? -1 : 1));
  ctx.handle('done', () => {
    setReplay(null);
    ctx.overlay.close(PANEL);
  });

  ctx.hotkeys.on('next', () => step(1));
  ctx.hotkeys.on('back', () => step(-1));
}

export default definePlugin({ manifest, migrations: MIGRATIONS, activate: (ctx) => wire(ctx) });
