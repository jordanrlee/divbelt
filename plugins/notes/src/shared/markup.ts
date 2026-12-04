import { hexColor } from '@divbelt/core';

/** A run of inline content: text with its bold and color state, or a named icon. */
export type Inline =
  | { kind: 'text'; text: string; bold: boolean; color: string | null }
  | { kind: 'icon'; name: string; color: string | null };

export type Align = 'left' | 'center' | 'right';

export type ChartType = 'bar' | 'line';

export interface ChartSeries {
  name: string;
  values: Array<number | null>;
}

/** A chart block: bar charts hold one series over labels, line charts up to four series over x labels. */
export interface ChartSpec {
  type: ChartType;
  title: string | null;
  labels: string[];
  series: ChartSeries[];
  /** Why the chart cannot draw, or null when it can. */
  error: string | null;
}

/** One block of a note body; `line` is the body line the block starts on. */
export type Block =
  | { kind: 'text'; line: number; inline: Inline[] }
  | { kind: 'heading'; line: number; level: 1 | 2 | 3; inline: Inline[] }
  | { kind: 'divider'; line: number }
  | { kind: 'check'; line: number; checked: boolean; indent: number; text: string; inline: Inline[] }
  | { kind: 'table'; line: number; align: Align[]; head: Inline[][] | null; rows: Inline[][][] }
  | { kind: 'chart'; line: number; chart: ChartSpec };

export const MAX_SERIES = 4;
export const MAX_BARS = 12;
export const MAX_POINTS = 50;

const CHECK = /^(\s*)- \[([ xX])\](?: (.*))?$/;
const HEADING = /^(#{1,3}) (.*)$/;
const DIVIDER = /^\s*-{3,}\s*$/;
const FENCE_OPEN = /^\s*```chart(?:\s+(\w+))?\s*$/i;
const FENCE_CLOSE = /^\s*```\s*$/;
const TABLE_ROW = /^\s*\|/;
const TABLE_RULE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
const INLINE = /\*\*|\{#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\}|\{\/\}|:([a-z][a-z0-9_]*(?:\/[a-z][a-z0-9_]*)?):/g;

/** Splits a line into text and icon runs; bold and color last until they close or the line ends. */
export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let bold = false;
  let color: string | null = null;
  let at = 0;
  const push = (t: string) => {
    if (!t) return;
    const last = out[out.length - 1];
    if (last?.kind === 'text' && last.bold === bold && last.color === color) last.text += t;
    else out.push({ kind: 'text', text: t, bold, color });
  };
  for (const m of text.matchAll(INLINE)) {
    push(text.slice(at, m.index));
    at = m.index + m[0].length;
    if (m[0] === '**') bold = !bold;
    else if (m[0] === '{/}') color = null;
    else if (m[1]) color = hexColor(m[1]);
    else if (m[2]) out.push({ kind: 'icon', name: m[2], color });
  }
  push(text.slice(at));
  return out;
}

/** The plain text of inline runs, with icons left out. */
export const plainText = (inline: readonly Inline[]): string =>
  inline.map((r) => (r.kind === 'text' ? r.text : '')).join('');

const cells = (line: string): string[] => {
  let t = line.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1);
  return t.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
};

const alignOf = (rule: string): Align => {
  const t = rule.trim();
  if (t.startsWith(':') && t.endsWith(':')) return 'center';
  if (t.endsWith(':')) return 'right';
  return 'left';
};

function parseTable(lines: string[], line: number): Block {
  const rule = lines.length > 1 && TABLE_RULE.test(lines[1]!);
  const head = rule ? cells(lines[0]!) : null;
  const body = (rule ? lines.slice(2) : lines).map(cells);
  const width = Math.max(head?.length ?? 0, ...body.map((r) => r.length));
  const pad = (r: string[]) => Array.from({ length: width }, (_, i) => parseInline(r[i] ?? ''));
  const rules = rule ? cells(lines[1]!) : [];
  return {
    kind: 'table',
    line,
    align: Array.from({ length: width }, (_, i) => (rules[i] ? alignOf(rules[i]) : 'left')),
    head: head ? pad(head) : null,
    rows: body.map(pad),
  };
}

