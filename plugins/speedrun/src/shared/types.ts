export type TimerState = 'idle' | 'running' | 'paused' | 'finished';

/** What made a split: entering a new zone, the split hotkey, or a level-up. */
export type SplitKind = 'zone' | 'manual' | 'level';

export interface Split {
  name: string;
  areaId: string | null;
  kind: SplitKind;
  /** Run time at the split in milliseconds, pauses excluded. */
  elapsed: number;
  /** Wall time of the split as epoch ms. */
  at: number;
}

export interface ZoneRef {
  name: string;
  areaId: string | null;
}

/** The whole timer state; plain JSON so it survives a restart of the app. */
export interface TimerData {
  state: TimerState;
  startedAt: number | null;
  /** Total paused time before the current pause. */
  pausedMs: number;
  pausedSince: number | null;
  endedAt: number | null;
  everPaused: boolean;
  splits: Split[];
  /** Zones entered during the run, so re-entries do not split. */
  seen: ZoneRef[];
  zone: ZoneRef | null;
}

/** One finished run as history keeps it. */
export interface RunRecord {
  id: string;
  startedAt: number;
  endedAt: number;
  totalMs: number;
  paused: boolean;
  /** The user marked this run as the personal best of its route. */
  marked: boolean;
  route: string;
  splits: Split[];
}

/** A history row without its splits. */
export interface RunSummary {
  id: string;
  startedAt: number;
  endedAt: number;
  totalMs: number;
  paused: boolean;
  marked: boolean;
  route: string;
  splitCount: number;
  /** True when this run is the personal best of its route. */
  pb: boolean;
}

/** What the panel and the page show of the current run. */
export interface LiveState {
  timer: TimerData;
  /** The personal best the current run compares against. */
  reference: RunRecord | null;
}

/** A run with the personal best it compares against. */
export interface RunDetail {
  run: RunRecord;
  reference: RunRecord | null;
}

/** Settings the timer reads. */
export interface SpeedrunSettings {
  autoStart: boolean;
  levelSplits: boolean;
  panelSplits: number;
}

export const DEFAULT_SETTINGS: SpeedrunSettings = { autoStart: false, levelSplits: false, panelSplits: 4 };

/** The first zone of the campaign, where auto-start begins a run. */
export const CAMPAIGN_START: ZoneRef = { name: 'The Riverbank', areaId: 'G1_1' };
