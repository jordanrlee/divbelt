/** Short texts the route file gives for facts that come from game data. */
export interface RouteLabels {
  town: string;
  waypoint: string;
  boss: string;
  /** Shows the act's area level range; holds "{min}" and "{max}". */
  actLevels: string;
}

export interface RouteFileZone {
  /** The world area id the zone stands for. */
  area: string;
  /** Other world area ids that are the same zone, such as a second version of it. */
  also?: string[];
  steps?: string[];
}

export interface RouteFileAct {
  id: string;
  title: string;
  zones: RouteFileZone[];
}

/** The bundled route file for one language: zone order per act and short step texts. */
export interface RouteFile {
  schema: 1;
  language: string;
  labels: RouteLabels;
  acts: RouteFileAct[];
}

export const EXTRA_KINDS = [
  'spirit',
  'points',
  'resistance',
  'life',
  'buff',
  'gem',
  'ascendancy',
  'secret',
  'loot',
  'unlock',
] as const;
export type ExtraKind = (typeof EXTRA_KINDS)[number];

/** A permanent reward, side boss or secret worth a detour, as the extras file holds it. */
export interface ExtrasFileEntry {
  id: string;
  /** The route zone's primary area id. */
  zone: string;
  kind: ExtraKind;
  reward: string;
  how: string;
  optional: boolean;
  /** Where the fact was checked. */
  sources: string[];
}

/** The bundled extras file for one language. */
export interface ExtrasFile {
  schema: 1;
  language: string;
  gameVersion: string;
  extras: ExtrasFileEntry[];
}

/** An extra as the UI shows it. */
export interface ZoneExtra {
  id: string;
  kind: ExtraKind;
  reward: string;
  how: string;
  optional: boolean;
}

export interface RouteZone {
  /** The primary world area id; progress and user steps key on it. */
  key: string;
  areaIds: string[];
  name: string;
  actId: string;
  areaLevel: number;
  waypoint: boolean;
  town: boolean;
  boss: boolean;
  /** Facts from game data, in the route language. */
  facts: string[];
  /** Steps from the bundled route file. */
  steps: string[];
  /** Extras found in this zone, in file order. */
  extras: ZoneExtra[];
}

export interface RouteAct {
  id: string;
  title: string;
  zones: RouteZone[];
  levels: { min: number; max: number } | null;
  /** The act's level range as text, or null when the act has no zones outside town. */
  levelText: string | null;
}

/** The route as the app uses it: route file order joined with game data. */
export interface Route {
  language: string;
  acts: RouteAct[];
}

export interface CurrentZone {
  name: string;
  areaId: string | null;
  areaLevel: number | null;
  /** The route zone this is, or null outside the campaign. */
  zoneKey: string | null;
  at: number;
}

/** Campaign progress of one character, or of the current run before the character is known. */
export interface ProgressRecord {
  id: string;
  character: string | null;
  characterClass: string | null;
  level: number | null;
  /** Route zone keys in the order of the first visit. */
  visited: string[];
  current: CurrentZone | null;
  /** The last route zone entered; the act and next zone follow it outside the campaign. */
  lastZoneKey: string | null;
  /** Ids of the extras the user marked done. */
  extrasDone: string[];
  startedAt: number;
  updatedAt: number;
}

export interface ProgressBook {
  active: string;
  records: Record<string, ProgressRecord>;
}

export type UserSteps = Record<string, string[]>;

/** What the overlay panel shows. */
export interface PanelView {
  /** Why there is no route, or null when the route is ready. */
  problem: string | null;
  character: { name: string | null; className: string | null; level: number | null };
  zone: {
    name: string;
    inRoute: boolean;
    areaLevel: number | null;
    facts: string[];
    steps: string[];
    userSteps: string[];
    extras: Array<ZoneExtra & { done: boolean }>;
  } | null;
  /** How many levels the area is above the character, when that reaches the warning gap. */
  levelsBelow: number | null;
  next: { name: string; waypoint: boolean; actTitle: string } | null;
  act: { title: string; visited: number; total: number; levelText: string | null } | null;
}

/** What the Campaign page shows. */
export interface PageState {
  problem: string | null;
  route: Route | null;
  records: ProgressRecord[];
  active: string;
  userSteps: UserSteps;
}

export const RUN_ID = 'run';
export const STEP_MAX = 200;
export const STEPS_PER_ZONE = 30;
export const DEFAULT_WARN_GAP = 5;
