import type { Rect } from '@divbelt/core';
import type { Row, TextLine } from './rows';

export const PLUGIN = 'rune-rewards';
/** The click-through panel with the prices next to the reward rows. */
export const REWARDS_PANEL = 'rewards';
/** The panel that fits the read region over the game. */
export const REGION_PANEL = 'region';

export interface Size {
  width: number;
  height: number;
}

/** Where the default region comes from: the keyboard and mouse UI or the controller UI. */
export type Layout = 'keyboard' | 'controller';
export type LayoutSetting = Layout | 'auto';

export type Mode = 'view' | 'calibrate';

/** Lesser, Greater and Perfect versions of a currency. */
export type Tier = 'lesser' | 'greater' | 'perfect';

/** One reward read from a row: the name, the stack count and the tier. */
export interface ParsedReward {
  /** The row text the reward came from, after clean up. */
  raw: string;
  name: string;
  count: number;
  tier: Tier | null;
  /** True for a taller row with the text in its lower half. */
  highTier: boolean;
  /** False for generic rewards, such as a random unique helmet, that have no single price. */
  priceable: boolean;
}

/** Display units for prices, from the most to the least valuable. */
export type UnitKey =
  'mirror' | 'divine' | 'chaos' | 'exalted' | 'alchemy' | 'regal' | 'transmutation' | 'augmentation';

export interface UnitInfo {
  key: UnitKey;
  label: string;
  /** Item name of the currency, for tooltips. */
  name: string;
  /** Value of one unit in divine orbs. */
  divine: number;
  icon: string | null;
}

export type PriceStatus = 'priced' | 'no-price' | 'unknown';

export interface PricedReward extends ParsedReward {
  /** Index of the scan row the reward sits on. */
  row: number;
  status: PriceStatus;
  /** The price list name that matched, when it differs from the read name. */
  matched: string | null;
  eachDivine: number | null;
  totalDivine: number | null;
  /** The total in a readable unit. */
  display: { amount: string; unit: UnitKey } | null;
  /** 1 for the most valuable reward; priced rewards only. */
  rank: number | null;
  best: boolean;
  icon: string | null;
}

/** A reward row over the game, in game window units. */
export interface RowBox extends Rect {
  text: string;
  highTier: boolean;
}

export type ScanStatus = 'ok' | 'empty' | 'no-game' | 'error';

export interface ScanResult {
  at: number;
  status: ScanStatus;
  /** One sentence for the user when the status is not ok. */
  message: string;
  size: Size;
  /** The region that was read, in game window units. */
  region: Rect;
  source: Layout | 'custom';
  rows: RowBox[];
  rewards: PricedReward[];
  totalDivine: number;
  /** The best reward is worth at least one divine orb. */
  highValue: boolean;
  units: UnitInfo[];
  /** Why prices are missing, or empty. */
  priceNote: string;
}

/** What the read engine saw: the prepared crop and its raw lines. */
export interface DebugData {
  at: number;
  /** PNG data URL of the crop after contrast, at capture size. */
  image: string | null;
  width: number;
  height: number;
  /** Capture pixels per game window unit. */
  scale: number;
  /** Game window height in capture pixels, which sets the row heights. */
  gameHeight: number;
  /** Raw OCR lines with word boxes in crop pixels. */
  lines: TextLine[];
  /** Detected rows in crop pixels. */
  rows: Row[];
}

/** Everything the panels and the page draw. */
export interface RuneView {
  /** Grows with every change, so the newest of two views wins. */
  rev: number;
  size: Size;
  region: Rect;
  /** True when the user fitted the region for this window size. */
  calibrated: boolean;
  mode: Mode;
  hotkey: string | null;
  scanning: boolean;
  scan: ScanResult | null;
}

export interface RuneSettings {
  layout: LayoutSetting;
  contrast: boolean;
  ocrScale: number;
  hideAfter: number;
  showList: boolean;
}

export const DEFAULT_SETTINGS: RuneSettings = {
  layout: 'auto',
  contrast: true,
  ocrScale: 2,
  hideAfter: 30,
  showList: true,
};

/** Recorded OCR output of one reward panel and the rewards it holds, for parser tests. */
export interface OcrFixture {
  name: string;
  /** Game window height in capture pixels. */
  gameHeight: number;
  lines: TextLine[];
  expected: Array<{ name: string; count: number }>;
}

export const LAYOUT_OPTIONS: ReadonlyArray<{ value: LayoutSetting; label: string }> = [
  { value: 'auto', label: 'Try both' },
  { value: 'keyboard', label: 'Keyboard and mouse' },
  { value: 'controller', label: 'Controller' },
];
