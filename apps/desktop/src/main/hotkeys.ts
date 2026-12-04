import { findConflicts, normalizeHotkey, toAccelerator, type HotkeyDef } from '@divbelt/core';
import type { HotkeyBinding, HotkeysState } from '@divbelt/plugin-api';

/** The OS side of global hotkeys; Electron's globalShortcut in the app, a fake in tests. */
export interface ShortcutBackend {
  register(accelerator: string, fn: () => void): boolean;
  unregister(accelerator: string): void;
}

export interface HotkeyStore {
  load(): Record<string, string | null>;
  save(bindings: Record<string, string | null>): void;
}

interface Entry {
  def: HotkeyDef;
  pluginId: string;
  handlers: Set<() => void>;
}

/** Owns every global hotkey: user bindings over defaults, conflict checks, and on/off with game focus. */
export class HotkeyService {
  private readonly entries = new Map<string, Entry>();
  private overrides: Record<string, string | null>;
  private registered = new Map<string, string>();
  private failed: string[] = [];
  private gameFocused = false;
  private suspended = false;
  private gameOnlyMode = true;
  private listeners = new Set<(s: HotkeysState) => void>();

  constructor(
    private readonly backend: ShortcutBackend,
    private readonly store: HotkeyStore,
    private readonly onFire: (id: string) => void = () => {},
  ) {
    this.overrides = store.load();
  }

  define(pluginId: string, def: HotkeyDef): void {
    const id = `${pluginId}/${def.id}`;
    this.entries.set(id, { def, pluginId, handlers: this.entries.get(id)?.handlers ?? new Set() });
    this.sync();
  }

  /** Removes a plugin's hotkeys, such as when it is disabled. */
  undefine(pluginId: string): void {
    for (const [id, e] of this.entries) if (e.pluginId === pluginId) this.entries.delete(id);
    this.sync();
  }

  on(id: string, fn: () => void): () => void {
    const e = this.entries.get(id);
    if (!e) throw new Error(`Unknown hotkey "${id}"`);
    e.handlers.add(fn);
    return () => e.handlers.delete(fn);
  }

  binding(id: string): string | null {
    const e = this.entries.get(id);
    if (!e) return null;
    return normalizeHotkey(id in this.overrides ? this.overrides[id] : e.def.default);
  }

  /** Binds a hotkey; null unbinds it. A bad hotkey string throws. */
  set(id: string, hotkey: string | null): HotkeysState {
    if (!this.entries.has(id)) throw new Error(`Unknown hotkey "${id}"`);
    const hk = hotkey === null ? null : normalizeHotkey(hotkey);
    if (hotkey !== null && !hk) throw new Error(`"${hotkey}" is not a valid hotkey.`);
    const def = this.entries.get(id)!.def.default;
    if (hk === normalizeHotkey(def)) delete this.overrides[id];
    else this.overrides[id] = hk;
    this.store.save(this.overrides);
    this.sync();
    return this.state();
  }

  resetAll(): HotkeysState {
    this.overrides = {};
    this.store.save(this.overrides);
    this.sync();
    return this.state();
  }

  setGameFocused(focused: boolean): void {
    if (focused === this.gameFocused) return;
    this.gameFocused = focused;
    this.sync();
  }

  /** While a key recorder is open, hotkeys are released so the keys reach it. */
  setSuspended(on: boolean): void {
    this.suspended = on;
    this.sync();
  }

  setGameOnlyMode(on: boolean): void {
    this.gameOnlyMode = on;
    this.sync();
  }

  state(): HotkeysState {
    const bindings: HotkeyBinding[] = [...this.entries.entries()].map(([id, e]) => ({
      id,
      pluginId: e.pluginId,
      label: e.def.label,
      hotkey: this.binding(id),
      defaultHotkey: normalizeHotkey(e.def.default),
      gameOnly: e.def.gameOnly ?? true,
    }));
    const conflicts = findConflicts(Object.fromEntries(bindings.map((b) => [b.id, b.hotkey])));
    return { bindings, conflicts, failed: [...this.failed] };
  }

  onChange(fn: (s: HotkeysState) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  fire(id: string): void {
    const e = this.entries.get(id);
    if (!e) return;
    this.onFire(id);
    for (const fn of e.handlers) fn();
  }

  /** Registers exactly the hotkeys that should be live now; conflicting ones stay off. */
  private sync(): void {
    const want = new Map<string, string>();
    const st = this.state();
    const conflicted = new Set(st.conflicts.flatMap((c) => c.ids));
    for (const b of st.bindings) {
      if (!b.hotkey || conflicted.has(b.id) || this.suspended) continue;
      const live = !this.gameOnlyMode || !b.gameOnly || this.gameFocused;
      if (live) want.set(toAccelerator(b.hotkey), b.id);
    }
    for (const [acc, id] of this.registered) {
      if (want.get(acc) !== id) {
        this.backend.unregister(acc);
        this.registered.delete(acc);
      }
    }
    const failed: string[] = [];
    for (const [acc, id] of want) {
      if (this.registered.get(acc) === id) continue;
      if (this.backend.register(acc, () => this.fire(id))) this.registered.set(acc, id);
      else failed.push(id);
    }
    this.failed = failed;
    const next = this.state();
    for (const fn of this.listeners) fn(next);
  }

  dispose(): void {
    for (const acc of this.registered.keys()) this.backend.unregister(acc);
    this.registered.clear();
  }
}
