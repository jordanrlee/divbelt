import type { CraftFile } from './format';

/** A craft in the library with its row id. */
export interface Craft extends CraftFile {
  id: number;
  /** True for a craft that ships with the app. */
  example: boolean;
}

export type SortKey = 'updated' | 'title' | 'rating' | 'steps';

export const SORT_OPTIONS: ReadonlyArray<{ value: SortKey; label: string }> = [
  { value: 'updated', label: 'Recently changed' },
  { value: 'title', label: 'Title' },
  { value: 'rating', label: 'Rating' },
  { value: 'steps', label: 'Fewest steps' },
];

export interface CostLine {
  name: string;
  count: number;
  /** Price of the whole line in divine orbs, or null when no price is known. */
  value: number | null;
}

export interface CostView {
  lines: CostLine[];
  /** Sum of the known lines in divine orbs. */
  total: number;
  /** Material names without a price. */
  missing: string[];
  rates: { exalted: number; chaos: number } | null;
  unit: 'divine' | 'exalted' | 'chaos' | 'auto';
  league: string;
  /** True while prices are still loading; the main side emits "prices" once they arrive. */
  pending: boolean;
  /** Why prices could not load, or null. */
  error: string | null;
}

export interface ImportResult {
  /** The file name, or "Pasted text". */
  source: string;
  ok: boolean;
  title: string | null;
  id: number | null;
  errors: string[];
}

export interface ExportResult {
  ok: boolean;
  path: string | null;
  error: string | null;
}

/** What the replay panel shows: the craft and the current step index. */
export interface ReplayView {
  id: number;
  title: string;
  steps: CraftFile['steps'];
  step: number;
}

/** Suggestions for the editor: game base names and currency and omen names. */
export interface NameLists {
  bases: string[];
  currencies: string[];
}
