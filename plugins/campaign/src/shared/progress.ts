import type { ZoneIndex } from './route';
import { RUN_ID, type ProgressBook, type ProgressRecord } from './types';

export interface ZoneEvent {
  name: string;
  areaId?: string;
  areaLevel?: number;
  at: number;
}

export interface LevelEvent {
  character: string;
  characterClass: string;
  level: number;
  at: number;
}

export const characterId = (name: string): string => `char:${name}`;

export const newRecord = (id: string, now: number, character: string | null = null): ProgressRecord => ({
  id,
  character,
  characterClass: null,
  level: null,
  visited: [],
  current: null,
  lastZoneKey: null,
  extrasDone: [],
  startedAt: now,
  updatedAt: now,
});

const union = (a: readonly string[], b: readonly string[]): string[] => [
  ...a,
  ...b.filter((k) => !a.includes(k)),
];

/** Marks an extra done or not done on a record. */
export function setExtraDone(
  book: ProgressBook,
  id: string,
  extraId: string,
  done: boolean,
  now: number,
): ProgressBook {
  const rec = book.records[id];
  if (!rec || rec.extrasDone.includes(extraId) === done) return book;
  const extrasDone = done ? [...rec.extrasDone, extraId] : rec.extrasDone.filter((k) => k !== extraId);
  return { ...book, records: { ...book.records, [id]: { ...rec, extrasDone, updatedAt: now } } };
}

/** A book with an empty current run as the active record and the given character records kept. */
export function startBook(now: number, kept: Record<string, ProgressRecord> = {}): ProgressBook {
  const records = { ...kept, [RUN_ID]: newRecord(RUN_ID, now) };
  return { active: RUN_ID, records };
}

/** Puts a zone change on the active record; route zones count as visited. */
export function applyZone(book: ProgressBook, index: ZoneIndex, ev: ZoneEvent): ProgressBook {
  const rec = book.records[book.active] ?? newRecord(book.active, ev.at);
  const zone = index.find(ev.areaId, ev.name);
  const visited = zone && !rec.visited.includes(zone.key) ? [...rec.visited, zone.key] : rec.visited;
  const next: ProgressRecord = {
    ...rec,
    visited,
    current: {
      name: ev.name,
      areaId: ev.areaId ?? null,
      areaLevel: ev.areaLevel ?? zone?.areaLevel ?? null,
      zoneKey: zone?.key ?? null,
      at: ev.at,
    },
    lastZoneKey: zone?.key ?? rec.lastZoneKey,
    updatedAt: ev.at,
  };
  return { ...book, records: { ...book.records, [rec.id]: next } };
}

/**
 * Puts a level-up on the record of that character; the current run joins the first character seen,
 * and a new name starts a fresh record.
 */
export function applyLevel(book: ProgressBook, ev: LevelEvent): ProgressBook {
  const id = characterId(ev.character);
  const active = book.records[book.active] ?? null;
  const records = { ...book.records };
  let rec = records[id] ?? null;

  if (book.active === RUN_ID && active) {
    const base = rec ?? newRecord(id, active.startedAt, ev.character);
    rec = {
      ...base,
      visited: union(base.visited, active.visited),
      extrasDone: union(base.extrasDone, active.extrasDone),
      current: active.current ?? base.current,
      lastZoneKey: active.lastZoneKey ?? base.lastZoneKey,
    };
    records[RUN_ID] = newRecord(RUN_ID, ev.at);
  } else if (book.active !== id) {
    rec = { ...(rec ?? newRecord(id, ev.at, ev.character)), current: active?.current ?? null };
  }
  rec ??= newRecord(id, ev.at, ev.character);
  records[id] = {
    ...rec,
    character: ev.character,
    characterClass: ev.characterClass,
    level: ev.level,
    updatedAt: ev.at,
  };
  return { active: id, records };
}

/** Clears the visited zones and done extras of a record; the zone the character stands in stays visited. */
export function resetRecord(book: ProgressBook, id: string, now: number): ProgressBook {
  const rec = book.records[id];
  if (!rec) return book;
  const here = rec.current?.zoneKey ?? null;
  const fresh: ProgressRecord = {
    ...rec,
    visited: here ? [here] : [],
    lastZoneKey: here,
    extrasDone: [],
    startedAt: now,
    updatedAt: now,
  };
  return { ...book, records: { ...book.records, [id]: fresh } };
}

const isText = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const orNull = <T>(v: unknown, ok: (v: unknown) => v is T): T | null => (ok(v) ? v : null);

/** Reads a stored record and drops it when its shape is wrong. */
export function cleanRecord(raw: unknown): ProgressRecord | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r !== 'object' || !isText(r.id) || !Array.isArray(r.visited)) return null;
  const c = r.current as Record<string, unknown> | null | undefined;
  const current =
    c && typeof c === 'object' && isText(c.name) && isNum(c.at)
      ? {
          name: c.name,
          areaId: orNull(c.areaId, isText),
          areaLevel: orNull(c.areaLevel, isNum),
          zoneKey: orNull(c.zoneKey, isText),
          at: c.at,
        }
      : null;
  return {
    id: r.id,
    character: orNull(r.character, isText),
    characterClass: orNull(r.characterClass, isText),
    level: orNull(r.level, isNum),
    visited: r.visited.filter(isText),
    current,
    lastZoneKey: orNull(r.lastZoneKey, isText),
    extrasDone: Array.isArray(r.extrasDone) ? r.extrasDone.filter(isText) : [],
    startedAt: isNum(r.startedAt) ? r.startedAt : 0,
    updatedAt: isNum(r.updatedAt) ? r.updatedAt : 0,
  };
}
