import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { BuildSnapshot } from '@divbelt/build';
import { BuildImportError, decodePobCode, importBuildInput } from '@divbelt/build/node';
import { definePlugin, ToolError, type MainContext } from '@divbelt/plugin-api';
import { manifest } from '../shared/manifest';
import { MAX_CHANGES, mergeEdits, normalizeEdits, type EditPatch } from '../shared/edits';
import { buildTitle } from '../shared/stats';
import {
  DEFAULT_SETTINGS,
  type ActionResult,
  type ActiveView,
  type BuildSummary,
  type LiveState,
  type PobSettings,
  type PobState,
  type SavedBuild,
} from '../shared/types';
import { nodeHost, PobEngine, type SpawnHost } from './engine';
import { LiveScheduler, sameEdits } from './live';
import { HOST_FILE } from './prepare';
import { BuildStore, MIGRATIONS } from './store';
import { addBuildTools } from './build-tools';
import { addPobTools, picker } from './tools';
import { CalcError } from './worker';

const PANEL = 'panel';
const NAME_MAX = 80;
const ENABLED_KEY = 'engine.enabled';

export interface Deps {
  now: () => number;
  newId: () => string;
  spawnHost: SpawnHost;
  env: NodeJS.ProcessEnv;
  debounceMs: number;
}

const readSettings = (ctx: MainContext): PobSettings => {
  const v = ctx.settings.get();
  return {
    pobPath: typeof v.pobPath === 'string' ? v.pobPath.trim() : DEFAULT_SETTINGS.pobPath,
    auto: typeof v.auto === 'boolean' ? v.auto : DEFAULT_SETTINGS.auto,
    timeout: typeof v.timeout === 'number' && v.timeout > 0 ? v.timeout : DEFAULT_SETTINGS.timeout,
  };
};

/** True when a saved build is the very snapshot that is active. */
const isSame = (s: BuildSummary, b: BuildSnapshot | null): boolean =>
  !!b &&
  b.source === 'pob' &&
  b.importedAt === s.importedAt &&
  b.origin === s.origin &&
  b.className === s.className &&
  b.level === s.level;

const fail = (message: string): ActionResult => ({ ok: false, message });

/** A test host script from DIVBELT_POB_HOST runs instead of Path of Building's runtime. */
const testHost =
  (script: string): SpawnHost =>
  (dir) =>
    spawn(process.execPath, [script, join(dir, HOST_FILE)], {
      cwd: dir,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', DIVBELT_POB_ENGINE: dir },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      windowsHide: true,
    });

