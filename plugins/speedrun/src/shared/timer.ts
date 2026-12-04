import type { Split, TimerData, ZoneRef } from './types';

export type Clock = () => number;

/** A zone entry as the zone tracker reports it. */
export interface ZoneEntry {
  name: string;
  areaId?: string | null;
  at?: number;
}

/** Two zones match by area id when both have one, else by name. */
export function sameZone(a: ZoneRef, b: ZoneRef): boolean {
  if (a.areaId && b.areaId) return a.areaId === b.areaId;
  return a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
}

export const emptyTimer = (zone: ZoneRef | null = null): TimerData => ({
  state: 'idle',
  startedAt: null,
  pausedMs: 0,
  pausedSince: null,
  endedAt: null,
  everPaused: false,
  splits: [],
  seen: [],
  zone,
});

/** Run time in milliseconds at the given wall time, pauses excluded. */
export function elapsedAt(t: TimerData, now: number): number {
  if (t.startedAt === null) return 0;
  const end = t.state === 'paused' ? t.pausedSince : t.state === 'finished' ? t.endedAt : now;
  return Math.max(0, (end ?? now) - t.startedAt - t.pausedMs);
}

const isZoneRef = (z: unknown): z is ZoneRef => {
  const r = z as Partial<ZoneRef> | null;
  return !!r && typeof r.name === 'string' && (r.areaId === null || typeof r.areaId === 'string');
};

const isSplit = (s: unknown): s is Split => {
  const r = s as Partial<Split> | null;
  if (!r || !isZoneRef(s)) return false;
  return (
    (r.kind === 'zone' || r.kind === 'manual' || r.kind === 'level') &&
    typeof r.elapsed === 'number' &&
    typeof r.at === 'number'
  );
};

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Reads stored timer data back; anything broken reads as an idle timer. */
export function parseTimer(raw: unknown): TimerData {
  const r = raw as Partial<TimerData> | null;
  if (!r || typeof r !== 'object') return emptyTimer();
  const state = r.state;
  if (state !== 'idle' && state !== 'running' && state !== 'paused' && state !== 'finished')
    return emptyTimer();
  const zone = isZoneRef(r.zone) ? r.zone : null;
  const startedAt = num(r.startedAt);
  if (state !== 'idle' && startedAt === null) return emptyTimer(zone);
  const pausedSince = num(r.pausedSince);
  const endedAt = num(r.endedAt);
  if (state === 'paused' && pausedSince === null) return emptyTimer(zone);
  if (state === 'finished' && endedAt === null) return emptyTimer(zone);
  return {
    state,
    startedAt,
    pausedMs: Math.max(0, num(r.pausedMs) ?? 0),
    pausedSince: state === 'paused' ? pausedSince : null,
    endedAt: state === 'finished' ? endedAt : null,
    everPaused: r.everPaused === true,
    splits: Array.isArray(r.splits) ? r.splits.filter(isSplit) : [],
    seen: Array.isArray(r.seen) ? r.seen.filter(isZoneRef) : [],
    zone,
  };
}

/** The run timer: start, pause, resume, split, stop and reset, with splits on the first entry of each zone. */
export class SpeedrunTimer {
  private t: TimerData;

  constructor(
    private readonly now: Clock = Date.now,
    data?: TimerData,
  ) {
    this.t = data ? structuredClone(data) : emptyTimer();
  }

  get data(): TimerData {
    return structuredClone(this.t);
  }

  get state() {
    return this.t.state;
  }

  get splits(): readonly Split[] {
    return this.t.splits;
  }

  elapsed(at = this.now()): number {
    return elapsedAt(this.t, at);
  }

  /** Starts a new run; the current zone counts as entered, so it never splits. */
  start(at = this.now()): boolean {
    if (this.t.state === 'running' || this.t.state === 'paused') return false;
    this.t = { ...emptyTimer(this.t.zone), state: 'running', startedAt: at };
    if (this.t.zone) this.t.seen.push({ ...this.t.zone });
    return true;
  }

  pause(at = this.now()): boolean {
    if (this.t.state !== 'running') return false;
    this.t.state = 'paused';
    this.t.pausedSince = Math.max(at, this.lastWall());
    this.t.everPaused = true;
    return true;
  }

  resume(at = this.now()): boolean {
    if (this.t.state !== 'paused' || this.t.pausedSince === null) return false;
    this.t.pausedMs += Math.max(0, at - this.t.pausedSince);
    this.t.pausedSince = null;
    this.t.state = 'running';
    return true;
  }

  /** Starts, pauses or resumes, whichever fits the state. */
  toggle(at = this.now()): boolean {
    if (this.t.state === 'running') return this.pause(at);
    if (this.t.state === 'paused') return this.resume(at);
    return this.start(at);
  }

  /** Adds a manual split named by its number; only while running. */
  split(at = this.now()): Split | null {
    if (this.t.state !== 'running') return null;
    const n = this.t.splits.filter((s) => s.kind === 'manual').length + 1;
    return this.push({ name: `Split ${n}`, areaId: null, kind: 'manual' }, at);
  }

  /** Tracks the zone; the first entry of a zone during a running run records a split. */
  enterZone(z: ZoneEntry): Split | null {
    const ref: ZoneRef = { name: z.name.trim(), areaId: z.areaId ?? null };
    if (!ref.name) return null;
    this.t.zone = ref;
    if (this.t.state !== 'running' && this.t.state !== 'paused') return null;
    if (this.t.seen.some((s) => sameZone(s, ref))) return null;
    this.t.seen.push({ ...ref });
    if (this.t.state === 'paused') return null;
    return this.push({ ...ref, kind: 'zone' }, z.at ?? this.now());
  }

  /** Records a level-up split the first time a level is reached. */
  levelUp(level: number, at = this.now()): Split | null {
    if (this.t.state !== 'running' || !Number.isInteger(level) || level < 1) return null;
    const name = `Level ${level}`;
    if (this.t.splits.some((s) => s.kind === 'level' && s.name === name)) return null;
    return this.push({ name, areaId: null, kind: 'level' }, at);
  }

  /** Ends the run; the time stops at the pause when it is paused. */
  stop(at = this.now()): boolean {
    if (this.t.state === 'paused') {
      this.t.endedAt = this.t.pausedSince;
      this.t.pausedSince = null;
    } else if (this.t.state === 'running') {
      this.t.endedAt = Math.max(at, this.lastWall());
    } else return false;
    this.t.state = 'finished';
    return true;
  }

  /** Drops the current run and goes back to idle; the current zone stays known. */
  reset(): boolean {
    if (this.t.state === 'idle') return false;
    this.t = emptyTimer(this.t.zone);
    return true;
  }

  private lastWall(): number {
    return this.t.splits.at(-1)?.at ?? this.t.startedAt ?? 0;
  }

  private push(ref: ZoneRef & { kind: Split['kind'] }, at: number): Split {
    // a split never goes back in time, even when a log stamp trails the clock
    const wall = Math.max(at, this.lastWall());
    const prev = this.t.splits.at(-1)?.elapsed ?? 0;
    const split: Split = { ...ref, elapsed: Math.max(prev, this.elapsed(wall)), at: wall };
    this.t.splits.push(split);
    return split;
  }
}
