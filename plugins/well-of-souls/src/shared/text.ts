/** Text helpers for OCR lines and mod templates; pure, shared by the scan and the lookup. */

const LINK = /\[([^\]|]+)\|([^\]]+)\]/g;
const RANGE = /\([+-]?\d+(?:\.\d+)?\s*-\s*[+-]?\d+(?:\.\d+)?\)/g;

/** Game text with "[Key|Shown]" links reduced to the shown words and bare "[Word]" links unwrapped. */
export const plainText = (text: string): string => text.replace(LINK, '$2').replace(/\[([^\]|]+)\]/g, '$1');

/** Mod text for display: links resolved, one line per stat joined with a comma. */
export const displayText = (text: string): string =>
  plainText(text)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join(', ');

/** The mod text with its numbers as "#", so the tiers of one mod share a key. */
export function familyKey(text: string): string {
  return text
    .replace(LINK, '$2')
    .toLowerCase()
    .replace(/[\u2013\u2014]/g, '-')
    .replace(RANGE, '#')
    .replace(/\b[+-]?\d+(?:\.\d+)?\s+to\s+[+-]?\d+(?:\.\d+)?\b/g, '#')
    .replace(/[+-]?\d+(?:\.\d+)?/g, '#')
    .replace(/[^a-z%+# ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "T3" as 3; anything else as Infinity. */
export function tierNumber(label: string): number {
  const m = /^T(\d+)$/i.exec(label.trim());
  return m ? Number(m[1]) : Number.POSITIVE_INFINITY;
}

/** Every number in the text, without its sign; a comma counts as a decimal point. */
export function numbers(text: string): number[] {
  return [...text.replace(/,/g, '.').matchAll(/-?\d+(?:\.\d+)?/g)]
    .map((m) => Math.abs(Number(m[0])))
    .filter(Number.isFinite);
}

const STOP = new Set(['to', 'of', 'per', 'and']);

/** The lower-case words of a text without numbers, ranges, short words and filler words. */
export function meaningfulWords(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replaceAll('resistances', 'resistance')
    .replaceAll('attributes', 'attribute')
    .replace(LINK, '$2')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[+-]?\d+(?:[.,]\d+)?/g, ' ')
    .replace(/[^a-z ]/g, ' ')
    .split(' ')
    .filter((w) => w.length > 1 && !STOP.has(w));
  return new Set(words);
}

const normalizeForMatch = (text: string): string =>
  text
    .toLowerCase()
    .replace(LINK, '$2')
    .replace(/\([^)]*\)/g, ' # ')
    .replace(/-?\d+(?:[.,]\d+)?/g, ' # ')
    .replace(/[^a-z#%+ ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Number ranges of a template: pairs when it has a dash, single values otherwise. */
function statRanges(text: string): Array<[number, number]> {
  const list = numbers(text);
  const out: Array<[number, number]> = [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i]!;
    const b = list[i + 1];
    if (b !== undefined && text.includes('-')) {
      out.push([Math.min(a, b), Math.max(a, b)]);
      i++;
    } else out.push([a, a]);
  }
  return out;
}

const overlap = (a: Set<string>, b: Set<string>): number => {
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n;
};

/** Similarity of a read line and a mod template, from shared words and numbers inside the ranges. */
export function scoreTextMatch(left: string, right: string): number {
  const a = normalizeForMatch(left);
  const b = normalizeForMatch(right);
  if (!a || !b) return 0;
  const wa = new Set(a.split(' '));
  const wb = new Set(b.split(' '));
  const words = overlap(wa, wb) / Math.max(wa.size, wb.size);
  const values = numbers(left);
  const ranges = statRanges(right);
  const inRange = values.length
    ? values.filter((v) => ranges.some(([lo, hi]) => v >= lo - 0.01 && v <= hi + 0.01)).length / values.length
    : 0.5;
  return words * 0.72 + inRange * 0.28;
}

/** One OCR line with runs of spaces collapsed and stray dashes and bars cut from both ends. */
const normalizeLine = (text: string): string => text.replace(/\s+/g, ' ').replace(/^[ |-]+|[ |-]+$/g, '');

/** The lines of an OCR text worth matching: long enough and not a button or the panel title. */
export function usefulLines(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => normalizeLine(l.trim()))
    .filter((l) => l.length >= 4 && !/confirm/i.test(l) && !/the well of souls/i.test(l));
}

const ATTRIBUTE = /strength|dexterity|intelligence/i;

/** True for a line that reads like a mod: a number, a percent sign, a resistance or an attribute. */
export const isModLine = (line: string): boolean =>
  line.includes('%') || /\d/.test(line) || /resistance/i.test(line) || ATTRIBUTE.test(line);

/** How much a line looks like a whole mod line; higher is better. */
export function lineQuality(line: string): number {
  let n = 0;
  if (/\d/.test(line)) n += 5;
  if (line.includes('%')) n += 3;
  if (/resistance/i.test(line)) n += 4;
  if (ATTRIBUTE.test(line)) n += 4;
  return n + Math.min(6, Math.floor(line.length / 12));
}

/** The best mod line of an OCR text, or "". */
export const bestLine = (text: string): string =>
  usefulLines(text)
    .filter(isModLine)
    .reduce((best, l) => (lineQuality(l) > lineQuality(best) ? l : best), '');

/** Symbols that never occur in mod text, so each one marks a misread. */
const JUNK = /[$@#{}|\\~^*=<>_]/g;

/** How much a whole OCR text looks like the mod of one row: every mod line counts, misread symbols cost. */
export function textQuality(text: string): number {
  const mods = usefulLines(text).filter(isModLine);
  return (
    mods.reduce((s, l) => s + lineQuality(l), 0) -
    2 * mods.reduce((s, l) => s + (l.match(JUNK)?.length ?? 0), 0)
  );
}

/** The OCR text that looks most like a whole mod; ties go to the longer best line. */
export function pickBestText(...texts: string[]): string {
  let pick = '';
  let pickQuality = 0;
  let pickLine = '';
  let found = false;
  for (const t of texts) {
    if (!t.trim()) continue;
    const quality = textQuality(t);
    const line = bestLine(t);
    if (!found || quality > pickQuality || (quality === pickQuality && line.length > pickLine.length)) {
      pick = t;
      pickQuality = quality;
      pickLine = line;
      found = true;
    }
  }
  return pick;
}

/** Puts back a leading value the full read lost, taken from a read of the left part of the row. */
export function withNumericPrefix(full: string, prefix: string): string {
  const line = bestLine(full) || full.trim();
  if (/\d/.test(line)) return full;
  const m = /[+-]?\s*\d+(?:[.,]\d+)?\s*%?/i.exec(prefix);
  if (!m || !line.trim()) return full;
  return `${m[0].replace(/\s+/g, '')} ${line}`;
}

/** OCR digits inside words turned back into the letters they stand for, as in "Shie1d" or "Ski11s". */
export const fixWordDigits = (line: string): string =>
  line.replace(/(?<=[a-z])[10]+(?=[a-z])|(?<=[a-z]{2})1(?=\b)/gi, (m) =>
    m.replace(/1/g, 'l').replace(/0/g, 'o'),
  );

/** The mod text of one revealed choice: its lines from the first mod line on, joined into one. */
export function choiceLine(rowText: string): string {
  const lines = usefulLines(rowText);
  const first = lines.findIndex(isModLine);
  return first < 0 ? '' : lines.slice(first).map(fixWordDigits).join(' ');
}

/** True when every read value fits a different stat range, after values printed in the template are removed. */
export function valuesFit(values: number[], ranges: Array<[number, number]>, template: string): boolean {
  if (!values.length || !ranges.length) return false;
  const abs = ranges.map(([a, b]) => [
    Math.min(Math.abs(a), Math.abs(b)),
    Math.max(Math.abs(a), Math.abs(b)),
  ]);
  const inside = (v: number, [lo, hi]: number[]) => v >= lo! - 0.011 && v <= hi! + 0.011;
  const rest = [...values];
  for (const literal of numbers(template.replace(RANGE, ' '))) {
    if (abs.some((r) => inside(literal, r))) continue;
    const i = rest.findIndex((v) => Math.abs(v - literal) <= 0.011);
    if (i >= 0) rest.splice(i, 1);
  }
  if (!rest.length || rest.length > abs.length) return false;
  const options = rest
    .map((v) => abs.map((r, i) => (inside(v, r) ? i : -1)).filter((i) => i >= 0))
    .sort((a, b) => a.length - b.length);
  const used = new Array<boolean>(abs.length).fill(false);
  const assign = (k: number): boolean => {
    if (k === options.length) return true;
    for (const i of options[k]!) {
      if (used[i]) continue;
      used[i] = true;
      if (assign(k + 1)) return true;
      used[i] = false;
    }
    return false;
  };
  return assign(0);
}

/** Similarity of a read choice and a mod, weighting how many read values fit the mod's ranges. */
export function scoreChoice(read: string, template: string, ranges: Array<[number, number]>): number {
  const text = scoreTextMatch(read, template);
  const values = numbers(read);
  if (!values.length || !ranges.length) return text;
  const abs = ranges.map(([a, b]) => [
    Math.min(Math.abs(a), Math.abs(b)),
    Math.max(Math.abs(a), Math.abs(b)),
  ]);
  const fit = values.filter((v) => abs.some(([lo, hi]) => v >= lo! - 0.011 && v <= hi! + 0.011)).length;
  const share = fit / values.length;
  if (share >= 0.999 && text >= 0.45) return Math.min(1, 0.72 + text * 0.28);
  if (share <= 0) return text * 0.35;
  return Math.min(1, text * 0.55 + share * 0.45);
}

/** True when two words differ by at most one letter, which OCR often gets wrong in longer words. */
function nearWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** Share of words two texts have in common, against the larger word set; one wrong letter still counts. */
export function wordCoverage(a: Set<string>, b: Set<string>): number {
  let n = 0;
  for (const w of a) if (b.has(w) || [...b].some((x) => nearWord(w, x))) n++;
  return n / Math.max(1, a.size, b.size);
}