const num = (t: string): number | null => {
  const s = t.trim().replace(/,/g, '');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

const pair = (line: string): [string, string] | null => {
  const i = line.lastIndexOf(':');
  if (i < 0) return null;
  return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
};

/** Reads a chart block's lines: "title: ...", then "label: value" (bar) or "x: a, b" and "name: 1, 2" (line). */
export function parseChart(kind: string | undefined, lines: readonly string[]): ChartSpec {
  const type: ChartType = kind?.toLowerCase() === 'line' ? 'line' : 'bar';
  const spec: ChartSpec = { type, title: null, labels: [], series: [], error: null };
  if (kind && !['bar', 'line'].includes(kind.toLowerCase())) {
    spec.error = `Unknown chart type "${kind}". Use bar or line.`;
    return spec;
  }
  const bars: number[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const p = pair(line);
    if (!p) continue;
    const [key, value] = p;
    const k = key.toLowerCase();
    if (k === 'title') spec.title = value || null;
    else if (type === 'line' && k === 'x') spec.labels = value.split(/\s*,\s*/).filter(Boolean);
    else if (type === 'bar') {
      const n = num(value);
      if (n === null) continue;
      spec.labels.push(key);
      bars.push(n);
    } else {
      spec.series.push({ name: key, values: value.split(/\s*,\s*/).map(num) });
    }
  }
  if (type === 'bar') {
    spec.series = bars.length ? [{ name: spec.title ?? '', values: bars }] : [];
    if (bars.length > MAX_BARS) spec.error = `A bar chart shows up to ${MAX_BARS} bars.`;
    if (bars.some((v) => v < 0)) spec.error = 'A bar chart takes values of 0 or more.';
  } else {
    const points = Math.max(spec.labels.length, ...spec.series.map((s) => s.values.length), 0);
    if (spec.series.length > MAX_SERIES) spec.error = `A line chart shows up to ${MAX_SERIES} series.`;
    else if (points > MAX_POINTS) spec.error = `A line chart shows up to ${MAX_POINTS} points.`;
    else if (spec.series.length && points < 2) spec.error = 'A line chart needs 2 values or more.';
    spec.labels = Array.from({ length: points }, (_, i) => spec.labels[i] ?? String(i + 1));
  }
  if (!spec.error && spec.series.length === 0)
    spec.error = type === 'bar' ? 'Add lines like "Divine: 12".' : 'Add lines like "Maps: 3, 5, 4".';
  return spec;
}

/** Splits a note body into blocks: headings, dividers, checkboxes, tables, charts and text lines. */
export function parseBlocks(body: string): Block[] {
  const lines = body.split(/\r?\n/);
  const out: Block[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const fence = FENCE_OPEN.exec(line);
    if (fence) {
      let end = i + 1;
      while (end < lines.length && !FENCE_CLOSE.test(lines[end]!)) end++;
      out.push({ kind: 'chart', line: i, chart: parseChart(fence[1], lines.slice(i + 1, end)) });
      i = end;
      continue;
    }
    if (TABLE_ROW.test(line)) {
      let end = i;
      while (end < lines.length && TABLE_ROW.test(lines[end]!)) end++;
      out.push(parseTable(lines.slice(i, end), i));
      i = end - 1;
      continue;
    }
    const check = CHECK.exec(line);
    if (check) {
      const text = check[3] ?? '';
      out.push({
        kind: 'check',
        line: i,
        checked: check[2] !== ' ',
        indent: Math.floor((check[1] ?? '').replace(/\t/g, '  ').length / 2),
        text,
        inline: parseInline(text),
      });
      continue;
    }
    if (DIVIDER.test(line)) {
      out.push({ kind: 'divider', line: i });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      out.push({
        kind: 'heading',
        line: i,
        level: heading[1]!.length as 1 | 2 | 3,
        inline: parseInline(heading[2]!),
      });
      continue;
    }
    out.push({ kind: 'text', line: i, inline: parseInline(line) });
  }
  return out;
}
