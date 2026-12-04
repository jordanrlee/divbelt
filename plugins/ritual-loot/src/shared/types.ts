import type { CurrencyUnit } from '@divbelt/economy';
import type { AnchorEstimate } from './anchor';
import type { Category } from './candidates';
import type { GridCheck } from './cells';
import type { Box } from './image';

export const PLUGIN = 'ritual-loot';
export const RESULTS = 'results';
export const HIGHLIGHTS = 'highlights';

export interface RitualSettings {
  /** Items worth at least this many exalted orbs light up. */
  threshold: number;
  highlights: boolean;
  showUncertain: boolean;
  /** Draws the detected grid and the item footprints over the game. */
  debugOverlay: boolean;
}

export const DEFAULT_SETTINGS: RitualSettings = {
  threshold: 50,
  highlights: true,
  showUncertain: true,
  debugOverlay: false,
};

/** Divine-tier items are worth a divine orb or more; valuable ones clear the threshold. */
export type Tier = 'divine' | 'valuable';

export interface FoundCells {
  col: number;
  row: number;
  w: number;
  h: number;
}

/** One found reward as the UI shows it. */
export interface ResultItem {
  key: string;
  name: string;
  category: Category;
  icon: string;
  /** Price in divine orbs; null when unpriced. */
  value: number | null;
  confidence: number;
  confident: boolean;
  alternatives: string[];
  cells: FoundCells;
  /** Where the item sits, in game window units. */
  box: Box;
  tier: Tier | null;
}

export interface ScanTimings {
  capture: number;
  catalogue: number;
  detect: number;
  identify: number;
  total: number;
}

export interface DebugInfo {
  /** The captured game image in pixels and its pixels per window unit. */
  game: { width: number; height: number; scale: number };
  /** The grid estimate in game window units and in capture pixels. */
  grid: Box;
  gridPx: Box;
  check: GridCheck;
  anchor: AnchorEstimate;
  regions: number;
  timings: ScanTimings;
}

export type ScanState = 'idle' | 'working' | 'done' | 'error';

export interface ScanView {
  rev: number;
  state: ScanState;
  /** A plain sentence about the current step or the outcome. */
  message: string | null;
  progress: { done: number; total: number } | null;
  items: ResultItem[];
  rates: { exalted: number; chaos: number } | null;
  unit: CurrencyUnit | 'auto';
  scannedAt: number | null;
  debug: DebugInfo | null;
  catalogue: { ready: number; failed: number };
  settings: RitualSettings;
}

/** The last grid capture as an image data URL, for the debug picture. */
export interface CaptureImage {
  width: number;
  height: number;
  url: string;
}
