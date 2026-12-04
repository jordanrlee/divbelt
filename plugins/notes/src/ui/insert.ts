/** One text change: replace [from, to) with text, then select [selFrom, selTo). */
export interface TextEdit {
  from: number;
  to: number;
  text: string;
  selFrom: number;
  selTo: number;
}

export type ChartKind = 'bar' | 'line';

export const TABLE_TEMPLATE = '| Item | Count | Note |\n|---|---:|---|\n|  |  |  |\n|  |  |  |';

export const CHART_TEMPLATES: Record<ChartKind, string> = {
  bar: '```chart bar\ntitle: Loot this map\nDivine: 2\nExalted: 14\nChaos: 30\n```',
  line: '```chart line\ntitle: Maps per hour\nx: Mon, Tue, Wed, Thu\nJuice: 3, 5, 4, 6\nAlch: 1, 2, 2, 3\n```',
};

/** Wraps the selection in markers; with no selection it inserts a placeholder and selects it. */
export function wrap(
  value: string,
  s: number,
  e: number,
  open: string,
  close: string,
  placeholder: string,
): TextEdit {
  const inner = s === e ? placeholder : value.slice(s, e);
  return {
    from: s,
    to: e,
    text: `${open}${inner}${close}`,
    selFrom: s + open.length,
    selTo: s + open.length + inner.length,
  };
}

const lineStart = (value: string, at: number) => value.lastIndexOf('\n', at - 1) + 1;
const lineEnd = (value: string, at: number) => {
  const i = value.indexOf('\n', at);
  return i < 0 ? value.length : i;
};

/** Steps the current line through "# ", "## ", "### " and back to plain text. */
export function cycleHeading(value: string, s: number): TextEdit {
  const from = lineStart(value, s);
  const to = lineEnd(value, s);
  const line = value.slice(from, to);
  const m = /^(#{1,3}) /.exec(line);
  const rest = m ? line.slice(m[0].length) : line;
  const level = m ? m[1]!.length : 0;
  const prefix = level >= 3 ? '' : `${'#'.repeat(level + 1)} `;
  const text = prefix + rest;
  return { from, to, text, selFrom: from + text.length, selTo: from + text.length };
}

const CHECK = /^(\s*)- \[[ xX]\] ?/;

/** Makes every selected line a checkbox; when all already are, makes them plain lines again. */
export function toggleChecks(value: string, s: number, e: number): TextEdit {
  const from = lineStart(value, s);
  const to = lineEnd(value, Math.max(s, e - (e > s && value[e - 1] === '\n' ? 1 : 0)));
  const lines = value.slice(from, to).split('\n');
  const all = lines.every((l) => CHECK.test(l));
  const text = lines
    .map((l) => {
      if (all) return l.replace(CHECK, '$1');
      if (CHECK.test(l)) return l;
      const indent = /^\s*/.exec(l)![0];
      return `${indent}- [ ] ${l.slice(indent.length)}`;
    })
    .join('\n');
  return { from, to, text, selFrom: from + text.length, selTo: from + text.length };
}

/** Puts a block on its own lines at the cursor, replacing any selection; the cursor goes to the line after it. */
export function insertBlock(value: string, s: number, e: number, block: string): TextEdit {
  const before = s > 0 && value[s - 1] !== '\n' ? '\n' : '';
  const breakAfter = value[e] === '\n';
  const text = `${before}${block}${breakAfter ? '' : '\n'}`;
  const end = s + text.length + (breakAfter ? 1 : 0);
  return { from: s, to: e, text, selFrom: end, selTo: end };
}

/** Inserts text at the cursor, replacing any selection. */
export function insertInline(s: number, e: number, text: string): TextEdit {
  return { from: s, to: e, text, selFrom: s + text.length, selTo: s + text.length };
}

/** The value after an edit; the editor and its tests use the same rule. */
export const applyEdit = (value: string, edit: TextEdit): string =>
  value.slice(0, edit.from) + edit.text + value.slice(edit.to);
