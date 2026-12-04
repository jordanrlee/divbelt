// Block-level line edits that keep every untouched line byte for byte; the filter package edits whole documents.
import { formatRule, parseFilter, type Block, type Operator, type Visibility } from '@divbelt/filter';
import type { StylePatch } from './types';

const SOUND_FILES = new Set(['CustomAlertSound', 'CustomAlertSoundOptional']);

/** One rule line; sound files are quoted and their volume is not. */
export function formatLine(keyword: string, operator: Operator | null, values: string[]): string {
  if (!SOUND_FILES.has(keyword)) return formatRule(keyword, operator, values);
  const [file, ...rest] = values;
  return [keyword, operator, file === undefined ? null : `"${file}"`, ...rest]
    .filter((x) => x !== null && x !== '')
    .join(' ');
}

/** Parses the lines of one block; null when they hold no block. */
export function parseHead(head: readonly string[]): Block | null {
  return parseFilter(head.join('\n')).blocks[0] ?? null;
}

function indentOf(head: readonly string[]): string {
  for (let i = 1; i < head.length; i++) {
    const m = /^(\s+)\S/.exec(head[i]!);
    if (m && !head[i]!.trimStart().startsWith('#')) return m[1]!;
  }
  return '\t';
}

/** Rewrites a rule line, keeping its indent and any trailing comment. */
function rewrite(line: string, text: string): string {
  const lead = /^\s*/.exec(line)![0];
  const masked = line.replace(/"[^"]*"/g, (m) => 'x'.repeat(m.length));
  const comment = /\s#.*$/.exec(masked);
  return `${lead}${text}${comment ? line.slice(comment.index) : ''}`;
}

/** Where a new rule line goes: after the last rule line, but before a closing Continue. */
function insertAt(block: Block, head: readonly string[]): number {
  const rules = [...block.conditions, ...block.actions].map((r) => r.line);
  const last = rules.length ? Math.max(...rules) : 0;
  const cont = head.findIndex((l, i) => i > 0 && /^\s*Continue\b/.test(l));
  return cont > last ? cont : last + 1;
}

/** Sets an action (values) or removes every line of it (null). */
export function setAction(head: readonly string[], keyword: string, values: string[] | null): string[] {
  const block = parseHead(head);
  if (!block) return [...head];
  const lines = [...head];
  const existing = block.actions.filter((a) => a.keyword === keyword).map((a) => a.line);
  if (values === null) return lines.filter((_l, i) => !existing.includes(i));
  const text = formatLine(keyword, null, values);
  if (existing.length) {
    lines[existing[0]!] = rewrite(lines[existing[0]!]!, text);
    const extra = new Set(existing.slice(1));
    return lines.filter((_l, i) => !extra.has(i));
  }
  lines.splice(insertAt(block, head), 0, `${indentOf(head)}${text}`);
  return lines;
}

export function applyPatch(head: readonly string[], patch: StylePatch): string[] {
  let out = [...head];
  for (const k of Object.keys(patch).sort()) out = setAction(out, k, patch[k]!);
  return out;
}

/** Changes the operator and values of the condition at a position among the block's conditions. */
export function setCondition(
  head: readonly string[],
  at: number,
  operator: Operator | null,
  values: string[],
): string[] {
  const rule = parseHead(head)?.conditions[at];
  if (!rule) return [...head];
  const lines = [...head];
  lines[rule.line] = rewrite(lines[rule.line]!, formatLine(rule.keyword, operator, values));
  return lines;
}

export function setVisibility(head: readonly string[], v: Visibility): string[] {
  const lines = [...head];
  lines[0] = lines[0]!.replace(/^(\s*)(Show|Hide|Minimal)\b/, `$1${v}`);
  return lines;
}

/** Position and values of the block's first exact base list, or null. */
export function baseList(block: Block): { at: number; values: string[] } | null {
  const at = block.conditions.findIndex((c) => c.keyword === 'BaseType' && c.operator === '==');
  return at < 0 ? null : { at, values: block.conditions[at]!.values };
}

/** Turns every line of a block into a comment, so the game skips it. */
export const disable = (head: readonly string[]): string[] => head.map((l) => (l.trim() ? `#${l}` : l));

export { indentOf };
