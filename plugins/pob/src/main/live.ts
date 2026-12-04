import type { BuildEdits, CalcResult, LiveConfig, LiveSkillGroup, LiveView } from '../shared/types';
import { CalcError } from './worker';

/** What the scheduler needs from the rest of the plugin. */
export interface LiveDeps {
  run<T>(op: string, args: unknown): Promise<T>;
  /** The build XML and its edits, or null when the build is gone. */
  source(id: string): { xml: string; edits: BuildEdits } | null;
  engineName(): string;
  now(): number;
  /** Called when a build's live state changed. */
  changed(id: string): void;
  /** Keeps the newest numbers with the saved build. */
  persist(id: string, calc: CalcResult): void;
  log: { warn(m: string, extra?: unknown): void; error(m: string, extra?: unknown): void };
  /** Milliseconds to wait for more changes before a run starts. */
  debounceMs: number;
}

interface SyncAnswer {
  stats: unknown;
  base: unknown;
  groups: unknown;
  mainGroup: number;
  mainSkill: number;
  level: number;
  config: unknown;
  changeErrors?: unknown;
}

const finiteMap = (v: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [k, n] of Object.entries(v as Record<string, unknown>))
    if (typeof n === 'number' && Number.isFinite(n)) out[k] = n;
  return out;
};

const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** Reads the worker's answer into a view; empty Lua tables arrive as arrays. */
export function toView(id: string, a: SyncAnswer, edits: BuildEdits, engine: string, at: number): LiveView {
  const stats = finiteMap(a.stats);
  if (!Object.keys(stats).length) throw new CalcError('Path of Building returned no stats for this build.');
  return {
    id,
    stats,
    base: finiteMap(a.base),
    skillDps: {},
    groups: list<LiveSkillGroup>(a.groups).map((g) => ({
      index: Number(g.index),
      label: String(g.label ?? ''),
      enabled: g.enabled !== false,
      skills: list<string>(g.skills).map(String),
    })),
    mainGroup: Number(a.mainGroup) || 1,
    mainSkill: Number(a.mainSkill) || 1,
    level: Number(a.level) || 1,
    config: list<LiveConfig>(a.config).map((c) => ({
      ...c,
      label: String(c.label ?? c.var).replace(/:\s*$/, ''),
      options: c.options ? list(c.options) : undefined,
    })),
    edits,
    changeErrors: list<{ id: unknown; error: unknown }>(a.changeErrors).map((c) => ({
      id: Number(c.id),
      error: String(c.error ?? ''),
    })),
    engine,
    at,
  };
}

/**
 * Recalculates saved builds as they change, one run at a time: more changes during the wait or a run
 * make one new run with the newest edits, and the answer of a stale run is dropped.
 */
export class LiveScheduler {
  private readonly views = new Map<string, LiveView>();
  private readonly errors = new Map<string, string>();
  private readonly gen = new Map<string, number>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly waiting = new Set<string>();
  private current: string | null = null;
  private loop: Promise<void> | null = null;

  constructor(private readonly d: LiveDeps) {}

  view(id: string): LiveView | null {
    return this.views.get(id) ?? null;
  }

  error(id: string): string | null {
    return this.errors.get(id) ?? null;
  }

  /** True while a run for the build waits or works. */
  busy(id: string): boolean {
    return this.current === id || this.waiting.has(id) || this.timers.has(id);
  }

  running(): string[] {
    return [...new Set([...this.timers.keys(), ...this.waiting, ...(this.current ? [this.current] : [])])];
  }

  forget(id: string): void {
    this.views.delete(id);
    this.errors.delete(id);
    this.bump(id);
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    this.waiting.delete(id);
  }

  /** Forgets every result, so the next request runs again. */
  clear(): void {
    this.views.clear();
  }

  private bump(id: string): number {
    const n = (this.gen.get(id) ?? 0) + 1;
    this.gen.set(id, n);
    return n;
  }

  /** Asks for a run after the debounce; `now` skips the wait. */
  request(id: string, now = false): void {
    this.bump(id);
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    if (now || this.d.debounceMs <= 0) this.enqueue(id);
    else
      this.timers.set(
        id,
        setTimeout(() => {
          this.timers.delete(id);
          this.enqueue(id);
        }, this.d.debounceMs),
      );
    this.d.changed(id);
  }

  /** Resolves once no run of the build waits or works, or after `timeoutMs`; false on the time limit. */
  async settled(id: string, timeoutMs: number): Promise<boolean> {
    const until = Date.now() + timeoutMs;
    while (this.busy(id)) {
      if (Date.now() >= until) return false;
      const tick = new Promise((r) => setTimeout(r, Math.max(10, this.d.debounceMs + 1)));
      await (this.loop ? Promise.race([this.loop, tick]) : tick);
    }
    return true;
  }

  /** Resolves when nothing waits or runs; for tests. */
  async idle(): Promise<void> {
    while (this.loop || this.timers.size) {
      if (this.loop) await this.loop;
      else await new Promise((r) => setTimeout(r, this.d.debounceMs + 1));
    }
  }

  private enqueue(id: string) {
    this.waiting.add(id);
    this.loop ??= this.drain().finally(() => (this.loop = null));
  }

  private async drain(): Promise<void> {
    for (;;) {
      const id = this.waiting.values().next().value;
      if (id === undefined) return;
      this.waiting.delete(id);
      this.current = id;
      try {
        await this.runOne(id);
      } finally {
        this.current = null;
        this.d.changed(id);
      }
    }
  }

  private async runOne(id: string) {
    const gen = this.gen.get(id) ?? 0;
    const src = this.d.source(id);
    if (!src) return;
    const stale = () => this.gen.get(id) !== gen;
    try {
      const a = await this.d.run<SyncAnswer>('sync', { key: id, xml: src.xml, edits: src.edits });
      if (stale()) return;
      const view = toView(id, a, src.edits, this.d.engineName(), this.d.now());
      const before = this.views.get(id);
      if (before && sameEdits(before.edits, src.edits)) view.skillDps = before.skillDps;
      this.views.set(id, view);
      this.errors.delete(id);
      this.d.changed(id);
      // the damage of every skill group takes one calculation each; skip it when newer edits wait
      if (this.waiting.size || this.timers.size) return;
      const dps = finiteMap(await this.d.run('skill_dps', { key: id, xml: src.xml, edits: src.edits }));
      if (stale()) return;
      view.skillDps = dps;
      this.d.persist(id, { at: view.at, stats: view.stats, skillDps: dps, engine: view.engine });
    } catch (err) {
      if (stale()) return;
      const msg =
        err instanceof CalcError
          ? err.message
          : 'Path of Building could not calculate this build. See Logs for details.';
      if (err instanceof CalcError)
        this.d.log.warn(`pob calculation failed: ${err.message}`, err.detail || undefined);
      else this.d.log.error('pob calculation failed', err);
      this.errors.set(id, msg);
    }
  }
}

export const sameEdits = (a: BuildEdits, b: BuildEdits): boolean => JSON.stringify(a) === JSON.stringify(b);
