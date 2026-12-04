import type { GameImage, MainServices, OcrLine } from '@divbelt/plugin-api';
import { rowText, startsWithValue, type RowReads } from '../shared/scan';
import { crop, cropRatio, prepare, shrink, type Box } from './image';
import { locateRows, overviewFactor, scaleRows } from './locator';

export type ScanServices = Pick<MainServices, 'captureGame' | 'ocr'>;

/** The item tooltip of the Well of Souls, as fractions of the window: header, then the whole tooltip. */
export const ITEM_HEADER = [0.445, 0, 0.5, 0.205] as const;
export const ITEM_TOOLTIP = [0.445, 0, 0.5, 0.455] as const;

/** Enlargement and contrast of each read, tuned for the game font. */
export const READS = {
  sharp: { factor: 4, highContrast: true },
  soft: { factor: 3.2, highContrast: false },
  prefix: { factor: 5, highContrast: true },
  header: { factor: 3, highContrast: true },
  tooltip: { factor: 1.7, highContrast: false },
} as const;

/** The left part of a row that holds its leading value. */
const PREFIX_PART = [0, 0.02, 0.58, 0.96] as const;

export type ScanOutcome =
  | { status: 'no-game' }
  | { status: 'not-found'; rows: number }
  | { status: 'ok'; choices: string[]; itemText: string; rows: Box[] };

const text = (lines: OcrLine[]): string => lines.map((l) => l.text).join('\n');

/** Reads an image after preparing it; the engine gets it at its prepared size. */
async function read(svc: ScanServices, img: GameImage, how: { factor: number; highContrast: boolean }) {
  return text(await svc.ocr(prepare(img, how.factor, how.highContrast), { scale: 1 }));
}

/** Finds the three revealed choice rows, in pixels of the capture. */
export async function findRows(svc: ScanServices, full: GameImage): Promise<Box[]> {
  const factor = overviewFactor(full.width, full.height);
  const overview = shrink(full, factor);
  const lines = await svc.ocr(overview, { scale: 1 });
  return scaleRows(locateRows(overview, lines), factor, full);
}

/** Reads one choice row sharp and soft, and its left part when the sharp read lacks a value. */
export async function readRow(svc: ScanServices, row: GameImage): Promise<RowReads> {
  const sharp = await read(svc, row, READS.sharp);
  const soft = await read(svc, row, READS.soft);
  const prefix = startsWithValue(sharp) ? '' : await read(svc, cropRatio(row, ...PREFIX_PART), READS.prefix);
  return { sharp, soft, prefix };
}

/** One scan: one capture of the game window, the panel rows found, each row and the item tooltip read. */
export async function scanScreen(svc: ScanServices): Promise<ScanOutcome> {
  const full = await svc.captureGame();
  if (!full) return { status: 'no-game' };
  const rows = await findRows(svc, full);
  if (rows.length !== 3) return { status: 'not-found', rows: rows.length };
  const choices: string[] = [];
  for (const r of rows) choices.push(rowText(await readRow(svc, crop(full, r))));
  const header = await read(svc, cropRatio(full, ...ITEM_HEADER), READS.header);
  const tooltip = await read(svc, cropRatio(full, ...ITEM_TOOLTIP), READS.tooltip);
  return { status: 'ok', choices, itemText: [header, tooltip].filter((t) => t.trim()).join('\n'), rows };
}
