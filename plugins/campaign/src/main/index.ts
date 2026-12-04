import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { extrasByZone, validateExtras } from '../shared/extras';
import { extrasFileFor, routeFileFor } from '../shared/languages';
import { manifest } from '../shared/manifest';
import {
  applyLevel,
  applyZone,
  resetRecord,
  setExtraDone,
  type LevelEvent,
  type ZoneEvent,
} from '../shared/progress';
import { buildRoute, ZoneIndex } from '../shared/route';
import { validateRoute } from '../shared/route-schema';
import { DEFAULT_WARN_GAP, RUN_ID, type PageState, type PanelView } from '../shared/types';
import { panelView } from '../shared/view';
import { CampaignStore } from './campaign-store';
import { addCampaignTools } from './tools';

const PANEL = 'panel';
const QUEUE_MAX = 500;
const LOADING = 'The route is loading.';
const NO_DATA = 'Game data is not loaded yet. Check the connection, then open the panel again.';
const BAD_FILE = 'The route file has problems. See Logs for details.';

type Queued = { kind: 'zone'; ev: ZoneEvent } | { kind: 'level'; ev: LevelEvent };

/** Wires route loading, progress tracking, the panel and the page methods to a plugin context. */
export function wire(ctx: MainContext): { ready: () => Promise<void> } {
  const store = new CampaignStore(ctx.store);
  let book = store.open(Date.now());
  let index: ZoneIndex | null = null;
  let problem: string | null = LOADING;
  let loading: Promise<void> | null = null;
  let language = ctx.settings.get().language;
  const queue: Queued[] = [];
  const changed = () => ctx.emit('changed');

  const apply = (q: Queued) => {
    book = q.kind === 'zone' ? applyZone(book, index!, q.ev) : applyLevel(book, q.ev);
  };
  const take = (q: Queued) => {
    if (!index) {
      if (queue.length >= QUEUE_MAX) queue.shift();
      queue.push(q);
      return;
    }
    apply(q);
    store.save(book);
    changed();
  };

  const build = async () => {
    const { file, problems } = validateRoute(routeFileFor(language));
    if (problems.length) ctx.log.warn(`campaign route file: ${problems.join('; ')}`);
    if (!file) {
      problem = BAD_FILE;
      return;
    }
    const extras = validateExtras(extrasFileFor(language));
    if (extras.problems.length) ctx.log.warn(`campaign extras file: ${extras.problems.join('; ')}`);
    let areas;
    try {
      areas = (await ctx.services.data()).areas;
    } catch (err) {
      ctx.log.warn('campaign route: game data failed to load', err);
      problem = NO_DATA;
      return;
    }
    const built = buildRoute(file, areas, extrasByZone(extras.file));
    if (built.problems.length) ctx.log.warn(`campaign route: ${built.problems.join('; ')}`);
    index = new ZoneIndex(built.route);
    problem = null;
    for (const q of queue.splice(0)) apply(q);
    store.save(book);
  };
  let again = false;
  const load = (): Promise<void> => {
    if (loading) {
      // a language or data change during a load reloads once the load ends
      again = true;
      return loading;
    }
    loading = build().finally(() => {
      loading = null;
      if (again) {
        again = false;
        void load();
      } else changed();
    });
    return loading;
  };
  const ensure = () => {
    if (!index && !loading) void load();
  };

  ctx.bus.on('zone:changed', (z) => take({ kind: 'zone', ev: z }));
  ctx.bus.on('character:level', (e) => take({ kind: 'level', ev: e }));
  ctx.bus.on('data:updated', () => void load());
  ctx.settings.onChange((v) => {
    if (v.language !== language) {
      language = v.language;
      void load();
    } else changed();
  });
  const seed = ctx.services.currentZone();
  if (seed) take({ kind: 'zone', ev: seed });

  const warnGap = () => {
    const g = Number(ctx.settings.get().warnGap);
    return Number.isFinite(g) && g > 0 ? g : DEFAULT_WARN_GAP;
  };

  ctx.handle('panel', (): PanelView => {
    ensure();
    return panelView(index, book.records[book.active] ?? null, store.steps(), warnGap(), problem);
  });
  ctx.handle('state', (): PageState => {
    ensure();
    const records = Object.values(book.records).sort((a, b) =>
      a.id === RUN_ID ? -1 : b.id === RUN_ID ? 1 : b.updatedAt - a.updatedAt,
    );
    return { problem, route: index?.route ?? null, records, active: book.active, userSteps: store.steps() };
  });
  ctx.handle('reset', (id: string) => {
    if (typeof id !== 'string' || !book.records[id]) return;
    book = resetRecord(book, id, Date.now());
    store.save(book);
    changed();
  });
  ctx.handle('set-steps', (zoneKey: string, lines: string[]) => {
    if (typeof zoneKey !== 'string' || !/^[A-Za-z0-9_]+$/.test(zoneKey)) return [];
    const saved = store.setSteps(zoneKey, lines);
    changed();
    return saved;
  });
  ctx.handle('set-extra', (extraId: string, done: boolean, recordId?: string) => {
    const id = typeof recordId === 'string' ? recordId : book.active;
    const known = index?.zones.some((z) => z.extras.some((e) => e.id === extraId)) ?? false;
    if (!known || typeof done !== 'boolean' || !book.records[id]) return;
    book = setExtraDone(book, id, extraId, done, Date.now());
    store.save(book);
    changed();
  });
  ctx.handle('toggle-panel', () => ctx.overlay.toggle(PANEL));
  ctx.hotkeys.on('toggle', () => ctx.overlay.toggle(PANEL));

  const ready = async () => {
    while (loading) await loading;
  };
  addCampaignTools(ctx, {
    ready: async () => {
      ensure();
      await ready();
    },
    view: () => panelView(index, book.records[book.active] ?? null, store.steps(), warnGap(), problem),
    index: () => index,
    record: () => book.records[book.active] ?? null,
  });

  void load();
  return { ready };
}

export default definePlugin({
  manifest,
  activate(ctx) {
    wire(ctx);
  },
});
