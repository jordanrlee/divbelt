import type { Rect } from '@divbelt/core';
import type { GameImage, OcrLine } from '@divbelt/plugin-api';
import { crop, stretchContrast, type Bgra } from '../shared/image';
import { buildUnits, priceRewards, type PriceSource } from '../shared/pricing';
import { readLines } from '../shared/read';
import { clampRegion, defaultRegion, toPixels } from '../shared/region';
import type { Row, TextLine } from '../shared/rows';
import type { Layout, LayoutSetting, ParsedReward, ScanResult, Size, UnitInfo } from '../shared/types';

/** What a scan needs from the host; tests pass fakes. */
export interface ScanDeps {
  capture(): Promise<GameImage | null>;
  ocr(img: GameImage, opts: { scale: number }): Promise<OcrLine[]>;
  /** The price list; throws when prices are not available. */
  prices(): Promise<PriceSource>;
  /** Item names from game data, to fix single misread letters. */
  names(): Promise<string[]>;
  /** An item icon as a data URL from a URL or a game art path. */
  icon(path: string): Promise<string | null>;
}

export interface ScanOptions {
  /** The region the user fitted for a window size, or null for the default. */
  saved: (size: Size) => Rect | null;
  layout: LayoutSetting;
  contrast: boolean;
  ocrScale: number;
}

export interface Attempt {
  region: Rect;
  source: Layout | 'custom';
}

/** The regions to try in order: the fitted region, else the default of each game UI the setting allows. */
export function attempts(size: Size, opts: Pick<ScanOptions, 'saved' | 'layout'>): Attempt[] {
  const saved = opts.saved(size);
  if (saved) return [{ region: clampRegion(saved, size), source: 'custom' }];
  const layouts: Layout[] = opts.layout === 'auto' ? ['keyboard', 'controller'] : [opts.layout];
  return layouts.map((l) => ({ region: defaultRegion(size, l), source: l }));
}

export interface Reading {
  attempt: Attempt;
  /** The read crop in capture pixels. */
  pixels: Rect;
  image: Bgra;
  lines: TextLine[];
  rows: Row[];
  rewards: Array<ParsedReward & { row: number }>;
}

/** Crops one region, prepares it and reads its rows and rewards. */
export async function readRegion(
  img: GameImage,
  attempt: Attempt,
  opts: Pick<ScanOptions, 'contrast' | 'ocrScale'>,
  ocr: ScanDeps['ocr'],
): Promise<Reading> {
  const pixels = toPixels(attempt.region, img.scale, img);
  const cut = crop(img, pixels);
  const image = opts.contrast ? stretchContrast(cut) : cut;
  const lines =
    image.width && image.height ? await ocr({ ...image, scale: img.scale }, { scale: opts.ocrScale }) : [];
  const { rows, rewards } = readLines(lines, img.height);
  return { attempt, pixels, image, lines, rows, rewards };
}

export interface ScanOutcome {
  result: ScanResult;
  reading: Reading | null;
  /** Capture pixels per game window unit and the game height in capture pixels. */
  scale: number;
  gameHeight: number;
}

const iconOf = (deps: ScanDeps, path: string | null): Promise<string | null> =>
  path ? deps.icon(path).catch(() => null) : Promise.resolve(null);

const empty = (at: number, size: Size, region: Rect, status: ScanResult['status'], message: string) => ({
  at,
  status,
  message,
  size,
  region,
  source: 'custom' as const,
  rows: [],
  rewards: [],
  totalDivine: 0,
  highValue: false,
  units: [],
  priceNote: '',
});

/** One scan: a single capture, then each region in turn until one holds rewards, then prices. */
export async function scan(deps: ScanDeps, size: Size, opts: ScanOptions, now: number): Promise<ScanOutcome> {
  const fallback = attempts(size, opts)[0]!.region;
  const img = await deps.capture();
  if (!img || !img.width || !img.height)
    return {
      result: empty(now, size, fallback, 'no-game', 'The game window was not found.'),
      reading: null,
      scale: 1,
      gameHeight: 0,
    };
  const shot: Size = { width: Math.round(img.width / img.scale), height: Math.round(img.height / img.scale) };
  let reading: Reading | null = null;
  for (const a of attempts(shot, opts)) {
    const r = await readRegion(img, a, opts, deps.ocr);
    if (!reading || (reading.rewards.length === 0 && r.rewards.length > 0)) reading = r;
    if (r.rewards.length > 0) break;
  }
  const read = reading!;
  const base = { at: now, size: shot, region: read.attempt.region, source: read.attempt.source };
  const k = img.scale;
  const rows = read.rows.map((r) => ({
    x: read.pixels.x / k,
    y: (read.pixels.y + r.y) / k,
    width: read.pixels.width / k,
    height: r.height / k,
    text: r.text,
    highTier: r.highTier,
  }));
  const outcome = (result: ScanResult): ScanOutcome => ({
    result,
    reading: read,
    scale: k,
    gameHeight: img.height,
  });
  if (read.rewards.length === 0) {
    const message =
      read.lines.length === 0
        ? 'No text found. Open the reward panel, or fit the region on the Rune rewards page.'
        : 'No rewards found in the text. Fit the region on the Rune rewards page.';
    return outcome({ ...empty(now, shot, base.region, 'empty', message), ...base, rows });
  }

  let source: PriceSource | null = null;
  let priceNote = '';
  try {
    source = await deps.prices();
  } catch (e) {
    priceNote = `Prices are not available: ${e instanceof Error ? e.message : String(e)}`;
  }
  const names = await deps.names().catch(() => [] as string[]);
  const known = [...new Set([...(source?.items.map((i) => i.name) ?? []), ...names])];
  const priced = priceRewards(read.rewards, source, known);
  const units: UnitInfo[] = source ? buildUnits(source) : [];
  const [rewardIcons, unitIcons] = await Promise.all([
    Promise.all(priced.rewards.map((r) => iconOf(deps, r.icon))),
    Promise.all(units.map((u) => iconOf(deps, u.icon))),
  ]);
  return outcome({
    ...base,
    status: 'ok',
    message: '',
    rows,
    rewards: priced.rewards.map((r, i) => ({ ...r, icon: rewardIcons[i] ?? null })),
    totalDivine: priced.totalDivine,
    highValue: priced.highValue,
    units: units.map((u, i) => ({ ...u, icon: unitIcons[i] ?? null })),
    priceNote,
  });
}
