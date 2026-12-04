import { parseBlocks } from './markup';

const CHECK = /^(\s*)- \[([ xX])\](?: (.*))?$/;

/** Flips the checkbox on the given line; returns the body unchanged when that line is not a checkbox. */
export function toggleLine(body: string, index: number): string {
  const lines = body.split(/(\r?\n)/);
  const at = index * 2;
  const line = lines[at];
  if (line === undefined) return body;
  const m = CHECK.exec(line);
  if (!m) return body;
  const mark = m[2] === ' ' ? 'x' : ' ';
  lines[at] = `${m[1] ?? ''}- [${mark}]${m[3] !== undefined ? ` ${m[3]}` : ''}`;
  return lines.join('');
}

/** Counts the checkboxes in a body and how many are checked; lines inside a chart do not count. */
export function progress(body: string): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const b of parseBlocks(body)) {
    if (b.kind !== 'check') continue;
    total++;
    if (b.checked) done++;
  }
  return { done, total };
}
