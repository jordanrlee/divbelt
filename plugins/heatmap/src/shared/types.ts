import type { ClassPick, NinjaLeague } from './url';

export type Outcome<T> = { ok: true; value: T } | { ok: false; error: string };

/** The remembered picks; an empty league means the league of the app settings. */
export interface HeatmapPicks extends ClassPick {
  league: string;
}

export interface HeatmapState {
  picks: HeatmapPicks;
  /** The league picked in the app settings. */
  appLeague: string;
  /** The build leagues poe.ninja lists; empty when it could not be reached. */
  leagues: NinjaLeague[];
  /** The class of the active build; null when there is none or its class is unknown. */
  active: (ClassPick & { character: string; level: number }) | null;
}

export const DEFAULT_PICKS: HeatmapPicks = { className: 'Warrior', ascendancy: '', league: '' };
