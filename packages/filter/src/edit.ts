import {
  parseFilter,
  writeFilter,
  type Block,
  type FilterDoc,
  type Operator,
  type Visibility,
} from './parse';

/** Keywords whose values are names, written in quotes. */
const QUOTED = new Set([
  'BaseType',
  'Class',
  'HasExplicitMod',
  'HasImplicitMod',
  'ArchnemesisMod',
  'EnchantmentPassiveNode',
  'HasEnchantment',
  'CustomAlertSound',
  'CustomAlertSoundOptional',
  'HasInfluence',
]);

/** One rule line in filter syntax, such as `BaseType == "Divine Orb"`. */
export function formatRule(keyword: string, operator: Operator | null, values: string[]): string {
  // a plain number in a name keyword, such as an alert volume, stays bare
  const vals = values.map((v) =>
    (QUOTED.has(keyword) && !/^-?\d+$/.test(v)) || /\s/.test(v) ? `"${v}"` : v,
  );
  return [keyword, operator, ...vals].filter((x) => x !== null && x !== '').join(' ');
}

function indentOf(doc: FilterDoc, block: Block): string {
  for (let i = block.start + 1; i < block.end; i++) {
    const m = /^(\s+)\S/.exec(doc.lines[i]!);
    if (m) return m[1]!;
  }
  return '\t';
}

function withLines(doc: FilterDoc, lines: string[]): FilterDoc {
  return parseFilter(lines.join(doc.eol));
}

const blockAt = (doc: FilterDoc, start: number): Block => {
  const b = doc.blocks.find((x) => x.start === start);
  if (!b) throw new Error(`No block starts at line ${start + 1}.`);
  return b;
};

/** Sets a rule's values, replacing the existing line or adding one at the end of the block. */
export function setRule(
  doc: FilterDoc,
  blockStart: number,
  keyword: string,
  operator: Operator | null,
  values: string[],
): FilterDoc {
  const block = blockAt(doc, blockStart);
  const existing = [...block.conditions, ...block.actions].find((r) => r.keyword === keyword);
  const lines = [...doc.lines];
  const indent = indentOf(doc, block);
  const text = formatRule(keyword, operator, values);
  if (existing) {
    const lead = /^\s*/.exec(lines[existing.line]!)![0];
    const comment = /\s#.*$/.exec(lines[existing.line]!.replace(/"[^"]*"/g, (m) => 'x'.repeat(m.length)));
    const tail = comment ? lines[existing.line]!.slice(comment.index) : '';
    lines[existing.line] = `${lead}${text}${tail}`;
  } else {
    lines.splice(block.end, 0, `${indent}${text}`);
  }
  return withLines(doc, lines);
}

/** Removes every line of a rule keyword from a block. */
export function removeRule(doc: FilterDoc, blockStart: number, keyword: string): FilterDoc {
  const block = blockAt(doc, blockStart);
  const drop = new Set(
    [...block.conditions, ...block.actions].filter((r) => r.keyword === keyword).map((r) => r.line),
  );
  if (!drop.size) return doc;
  return withLines(
    doc,
    doc.lines.filter((_l, i) => !drop.has(i)),
  );
}

/** Changes Show, Hide or Minimal on a block, keeping its comment. */
export function setVisibility(doc: FilterDoc, blockStart: number, v: Visibility): FilterDoc {
  const block = blockAt(doc, blockStart);
  const lines = [...doc.lines];
  lines[block.start] = lines[block.start]!.replace(/^(\s*)(Show|Hide|Minimal)\b/, `$1${v}`);
  return withLines(doc, lines);
}

/** Inserts filter text before a line (or at the end), as its own block or blocks. */
export function insertText(doc: FilterDoc, beforeLine: number | null, text: string): FilterDoc {
  const lines = [...doc.lines];
  const at = beforeLine ?? lines.length;
  lines.splice(at, 0, ...text.split(/\r?\n/));
  return withLines(doc, lines);
}

export interface LineChange {
  kind: 'added' | 'removed';
  line: number;
  text: string;
}

/** A small line diff for reviewing changes before they are written; equal runs are skipped. */
export function diffLines(before: string, after: string): LineChange[] {
  const a = before.split(/\r?\n/);
  const b = after.split(/\r?\n/);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA--;
    endB--;
  }
  const out: LineChange[] = [];
  // within the changed window, a longest-common-subsequence pass keeps the diff tight
  const sa = a.slice(start, endA + 1);
  const sb = b.slice(start, endB + 1);
  if (sa.length * sb.length > 4_000_000) {
    sa.forEach((text, i) => out.push({ kind: 'removed', line: start + i, text }));
    sb.forEach((text, i) => out.push({ kind: 'added', line: start + i, text }));
    return out;
  }
  const dp: number[][] = Array.from({ length: sa.length + 1 }, () =>
    new Array<number>(sb.length + 1).fill(0),
  );
  for (let i = sa.length - 1; i >= 0; i--)
    for (let j = sb.length - 1; j >= 0; j--)
      dp[i]![j] = sa[i] === sb[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  let i = 0;
  let j = 0;
  while (i < sa.length || j < sb.length) {
    if (i < sa.length && j < sb.length && sa[i] === sb[j]) {
      i++;
      j++;
    } else if (j < sb.length && (i === sa.length || dp[i]![j + 1]! > dp[i + 1]![j]!)) {
      out.push({ kind: 'added', line: start + j, text: sb[j]! });
      j++;
    } else {
      out.push({ kind: 'removed', line: start + i, text: sa[i]! });
      i++;
    }
  }
  return out;
}

export { writeFilter };
