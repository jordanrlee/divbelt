import type { Stroke } from './model';

/** A board as the picker and the app page list it. */
export interface BoardSummary {
  id: string;
  name: string;
  strokeCount: number;
  createdAt: number;
  updatedAt: number;
}

/** A board with its strokes. */
export interface Board extends BoardSummary {
  strokes: Stroke[];
}

/** Longest board name the UI accepts. */
export const NAME_MAX = 60;
