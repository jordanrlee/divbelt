/** Inline content of a block; links keep their target as plain data and never become raw HTML. */
export type Inline =
  | { t: 'text'; v: string }
  | { t: 'code'; v: string }
  | { t: 'strong'; c: Inline[] }
  | { t: 'em'; c: Inline[] }
  | { t: 'link'; href: string; c: Inline[] };

export type Align = 'left' | 'center' | 'right' | null;

export interface ListItem {
  c: Inline[];
  /** Lists nested under this item. */
  sub: Block[];
}

export type Block =
  | { t: 'heading'; level: number; c: Inline[] }
  | { t: 'para'; c: Inline[] }
  | { t: 'list'; ordered: boolean; start: number; items: ListItem[] }
  | { t: 'table'; head: Inline[][]; align: Align[]; rows: Inline[][][] }
  | { t: 'code'; lang: string; v: string }
  | { t: 'rule' };

const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const FENCE = /^\s*(```+|~~~+)\s*([\w-]*)\s*$/;
const RULE = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/;
const LIST_ITEM = /^(\s*)([-*+]|(\d{1,9})[.)])\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

const isTableStart = (line: string, next: string | undefined) =>
  line.trim().startsWith('|') && next !== undefined && TABLE_SEP.test(next) && next.includes('-');

const startsBlock = (line: string, next: string | undefined) =>
  HEADING.test(line) ||
  FENCE.test(line) ||
  RULE.test(line) ||
  LIST_ITEM.test(line) ||
  isTableStart(line, next);

const indentOf = (line: string) => line.length - line.trimStart().length;

/** Parses the Markdown subset the docs use into blocks. */
export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = FENCE.exec(line);
    if (fence) {
      const close = fence[1]!;
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i]!.trim().startsWith(close)) body.push(lines[i++]!);
      i++;
      blocks.push({ t: 'code', lang: fence[2] ?? '', v: body.join('\n') });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({ t: 'heading', level: heading[1]!.length, c: parseInline(heading[2]!) });
      i++;
      continue;
    }
    if (RULE.test(line)) {
      blocks.push({ t: 'rule' });
      i++;
      continue;
    }
    if (isTableStart(line, lines[i + 1])) {
      i = parseTable(lines, i, blocks);
      continue;
    }
    if (LIST_ITEM.test(line)) {
      i = parseLists(lines, i, blocks);
      continue;
    }
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i]!.trim() &&
      (para.length === 0 || !startsBlock(lines[i]!, lines[i + 1]))
    )
      para.push(lines[i++]!.trim());
    blocks.push({ t: 'para', c: parseInline(para.join(' ')) });
  }
  return blocks;
}

/** Splits a table row on pipes that are outside inline code and not escaped. */
function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells: string[] = [];
  let cur = '';
  let inCode = false;
  for (let k = 0; k < s.length; k++) {
    const ch = s[k]!;
    if (ch === '\\' && s[k + 1] === '|') {
      cur += '|';
      k++;
    } else if (ch === '`') {
      inCode = !inCode;
      cur += ch;
    } else if (ch === '|' && !inCode) {
      cells.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

function parseTable(lines: string[], start: number, out: Block[]): number {
  const head = splitRow(lines[start]!);
  const align: Align[] = splitRow(lines[start + 1]!).map((c) => {
    const l = c.startsWith(':');
    const r = c.endsWith(':');
    return l && r ? 'center' : r ? 'right' : l ? 'left' : null;
  });
  const rows: Inline[][][] = [];
  let i = start + 2;
  while (i < lines.length && lines[i]!.trim().startsWith('|')) {
    const cells = splitRow(lines[i]!);
    rows.push(head.map((_h, k) => parseInline(cells[k] ?? '')));
    i++;
  }
  out.push({
    t: 'table',
    head: head.map((h) => parseInline(h)),
    align: head.map((_h, k) => align[k] ?? null),
    rows,
  });
  return i;
}

interface Entry {
  indent: number;
  ordered: boolean;
  num: number;
  text: string;
}

function parseLists(lines: string[], start: number, out: Block[]): number {
  const entries: Entry[] = [];
  let i = start;
  while (i < lines.length) {
    const line = lines[i]!;
    const m = LIST_ITEM.exec(line);
    if (m) {
      entries.push({
        indent: m[1]!.length,
        ordered: m[3] !== undefined,
        num: Number(m[3] ?? 1),
        text: m[4]!,
      });
      i++;
      continue;
    }
    if (!line.trim()) {
      // a blank line keeps the list only when an item or an indented line follows
      let j = i + 1;
      while (j < lines.length && !lines[j]!.trim()) j++;
      const next = lines[j];
      const keeps =
        next !== undefined &&
        (LIST_ITEM.test(next) || (indentOf(next) >= 2 && !startsBlock(next.trim(), lines[j + 1])));
      if (!keeps) break;
      i = j;
      continue;
    }
    if (startsBlock(line, lines[i + 1])) break;
    entries[entries.length - 1]!.text += ` ${line.trim()}`;
    i++;
  }
  let k = 0;
  while (k < entries.length) {
    const [list, next] = buildList(entries, k, entries[k]!.indent);
    out.push(list);
    k = next;
  }
  return i;
}

function buildList(entries: Entry[], start: number, indent: number): [Block, number] {
  const first = entries[start]!;
  const items: ListItem[] = [];
  let i = start;
  while (i < entries.length) {
    const e = entries[i]!;
    if (e.indent < indent) break;
    if (e.indent > indent && items.length > 0) {
      const [sub, next] = buildList(entries, i, e.indent);
      items[items.length - 1]!.sub.push(sub);
      i = next;
      continue;
    }
    if (e.ordered !== first.ordered) break;
    items.push({ c: parseInline(e.text), sub: [] });
    i++;
  }
  return [{ t: 'list', ordered: first.ordered, start: first.num, items }, i];
}

const AUTOLINK = /^https:\/\/[^\s<>`]+/;

/** Parses inline code, bold, italic, links and bare https links; everything else stays text. */
export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let text = '';
  const flush = () => {
    if (text) out.push({ t: 'text', v: text });
    text = '';
  };
  let i = 0;
  while (i < src.length) {
    const ch = src[i]!;
    if (ch === '\\' && i + 1 < src.length && /[\\`*_[\]()#+\-.!|<>{}]/.test(src[i + 1]!)) {
      text += src[i + 1];
      i += 2;
      continue;
    }
    if (ch === '`') {
      let run = 1;
      while (src[i + run] === '`') run++;
      const fence = '`'.repeat(run);
      const end = src.indexOf(fence, i + run);
      if (end > -1) {
        flush();
        let v = src.slice(i + run, end);
        if (v.length > 2 && v.startsWith(' ') && v.endsWith(' ')) v = v.slice(1, -1);
        out.push({ t: 'code', v });
        i = end + run;
        continue;
      }
      text += fence;
      i += run;
      continue;
    }
    if (ch === '*' && src[i + 1] === '*' && src[i + 2] && src[i + 2] !== ' ') {
      const end = findClose(src, '**', i + 2);
      if (end > -1) {
        flush();
        out.push({ t: 'strong', c: parseInline(src.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }
    if (ch === '*' && src[i + 1] !== '*' && src[i + 1] && src[i + 1] !== ' ') {
      const end = findClose(src, '*', i + 1);
      if (end > -1) {
        flush();
        out.push({ t: 'em', c: parseInline(src.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }
    if (ch === '[') {
      const link = parseLink(src, i);
      if (link) {
        flush();
        out.push({ t: 'link', href: link.href, c: parseInline(link.label) });
        i = link.end;
        continue;
      }
    }
    if (ch === 'h' && (i === 0 || /[\s(]/.test(src[i - 1]!))) {
      const m = AUTOLINK.exec(src.slice(i));
      if (m) {
        let url = m[0];
        while (/[.,;:!?)'"]$/.test(url)) url = url.slice(0, -1);
        flush();
        out.push({ t: 'link', href: url, c: [{ t: 'text', v: url }] });
        i += url.length;
        continue;
      }
    }
    text += ch;
    i++;
  }
  flush();
  return out;
}

/** The index of a closing marker that follows a non-space character, outside inline code. */
function findClose(src: string, marker: string, from: number): number {
  let inCode = false;
  for (let k = from; k < src.length; k++) {
    if (src[k] === '`') inCode = !inCode;
    if (inCode || !src.startsWith(marker, k) || src[k - 1] === ' ' || k === from) continue;
    if (marker === '*' && (src[k + 1] === '*' || src[k - 1] === '*')) continue;
    return k;
  }
  return -1;
}

function parseLink(src: string, start: number): { label: string; href: string; end: number } | null {
  let depth = 0;
  let k = start;
  for (; k < src.length; k++) {
    if (src[k] === '[') depth++;
    else if (src[k] === ']' && --depth === 0) break;
  }
  if (k >= src.length || src[k + 1] !== '(') return null;
  const close = src.indexOf(')', k + 2);
  if (close < 0) return null;
  const href = src
    .slice(k + 2, close)
    .trim()
    .split(/\s+/)[0]!;
  return { label: src.slice(start + 1, k), href, end: close + 1 };
}

/** The link target when it is safe to open in the browser; null keeps the label as text. */
export const safeHref = (href: string): string | null => (/^https:\/\/[^\s]+$/i.test(href) ? href : null);

/** The plain text of inline content. */
export function inlineText(c: Inline[]): string {
  return c.map((n) => (n.t === 'text' || n.t === 'code' ? n.v : inlineText(n.c))).join('');
}

/** One line of plain text per paragraph, heading, list item, table row and code line. */
export function blockLines(blocks: Block[]): string[] {
  const out: string[] = [];
  for (const b of blocks) {
    if (b.t === 'heading' || b.t === 'para') out.push(inlineText(b.c));
    else if (b.t === 'list')
      for (const it of b.items) {
        out.push(inlineText(it.c));
        out.push(...blockLines(it.sub));
      }
    else if (b.t === 'table')
      for (const row of [b.head, ...b.rows]) out.push(row.map((cell) => inlineText(cell)).join(', '));
    else if (b.t === 'code') out.push(...b.v.split('\n').filter((l) => l.trim()));
  }
  return out;
}
