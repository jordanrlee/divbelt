import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ScanView } from '../src/shared/types';

/** One real screenshot of the game window, and what a scan of it must show. */
export interface ScreenCase {
  /** PNG or JPEG file name in test/screens, cropped to the game window client area. */
  file: string;
  /** Settings to apply before the scan, such as { bone: 'ancient' }. */
  settings?: Record<string, unknown>;
  /** A screen without the revealed choices: the scan must say it found none. */
  notFound?: true;
  expect: {
    /** The item type line, such as "Body Armour". */
    item?: string;
    itemLevel?: number;
    /** Mod text of each choice as the tool shows it, top to bottom; null for a choice it must not match. */
    choices: Array<string | null>;
    /** Tier number of each choice, when known. */
    tiers?: Array<number | null>;
  };
}

export const SCREENS_DIR = join(dirname(fileURLToPath(import.meta.url)), 'screens');

/** The screenshot cases with the absolute path of each PNG; e2e points DIVBELT_FAKE_SCREEN at it. */
export function screenCases(): Array<ScreenCase & { path: string }> {
  const list = JSON.parse(readFileSync(join(SCREENS_DIR, 'cases.json'), 'utf8')) as ScreenCase[];
  return list.map((c) => ({ ...c, path: join(SCREENS_DIR, c.file) }));
}

/** What a scan view gets wrong against a case; empty when it matches. */
export function viewProblems(view: ScanView, c: ScreenCase): string[] {
  const out: string[] = [];
  if (c.notFound) return view.status === 'not-found' ? [] : [`status is ${view.status}, expected not-found`];
  if (view.status !== 'ok') return [`status is ${view.status}: ${view.message}`];
  if (c.expect.item !== undefined && view.itemLabel !== c.expect.item)
    out.push(`item is ${view.itemLabel}, expected ${c.expect.item}`);
  if (c.expect.itemLevel !== undefined && view.item?.itemLevel !== c.expect.itemLevel)
    out.push(`item level is ${view.item?.itemLevel}, expected ${c.expect.itemLevel}`);
  c.expect.choices.forEach((want, i) => {
    const got = view.choices[i];
    const text = got?.matched ? got.text : null;
    if (text !== want)
      out.push(
        `choice ${i + 1} is ${JSON.stringify(text)} from "${got?.read}", expected ${JSON.stringify(want)}`,
      );
  });
  c.expect.tiers?.forEach((want, i) => {
    if (view.choices[i]?.tier !== want)
      out.push(`choice ${i + 1} tier is ${view.choices[i]?.tier}, expected ${want}`);
  });
  return out;
}

export const hasScreen = (c: { path: string }) => existsSync(c.path);
