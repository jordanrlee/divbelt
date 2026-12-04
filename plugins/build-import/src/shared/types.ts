import type { BuildItem, SlotId } from '@divbelt/build';
import type { CharacterSummary } from '@divbelt/characters';

export type Outcome<T> = { ok: true; value: T } | { ok: false; error: string };

/** One character of the signed-in Path of Exile account. */
export interface GggCharacterRow {
  name: string;
  className: string;
  ascendancy: string;
  level: number;
  league: string;
}

/** The account sign-in and its character list as the UI shows them. */
export interface GggView {
  available: boolean;
  signedIn: boolean;
  account: string | null;
  /** False until the character list has loaded once. */
  loaded: boolean;
  characters: GggCharacterRow[];
  error: string | null;
}

/** The public poe.ninja character list of the saved account tag. */
export interface NinjaView {
  account: string;
  fetchedAt: number | null;
  characters: CharacterSummary[];
  error: string | null;
}

export interface ItemView {
  /** A gear slot, or "jewel1" and on for tree jewels. */
  slot: SlotId | `jewel${number}`;
  label: string;
  rarity: BuildItem['rarity'];
  name: string;
  base: string;
  /** Socketed rune and soul core names. */
  socketed: string[];
  corrupted: boolean;
}

/** One skill: its active gems, the level of the first, and its supports. */
export interface SkillView {
  name: string;
  level: number;
  quality: number;
  supports: string[];
  enabled: boolean;
  /** Set when a passive or an item grants the skill. */
  granted: 'passive' | 'item' | null;
}

/** A key stat the source stored, ready to show. */
export interface StatView {
  key: string;
  label: string;
  value: string;
  /** Set for resistances: capped, under the cap, or below zero. */
  tone: 'good' | 'warn' | 'crit' | null;
}

/** The allocated passives by name, read against the passive tree data. */
export interface PassiveView {
  points: number;
  ascendancyPoints: number;
  keystones: string[];
  notables: string[];
  ascendancyNotables: string[];
  jewelSockets: number;
  /** Allocated ids the tree data does not know. */
  unknown: number;
}

/** The passives of the active build, or why they have no names. */
export interface PassivesState {
  /** Null without an active build or a tree in it. */
  passives: PassiveView | null;
  error: string | null;
}

/** The active build with everything it holds. */
export interface BuildDetail extends BuildView {
  league: string | null;
  flasks: ItemView[];
  jewels: ItemView[];
  skills: SkillView[];
  /** Passives that items allocate, such as an amulet's anointment. */
  anointments: string[];
  stats: StatView[];
  /** Allocated tree nodes, class and ascendancy starts included. */
  allocated: number;
}

/** A build reduced to what the page shows. */
export interface BuildView {
  key: string;
  character: string;
  className: string;
  ascendancy: string;
  level: number;
  source: 'pob' | 'ggg';
  origin: string;
  importedAt: number;
  items: ItemView[];
}

export interface ImportState {
  active: BuildDetail | null;
  history: Array<BuildView & { active: boolean }>;
}
