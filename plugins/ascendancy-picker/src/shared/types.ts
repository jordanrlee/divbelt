import type { CharacterSummary } from '@divbelt/characters';

export type Outcome<T> = { ok: true; value: T } | { ok: false; error: string };

/** The account's characters as the UI shows them, with the app league and the last error. */
export interface CharacterState {
  account: string;
  league: string;
  fetchedAt: number | null;
  characters: CharacterSummary[];
  error: string | null;
}
