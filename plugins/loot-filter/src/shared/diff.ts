// Review diffs for whole filters; the filter package's diff replaces everything when changes are far apart.
import { diffLines, type LineChange } from '@divbelt/filter';
import type { DiffRow } from './types';

/** Anchors: lines that occur once in both windows, kept in order by a longest increasing run. */
function anchors(
  a: string[],
  b: string[],
  a0: number,
  a1: number,
  b0: number,
  b1: number,
): Array<[number, number]> {
  const count = new Map<string, [number, number, number]>();
  for (let i = a0; i < a1; i++) {
    const c = count.get(a[i]!) ?? [0, 0, -1];
    c[0]++;
    c[2] = i;
    count.set(a[i]!, c);
  }
  const pairs: Array<[number, number]> = [];
  const bSeen = new Map<string, number>();
  for (let j = b0; j < b1; j++) bSeen.set(b[j]!, (bSeen.get(b[j]!) ?? 0) + 1);
  for (let j = b0; j < b1; j++) {
    const c = count.get(b[j]!);
    if (c && c[0] === 1 && bSeen.get(b[j]!) === 1) pairs.push([c[2], j]);
  }
  pairs.sort((x, y) => x[0] - y[0]);
  // longest increasing subsequence on the b positions
  const tails: number[] = [];
  const prev = new Array<number>(pairs.length).fill(-1);
  pairs.forEach((p, k) => {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pairs[tails[mid]!]![1] < p[1]) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) prev[k] = tails[lo - 1]!;
    tails[lo] = k;
  });
  const out: Array<[number, number]> = [];
  for (let k = tails.length ? tails[tails.length - 1]! : -1; k >= 0; k = prev[k]!) out.push(pairs[k]!);
  return out.reverse();
}

function window(a: string[], b: string[], a0: number, a1: number, b0: number, b1: number, out: LineChange[]) {
  while (a0 < a1 && b0 < b1 && a[a0] === b[b0]) {
    a0++;
    b0++;
  }
  while (a1 > a0 && b1 > b0 && a[a1 - 1] === b[b1 - 1]) {
    a1--;
    b1--;
  }
  if (a0 === a1 && b0 === b1) return;
  const anchor = a1 - a0 > 1 && b1 - b0 > 1 ? anchors(a, b, a0, a1, b0, b1) : [];
  if (a0 === a1 || b0 === b1) {
    for (let i = a0; i < a1; i++) out.push({ kind: 'removed', line: i, text: a[i]! });
    for (let j = b0; j < b1; j++) out.push({ kind: 'added', line: j, text: b[j]! });
    return;
  }
  if (!anchor.length) {
    const sa = a.slice(a0, a1);
    const sb = b.slice(b0, b1);
    for (const c of diffLines(sa.join('\n'), sb.join('\n')))
      out.push({ ...c, line: c.line + (c.kind === 'removed' ? a0 : b0) });
    return;
  }
  let pa = a0;
  let pb = b0;
  for (const [i, j] of anchor) {
    window(a, b, pa, i, pb, j, out);
    pa = i + 1;
    pb = j + 1;
  }
  window(a, b, pa, a1, pb, b1, out);
}

/** Line changes from one text to another: removed lines number the old text, added lines the new. */
export function reviewDiff(before: string, after: string): LineChange[] {
  const a = before.split(/\r?\n/);
  const b = after.split(/\r?\n/);
  const out: LineChange[] = [];
  window(a, b, 0, a.length, 0, b.length, out);
  return out;
}

/** Rows for showing changes with some unchanged lines around each change. */
export function diffRows(before: string, after: string, context = 2): DiffRow[] {
  const a = before.split(/\r?\n/);
  const changes = reviewDiff(before, after);
  if (!changes.length) return [];
  const removed = new Map<number, string>();
  const added = new Map<number, string>();
  for (const c of changes) (c.kind === 'removed' ? removed : added).set(c.line, c.text);
  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  let equalRun: Array<{ old: number; new: number; text: string }> = [];
  const flushEqual = (end: boolean) => {
    const keepHead = rows.length ? context : 0;
    const keepTail = end ? 0 : context;
    if (equalRun.length <= keepHead + keepTail) {
      for (const e of equalRun) rows.push({ kind: 'context', old: e.old + 1, new: e.new + 1, text: e.text });
    } else {
      for (const e of equalRun.slice(0, keepHead))
        rows.push({ kind: 'context', old: e.old + 1, new: e.new + 1, text: e.text });
      rows.push({ kind: 'gap', hidden: equalRun.length - keepHead - keepTail });
      for (const e of equalRun.slice(equalRun.length - keepTail))
        rows.push({ kind: 'context', old: e.old + 1, new: e.new + 1, text: e.text });
    }
    equalRun = [];
  };
  const bLen = after.split(/\r?\n/).length;
  while (i < a.length || j < bLen) {
    if (removed.has(i) || added.has(j)) {
      flushEqual(false);
      while (removed.has(i)) {
        rows.push({ kind: 'removed', old: i + 1, new: null, text: removed.get(i)! });
        i++;
      }
      while (added.has(j)) {
        rows.push({ kind: 'added', old: null, new: j + 1, text: added.get(j)! });
        j++;
      }
      continue;
    }
    equalRun.push({ old: i, new: j, text: a[i]! });
    i++;
    j++;
  }
  flushEqual(true);
  if (rows[rows.length - 1]?.kind === 'gap') rows.pop();
  if (rows[0]?.kind === 'gap') rows.shift();
  return rows;
}