/** Wires the import, the saved builds, the active build and live calculation to a plugin context. */
export function wire(ctx: MainContext, deps: Partial<Deps> = {}): { stop: () => void } {
  const now = deps.now ?? Date.now;
  const newId = deps.newId ?? randomUUID;
  const env = deps.env ?? process.env;
  const s = ctx.services;
  const store = new BuildStore(ctx.db);

  const changed = () => ctx.emit('builds');
  const activeId = (list: BuildSummary[]) => list.find((b) => isSame(b, s.builds.active()))?.id ?? null;
  const settings = () => readSettings(ctx);

  const engine = new PobEngine({
    root: join(ctx.paths.cache, 'pob'),
    settings,
    env,
    spawnHost: deps.spawnHost ?? (env.DIVBELT_POB_HOST ? testHost(env.DIVBELT_POB_HOST) : nodeHost),
    log: ctx.log,
    onStatus: () => changed(),
    now,
  });
  engine.enabled = ctx.store.get<boolean>(ENABLED_KEY, false);
  engine.detect(true);

  const live = new LiveScheduler({
    run: (op, args) => engine.run(op, args),
    source: (id) => {
      const code = store.code(id);
      return code === null ? null : { xml: decodePobCode(code), edits: store.edits(id) };
    },
    engineName: () => {
      const v = engine.status().version;
      return v ? `Path of Building PoE2 ${v}` : 'Path of Building PoE2';
    },
    now,
    changed: (id) => ctx.emit('live', id),
    persist: (id, calc) => void store.setCalc(id, calc),
    log: ctx.log,
    debounceMs: deps.debounceMs ?? 250,
  });

  const canRun = () => engine.enabled && engine.status().phase !== 'missing';
  /** Recalculates a build when the engine is set up and every change should recalculate. */
  const autoRun = (id: string | null) => {
    if (id && canRun() && settings().auto) live.request(id);
  };

  const state = (): PobState => {
    const builds = store.list();
    return {
      builds,
      activeId: activeId(builds),
      engine: engine.status(),
      enabled: engine.enabled,
      auto: settings().auto,
      running: live.running(),
    };
  };

  const liveState = (id: string): LiveState => ({
    view: live.view(id),
    edits: store.edits(id),
    running: live.busy(id),
    error: live.error(id),
  });

  const importText = async (text: string): Promise<ActionResult> => {
    try {
      const { code, build } = await importBuildInput(text, s.http, now());
      const existing = store.findByCode(code);
      if (existing) {
        const prior = store.get(existing);
        if (prior) s.builds.setActive(prior.build);
        changed();
        const name = prior?.name ?? 'this build';
        return {
          ok: true,
          id: existing,
          message: `This build is already saved as ${name}. It is now the active build.`,
        };
      }
      const saved = store.add({ id: newId(), name: buildTitle(build).slice(0, NAME_MAX), code, build });
      s.builds.setActive(build);
      changed();
      return { ok: true, id: saved.id, message: `Imported ${saved.name}. It is now the active build.` };
    } catch (err) {
      if (err instanceof BuildImportError) return fail(err.message);
      ctx.log.error('pob import failed', err);
      return fail('The build could not be imported. See Logs for details.');
    }
  };

  const setup = async (): Promise<ActionResult> => {
    engine.enabled = true;
    ctx.store.set(ENABLED_KEY, true);
    engine.detect(true);
    if (engine.status().phase === 'missing') return fail(engine.status().message);
    changed();
    try {
      await engine.start();
    } catch {
      return fail(engine.status().message);
    }
    autoRun(activeId(store.list()));
    return { ok: true, message: '' };
  };

  const edit = (id: string, patch: EditPatch): ActionResult => {
    if (store.code(id) === null) return fail('This build is no longer saved.');
    const next = normalizeEdits(mergeEdits(store.edits(id), patch));
    store.setEdits(id, next);
    ctx.emit('live', id);
    autoRun(id);
    return { ok: true, id, message: '' };
  };

  const resetEdits = (id: string): ActionResult => {
    if (!store.setEdits(id, {})) return fail('This build is no longer saved.');
    ctx.emit('live', id);
    autoRun(id);
    return { ok: true, id, message: 'Put back the build as imported.' };
  };

  const activate = (id: string): ActionResult => {
    const saved = store.get(id);
    if (!saved) return fail('This build is no longer saved.');
    s.builds.setActive(saved.build);
    changed();
    return { ok: true, id: saved.id, message: `${saved.name} is now the active build of every tool.` };
  };

  ctx.handle('state', () => state());
  ctx.handle('build', (id: string): SavedBuild | null => store.get(String(id)));
  ctx.handle('live', (id: string): LiveState => {
    const key = String(id);
    if (!live.view(key) && !live.busy(key) && !live.error(key) && store.code(key) !== null) autoRun(key);
    return liveState(key);
  });
  ctx.handle('import', (text: string) => importText(String(text ?? '')));
  ctx.handle('import-clipboard', async () => {
    const text = (await s.clipboard.readText()).trim();
    if (!text) return fail('The clipboard is empty. Copy a code or a build link first.');
    return importText(text);
  });
  ctx.handle('rename', (id: string, name: string): ActionResult => {
    const clean = String(name ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, NAME_MAX);
    if (!clean) return fail('A build needs a name.');
    if (!store.rename(String(id), clean)) return fail('This build is no longer saved.');
    changed();
    return { ok: true, id: String(id), message: `Renamed the build to ${clean}.` };
  });
  ctx.handle('delete', (id: string): ActionResult => {
    if (!store.remove(String(id))) return fail('This build is no longer saved.');
    live.forget(String(id));
    changed();
    return { ok: true, message: 'Deleted the build.' };
  });
  ctx.handle('activate', (id: string) => activate(String(id)));
  ctx.handle('copy-code', async (id: string): Promise<ActionResult> => {
    const code = store.code(String(id));
    if (code === null) return fail('This build is no longer saved.');
    await s.clipboard.writeText(code);
    return { ok: true, id: String(id), message: 'Copied the Path of Building code.' };
  });
  ctx.handle('setup', () => setup());
  ctx.handle('edit', (id: string, patch: EditPatch) => edit(String(id), patch ?? {}));
  ctx.handle('reset-edits', (id: string) => resetEdits(String(id)));
  ctx.handle('recalc', (id: string): ActionResult => {
    const key = String(id);
    if (store.code(key) === null) return fail('This build is no longer saved.');
    if (!canRun()) return fail(engine.status().message || 'Set up Path of Building first.');
    live.request(key, true);
    return { ok: true, id: key, message: '' };
  });
  ctx.handle('active', (): ActiveView | null => {
    const b = s.builds.active();
    if (!b) return null;
    const saved = store.list().find((x) => isSame(x, b));
    return { name: saved?.name ?? (b.character || buildTitle(b)), build: b, saved: Boolean(saved) };
  });
  ctx.handle('open-settings', () => s.showAppPage('settings'));
  ctx.handle('toggle-panel', () => ctx.overlay.toggle(PANEL));

  /** Throws a sentence for Claude when live calculation cannot run. */
  const requireLive = () => {
    if (!canRun())
      throw new ToolError(
        engine.status().phase === 'missing'
          ? engine.status().message
          : 'Live calculation is not set up. Ask the player to press Set up on the Path of Building page.',
      );
  };
  const toolDeps = { state, get: (id: string) => store.get(id) };
  addPobTools(ctx, {
    ...toolDeps,
    liveView: async (id) => {
      requireLive();
      const view = live.view(id);
      if (!live.busy(id) && (!view || !sameEdits(view.edits, store.edits(id)))) live.request(id, true);
      if (!(await live.settled(id, settings().timeout * 1000 + 5000)))
        throw new ToolError('Path of Building is still calculating. Try again in a moment.');
      const err = live.error(id);
      if (err) throw new ToolError(err);
      const done = live.view(id);
      if (!done) throw new ToolError('Path of Building returned no numbers for this build.');
      return done;
    },
    edit,
    resetEdits,
    activate,
    importText,
  });
  addBuildTools(ctx, {
    pick: picker(toolDeps),
    run: async <T>(id: string, op: string, args: Record<string, unknown> = {}) => {
      requireLive();
      const code = store.code(id);
      if (code === null) throw new ToolError('This build is no longer saved.');
      try {
        return await engine.run<T>(op, {
          key: id,
          xml: decodePobCode(code),
          edits: store.edits(id),
          ...args,
        });
      } catch (err) {
        if (err instanceof CalcError) throw new ToolError(err.message);
        throw err;
      }
    },
    keep: (id, list) => {
      const have = store.edits(id).changes ?? [];
      if (have.length + list.length > MAX_CHANGES)
        throw new ToolError(`A build keeps at most ${MAX_CHANGES} changes. Remove some first.`);
      let next = have.reduce((m, c) => Math.max(m, c.id), 0);
      const added = list.map((c) => ({ ...c, id: ++next }));
      const r = edit(id, { changes: [...have, ...added] });
      if (!r.ok) throw new ToolError(r.message);
      return added.map((c) => c.id);
    },
    removeChange: (id, changeId) => {
      const have = store.edits(id).changes ?? [];
      if (!have.some((c) => c.id === changeId)) return false;
      return edit(id, { changes: have.filter((c) => c.id !== changeId) }).ok;
    },
    changes: (id) => store.edits(id).changes ?? [],
  });

  ctx.hotkeys.on('toggle', () => ctx.overlay.toggle(PANEL));
  ctx.bus.on('build:changed', () => {
    ctx.emit('active');
    autoRun(activeId(store.list()));
  });
  let lastPath = settings().pobPath;
  ctx.settings.onChange(() => {
    const path = settings().pobPath;
    if (path !== lastPath) {
      lastPath = path;
      live.clear();
    }
    engine.detect(true);
    changed();
  });
  return { stop: () => engine.stop() };
}

let running: { stop: () => void } | null = null;

export default definePlugin({
  manifest,
  migrations: MIGRATIONS,
  activate: (ctx) => {
    running = wire(ctx);
  },
  deactivate: () => {
    running?.stop();
    running = null;
  },
});
