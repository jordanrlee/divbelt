import type { KvStore } from '@divbelt/storage';
import { cleanRecord, startBook } from '../shared/progress';
import {
  RUN_ID,
  STEP_MAX,
  STEPS_PER_ZONE,
  type ProgressBook,
  type ProgressRecord,
  type UserSteps,
} from '../shared/types';

const BOOK_KEY = 'book';
const STEPS_KEY = 'userSteps';

/** Cleans a list of step lines: trimmed, no blanks, capped in length and count. */
export const cleanSteps = (lines: unknown): string[] =>
  (Array.isArray(lines) ? lines : [])
    .filter((l): l is string => typeof l === 'string')
    .map((l) => l.replace(/\s+/g, ' ').trim().slice(0, STEP_MAX))
    .filter(Boolean)
    .slice(0, STEPS_PER_ZONE);

/** Campaign progress and user steps in the plugin's key/value store; backups and tool reset cover them. */
export class CampaignStore {
  constructor(private readonly kv: KvStore) {}

  /** Reads the book; a fresh session always starts on an empty current run. */
  open(now: number): ProgressBook {
    const raw = this.kv.get<unknown>(BOOK_KEY, null) as { records?: unknown } | null;
    const kept: Record<string, ProgressRecord> = {};
    if (raw && typeof raw.records === 'object' && raw.records !== null)
      for (const r of Object.values(raw.records)) {
        const rec = cleanRecord(r);
        if (rec && rec.id !== RUN_ID) kept[rec.id] = rec;
      }
    const book = startBook(now, kept);
    this.save(book);
    return book;
  }

  save(book: ProgressBook): void {
    this.kv.set(BOOK_KEY, book);
  }

  steps(): UserSteps {
    const raw = this.kv.get<unknown>(STEPS_KEY, {});
    const out: UserSteps = {};
    if (raw && typeof raw === 'object' && !Array.isArray(raw))
      for (const [k, v] of Object.entries(raw)) {
        const lines = cleanSteps(v);
        if (lines.length) out[k] = lines;
      }
    return out;
  }

  setSteps(zoneKey: string, lines: unknown): string[] {
    const all = this.steps();
    const clean = cleanSteps(lines);
    if (clean.length) all[zoneKey] = clean;
    else delete all[zoneKey];
    this.kv.set(STEPS_KEY, all);
    return clean;
  }
}
