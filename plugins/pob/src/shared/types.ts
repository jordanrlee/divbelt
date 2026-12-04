import type { BuildSnapshot } from '@divbelt/build';

/** A saved build as the list shows it. */
export interface BuildSummary {
  id: string;
  name: string;
  /** Where the build came from: a link, or "Pasted code". */
  origin: string;
  importedAt: number;
  className: string;
  ascendancy: string;
  level: number;
}

/** Stats Path of Building calculated on this computer for a saved build. */
export interface CalcResult {
  at: number;
  stats: Record<string, number>;
  /** Best DPS of each enabled skill group, by its label. */
  skillDps: Record<string, number>;
  engine: string;
}

/** A saved build with everything the page shows. */
export interface SavedBuild extends BuildSummary {
  build: BuildSnapshot;
  calc: CalcResult | null;
}

/** Where the local Path of Building engine is: found, being prepared, running or failed. */
export type EnginePhase = 'missing' | 'detected' | 'preparing' | 'starting' | 'ready' | 'error';

export interface EngineStatus {
  phase: EnginePhase;
  /** The Path of Building folder in use; empty when none was found. */
  pobPath: string;
  /** The installed Path of Building version, such as "0.23.1"; empty when unknown. */
  version: string;
  /** One plain sentence about the phase; the reason when it failed. */
  message: string;
}

export interface PobState {
  builds: BuildSummary[];
  /** The saved build that is the active build of every tool; null when it is none of them. */
  activeId: string | null;
  engine: EngineStatus;
  /** True once the user set up local calculation. */
  enabled: boolean;
  /** True when every change recalculates at once. */
  auto: boolean;
  /** Saved builds with a recalculation running now. */
  running: string[];
}

/** A config value as Path of Building keeps it; null puts the build's own value back. */
export type ConfigValue = boolean | number | string | null;

/** Changes to gems, skill groups, passives and items; Path of Building replays them in order on the imported build. */
export const CHANGE_OPS = [
  'set_gem',
  'remove_gem',
  'add_group',
  'remove_group',
  'set_group',
  'allocate',
  'deallocate',
  'equip',
  'unequip',
] as const;

export type ChangeOp = (typeof CHANGE_OPS)[number];

export interface BuildChange {
  /** Increases per build; Path of Building compares the id list to know when to replay. */
  id: number;
  op: ChangeOp;
  args: Record<string, unknown>;
  /** What the change does, for the page, such as "Allocate Heavy Buffer". */
  label: string;
}

/** Changes the user made in the app to a saved build; absent fields keep the build's own value. */
export interface BuildEdits {
  /** The main skill group, 1-based as in Path of Building. */
  mainGroup?: number;
  /** The active skill inside the main group, 1-based. */
  mainSkill?: number;
  level?: number;
  config?: Record<string, ConfigValue>;
  changes?: BuildChange[];
}

/** A skill group as Path of Building sees it. */
export interface LiveSkillGroup {
  index: number;
  label: string;
  enabled: boolean;
  /** Active skills of the group, such as a skill and the skills it grants. */
  skills: string[];
}

/** One config option Path of Building shows for this build. */
export interface LiveConfig {
  var: string;
  label: string;
  section: string;
  kind: 'check' | 'number' | 'list';
  value: ConfigValue;
  options?: Array<{ value: string | number; label: string }>;
}

/** What Path of Building calculated for a saved build with its edits. */
export interface LiveView {
  id: string;
  /** Stats with the edits. */
  stats: Record<string, number>;
  /** Stats of the build as imported, for the change each edit makes. */
  base: Record<string, number>;
  skillDps: Record<string, number>;
  groups: LiveSkillGroup[];
  mainGroup: number;
  mainSkill: number;
  level: number;
  config: LiveConfig[];
  edits: BuildEdits;
  /** Changes Path of Building could not replay, such as a gem the build no longer has. */
  changeErrors: Array<{ id: number; error: string }>;
  engine: string;
  at: number;
}

/** The live state of one saved build for the page. */
export interface LiveState {
  view: LiveView | null;
  edits: BuildEdits;
  /** True while Path of Building works on this build. */
  running: boolean;
  /** The last failure, as one sentence; null when the last run worked. */
  error: string | null;
}

/** The answer of an action, as one plain sentence. */
export interface ActionResult {
  ok: boolean;
  message: string;
  /** The saved build the action made or touched. */
  id?: string;
}

/** The active build of every tool, for the overlay panel. */
export interface ActiveView {
  name: string;
  build: BuildSnapshot;
  /** True when the build is one of the saved builds. */
  saved: boolean;
}

export interface PobSettings {
  /** A Path of Building PoE2 folder; empty finds the installed one. */
  pobPath: string;
  /** Recalculate on every change; off waits for the recalculate button. */
  auto: boolean;
  /** Seconds a recalculation may take before it stops. */
  timeout: number;
}

export const DEFAULT_SETTINGS: PobSettings = { pobPath: '', auto: true, timeout: 60 };
