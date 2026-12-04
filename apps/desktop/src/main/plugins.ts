import { qualify, validateManifest, type EventBus, type GameEvents, type Unsubscribe } from '@divbelt/core';
import type { MainContext, MainPlugin, MainServices } from '@divbelt/plugin-api';
import { kvStore, type Db } from '@divbelt/storage';
import type { PluginInfo } from '@divbelt/plugin-api';
import type { HotkeyService } from './hotkeys';
import type { LogHub } from './log';
import type { ToolRegistry } from './mcp/registry';
import type { OverlayModel } from './overlay-model';
import type { SettingsService } from './settings';

export interface HostDeps {
  db: Db;
  bus: EventBus<GameEvents>;
  logs: LogHub;
  settings: SettingsService;
  hotkeys: HotkeyService;
  overlay: OverlayModel;
  services: MainServices;
  /** Tools plugins give to Claude. */
  tools: ToolRegistry;
  paths: { userData: string; cache: string; documents: string };
  /** Sends a plugin event to every renderer. */
  broadcast(pluginId: string, name: string, payload: unknown): void;
  /** Cursor position inside the overlay, for panels anchored at the cursor. */
  cursor(): { x: number; y: number } | undefined;
}

interface Loaded {
  plugin: MainPlugin;
  enabled: boolean;
  active: boolean;
  error: string | null;
  handlers: Map<string, (...args: never[]) => unknown>;
  cleanups: Unsubscribe[];
}

/** Loads bundled plugins, gives each a scoped context, and turns them on and off. */
export class PluginHost {
  private readonly loaded = new Map<string, Loaded>();
  private readonly rejected: PluginInfo[] = [];
  private readonly enabledStore;

  constructor(private readonly deps: HostDeps) {
    this.enabledStore = kvStore(deps.db, 'app/plugins');
  }

  /** Registers every plugin, then activates the enabled ones; one plugin failing does not stop the rest. */
  async load(plugins: MainPlugin[]): Promise<void> {
    const log = this.deps.logs.scope('plugins');
    for (const plugin of plugins) {
      const id = plugin.manifest.id;
      if (this.loaded.has(id)) {
        this.rejected.push({
          manifest: plugin.manifest,
          enabled: false,
          error: 'a plugin with this id is already loaded',
        });
        log.error(`plugin ${id} refused: duplicate id`);
        continue;
      }
      const problems = validateManifest(plugin.manifest);
      const entry: Loaded = {
        plugin,
        enabled: this.enabledStore.get(id, true),
        active: false,
        error: problems.length ? problems.join('; ') : null,
        handlers: new Map(),
        cleanups: [],
      };
      this.loaded.set(id, entry);
      if (entry.error) {
        log.error(`plugin ${id} refused: ${entry.error}`);
        continue;
      }
      try {
        if (plugin.migrations?.length) this.deps.db.migrate(plugin.migrations);
      } catch (err) {
        entry.error = `migration failed: ${String(err)}`;
        log.error(`plugin ${id}: ${entry.error}`);
        continue;
      }
      this.deps.settings.register(id, plugin.manifest.settings);
      for (const p of plugin.manifest.panels ?? []) this.deps.overlay.register(qualify(id, p.id), p);
    }
    for (const [id, e] of this.loaded) if (e.enabled && !e.error) await this.activate(id);
  }

  async setEnabled(id: string, enabled: boolean): Promise<void> {
    const e = this.mustGet(id);
    e.enabled = enabled;
    this.enabledStore.set(id, enabled);
    if (enabled && !e.active && !e.error) await this.activate(id);
    if (!enabled && e.active) await this.deactivate(id);
  }

  list(): PluginInfo[] {
    return [
      ...[...this.loaded.values()].map((e) => ({
        manifest: e.plugin.manifest,
        enabled: e.enabled,
        error: e.error,
      })),
      ...this.rejected,
    ];
  }

  isActive(id: string): boolean {
    return this.loaded.get(id)?.active ?? false;
  }

  async invoke(id: string, method: string, args: unknown[]): Promise<unknown> {
    const e = this.mustGet(id);
    if (!e.active) throw new Error(`Plugin "${id}" is not enabled.`);
    const fn = e.handlers.get(method);
    if (!fn) throw new Error(`Plugin "${id}" has no method "${method}".`);
    return await (fn as (...a: unknown[]) => unknown)(...args);
  }

  async disposeAll(): Promise<void> {
    for (const [id, e] of this.loaded) if (e.active) await this.deactivate(id);
  }

  private async activate(id: string): Promise<void> {
    const e = this.mustGet(id);
    const ctx = this.context(id, e);
    for (const h of e.plugin.manifest.hotkeys ?? []) this.deps.hotkeys.define(id, h);
    try {
      await e.plugin.activate(ctx);
      e.active = true;
      e.error = null;
    } catch (err) {
      e.error = `activation failed: ${String(err instanceof Error ? err.message : err)}`;
      this.deps.logs.scope(id).error(e.error, err);
      await this.cleanup(e, id);
    }
  }

  private async deactivate(id: string): Promise<void> {
    const e = this.mustGet(id);
    try {
      await e.plugin.deactivate?.();
    } catch (err) {
      this.deps.logs.scope(id).error('deactivate failed', err);
    }
    await this.cleanup(e, id);
    e.active = false;
  }

  private async cleanup(e: Loaded, id: string): Promise<void> {
    for (const off of e.cleanups.splice(0)) off();
    e.handlers.clear();
    this.deps.hotkeys.undefine(id);
    for (const p of e.plugin.manifest.panels ?? []) {
      const pid = qualify(id, p.id);
      if (this.deps.overlay.isOpen(pid)) this.deps.overlay.close(pid);
    }
  }

  private context(id: string, e: Loaded): MainContext {
    const d = this.deps;
    const track = (off: Unsubscribe) => {
      e.cleanups.push(off);
      return off;
    };
    const panel = (local: string) => qualify(id, local);
    const bus: EventBus<GameEvents> = {
      on: (k, fn) => track(d.bus.on(k, fn)),
      once: (k, fn) => track(d.bus.once(k, fn)),
      emit: (k, p) => d.bus.emit(k, p),
    };
    return {
      pluginId: id,
      bus,
      log: d.logs.scope(id),
      store: kvStore(d.db, `data/${id}`),
      db: d.db,
      settings: {
        get: () => d.settings.get(id),
        onChange: (fn) => track(d.settings.onChange((pid, v) => pid === id && fn(v))),
      },
      hotkeys: { on: (local, fn) => track(d.hotkeys.on(qualify(id, local), fn)) },
      overlay: {
        open: (local, props) => d.overlay.open(panel(local), props, d.cursor()),
        close: (local) => d.overlay.close(panel(local)),
        toggle: (local) => d.overlay.toggle(panel(local), d.cursor()),
        isOpen: (local) => d.overlay.isOpen(panel(local)),
      },
      handle: (method, fn) => {
        e.handlers.set(method, fn);
      },
      tool: (def, fn) => void track(d.tools.add(id, def, fn)),
      emit: (name, payload) => d.broadcast(id, name, payload ?? null),
      services: d.services,
      paths: d.paths,
    };
  }

  private mustGet(id: string): Loaded {
    const e = this.loaded.get(id);
    if (!e) throw new Error(`Unknown plugin "${id}"`);
    return e;
  }
}
