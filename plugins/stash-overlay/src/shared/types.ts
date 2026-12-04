import type { Rect } from '@divbelt/core';

export const PLUGIN = 'stash-overlay';
export const PANEL = 'grid';

/** A regular tab is a square grid of cells. */
export type GridTab = 'normal' | 'quad';

/** Tabs with their own slot layout instead of a cell grid. */
export const SPECIAL_TABS = [
  { id: 'currency', label: 'Currency' },
  { id: 'essence', label: 'Essence' },
  { id: 'fragments', label: 'Fragments' },
  { id: 'runes', label: 'Runes' },
  { id: 'soul-cores', label: 'Soul cores' },
  { id: 'idols', label: 'Idols' },
  { id: 'catalysts', label: 'Catalysts' },
  { id: 'delirium', label: 'Delirium' },
  { id: 'expedition', label: 'Expedition' },
  { id: 'ritual', label: 'Ritual' },
  { id: 'abyss', label: 'Abyss' },
  { id: 'kalguuran-runes', label: 'Kalguuran runes' },
  { id: 'ancient-augments', label: 'Ancient augments' },
] as const;

export type SpecialTab = (typeof SPECIAL_TABS)[number]['id'];
export type TabType = GridTab | SpecialTab;

export const TAB_OPTIONS: ReadonlyArray<{ value: TabType; label: string }> = [
  { value: 'normal', label: 'Normal tab' },
  { value: 'quad', label: 'Quad tab' },
  ...SPECIAL_TABS.map((t) => ({ value: t.id, label: `${t.label} tab` })),
];

export const GRID_CELLS: Record<GridTab, number> = { normal: 12, quad: 24 };

export const isGridTab = (t: unknown): t is GridTab => t === 'normal' || t === 'quad';
export const isSpecialTab = (t: unknown): t is SpecialTab => SPECIAL_TABS.some((s) => s.id === t);
export const isTabType = (t: unknown): t is TabType => isGridTab(t) || isSpecialTab(t);
export const tabLabel = (t: TabType): string => TAB_OPTIONS.find((o) => o.value === t)?.label ?? '';

/** A rect in fractions of the tab area, 0 to 1 on both axes. */
export type FracRect = Rect;

export interface Size {
  width: number;
  height: number;
}

/** What the overlay is doing: drawing, calibrating the tab area, or editing special slots. */
export type Mode = 'view' | 'calibrate' | 'slots';

export type Tone = 'accent' | 'good' | 'warn' | 'crit';
export const TONES: readonly Tone[] = ['accent', 'good', 'warn', 'crit'];

/** A cell of a grid tab, 0-based from the top left, optionally spanning w by h cells. */
export interface CellTarget {
  x: number;
  y: number;
  w?: number;
  h?: number;
}

/** A slot of a special tab, 0-based in reading order. */
export interface SlotTarget {
  slot: number;
}

export type Target = CellTarget | SlotTarget;

/** A request to light up cells or slots of one tab type. */
export interface HighlightRequest {
  tab: TabType;
  targets: Target[];
  tone?: Tone;
  /** Who asks; a new request from the same source replaces the old one. */
  source?: string;
  /** How long it shows; 0 keeps it until cleared, absent uses the setting. */
  ttlMs?: number;
}

export type HighlightResult = { ok: true } | { ok: false; error: string };

export interface Highlight {
  source: string;
  tab: TabType;
  targets: Target[];
  tone: Tone;
  expiresAt: number | null;
}

/** Everything the panel and the page draw. */
export interface OverlayView {
  /** Grows with every change, so the newest of two views wins. */
  rev: number;
  size: Size;
  area: Rect;
  /** True when the area for this window size was calibrated by the user. */
  calibrated: boolean;
  tab: TabType;
  /** Slots of the current tab when it is a special tab. */
  slots: FracRect[];
  mode: Mode;
  /** Highlights of the current tab. */
  highlights: Highlight[];
}

export interface StashSettings {
  showLines: boolean;
  lineStrength: number;
  highlightSeconds: number;
  openOnHighlight: boolean;
}

export const DEFAULT_SETTINGS: StashSettings = {
  showLines: true,
  lineStrength: 40,
  highlightSeconds: 30,
  openOnHighlight: true,
};
