import type { LogEvent } from './parse';

export type ZoneKind = 'town' | 'hideout' | 'map-device' | 'area';

export interface Zone {
  name: string;
  areaId: string | null;
  areaLevel: number | null;
  kind: ZoneKind;
  at: number;
}

export interface ZoneTrackerOptions {
  includeHideouts?: boolean;
  now?: () => number;
}

const IGNORED = new Set(['(null)', '(unknown)']);
const ACT_TITLE = /^(Act\s+\d+|Interlude)$/i;

export function zoneKind(name: string, areaId: string | null): ZoneKind {
  if (areaId && /(^|_)town$/i.test(areaId)) return 'town';
  if (/hideout/i.test(areaId ?? '') || /\bHideout$/i.test(name)) return 'hideout';
  if (name.toLowerCase() === 'atlas') return 'map-device';
  return 'area';
}

/** Turns parsed log events into zone changes; a scene name pairs with the area generated just before it. */
export class ZoneTracker {
  private pending: { areaId: string; areaLevel: number | null } | null = null;
  current: Zone | null = null;
  characterLevel: { character: string; characterClass: string; level: number } | null = null;

  constructor(private readonly opts: ZoneTrackerOptions = {}) {}

  /** Returns the new zone when this event enters one, else null. */
  push(ev: LogEvent): Zone | null {
    if (ev.type === 'generating') {
      this.pending = { areaId: ev.areaId, areaLevel: ev.areaLevel };
      return null;
    }
    if (ev.type === 'level-up') {
      this.characterLevel = { character: ev.character, characterClass: ev.characterClass, level: ev.level };
      return null;
    }
    const name = ev.name.trim();
    if (!name || IGNORED.has(name.toLowerCase()) || ACT_TITLE.test(name)) return null;
    const pending = this.pending;
    this.pending = null;
    const kind = zoneKind(name, pending?.areaId ?? null);
    if (!this.opts.includeHideouts && (kind === 'hideout' || kind === 'map-device')) return null;
    if (!pending && this.current && this.current.name.toLowerCase() === name.toLowerCase()) return null;
    const zone: Zone = {
      name,
      areaId: pending?.areaId ?? null,
      areaLevel: pending?.areaLevel ?? null,
      kind,
      at: ev.at ?? (this.opts.now ?? Date.now)(),
    };
    this.current = zone;
    return zone;
  }

  reset(): void {
    this.pending = null;
    this.current = null;
  }
}
