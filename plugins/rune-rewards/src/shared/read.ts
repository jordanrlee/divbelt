import { parseRow } from './parser';
import { rowHeights } from './region';
import { detectRows, type Row, type TextLine } from './rows';
import type { ParsedReward } from './types';

/** Rows and rewards from the OCR lines of one crop, for a game window `gameHeight` pixels tall. */
export function readLines(
  lines: TextLine[],
  gameHeight: number,
): { rows: Row[]; rewards: Array<ParsedReward & { row: number }> } {
  const rows = detectRows(lines, rowHeights(gameHeight));
  const rewards = rows.flatMap((r, i) => parseRow(r.text, r.highTier).map((p) => ({ ...p, row: i })));
  return { rows, rewards };
}
