import { searchText } from './keys';
import { blockLines, inlineText, parseMarkdown, type Block } from './markdown';

export interface Guide {
  /** The file name without ".md", such as "price-check". */
  id: string;
  title: string;
  /** The first sentence of the first paragraph. */
  summary: string;
  /** The guide without its title heading. */
  blocks: Block[];
  /** Plain text lines for search and snippets. */
  lines: string[];
}

export interface Snippet {
  before: string;
  match: string;
  after: string;
}

export interface SearchHit {
  guide: Guide;
  score: number;
  /** How often the search words occur in the guide. */
  count: number;
  snippet: Snippet | null;
}

const firstSentence = (s: string) => {
  const m = /^(.+?[.!?])(\s|$)/.exec(s);
  return (m ? m[1]! : s).trim();
};

/** Builds a guide from its Markdown; the first level-one heading is its title. */
export function guideFromMarkdown(id: string, markdown: string): Guide {
  const all = parseMarkdown(markdown);
  const titleAt = all.findIndex((b) => b.t === 'heading' && b.level === 1);
  const titleBlock = titleAt >= 0 ? all[titleAt] : undefined;
  const title = titleBlock && titleBlock.t === 'heading' ? inlineText(titleBlock.c).trim() : id;
  const blocks = all.filter((_b, k) => k !== titleAt);
  const para = blocks.find((b) => b.t === 'para');
  return {
    id,
    title,
    summary: para && para.t === 'para' ? firstSentence(inlineText(para.c)) : '',
    blocks,
    lines: blockLines(blocks)
      .filter((l) => !l.startsWith('{{hotkeys:'))
      .map(searchText),
  };
}

/** Builds the guide list from Markdown files keyed by path, sorted by title. */
export function buildGuides(files: Record<string, string>): Guide[] {
  return Object.entries(files)
    .map(([path, md]) => guideFromMarkdown(path.replace(/^.*[\\/]/, '').replace(/\.md$/i, ''), md))
    .sort((a, b) => a.title.localeCompare(b.title));
}

/** Splits a query into lower-case words. */
export const queryWords = (query: string): string[] => query.toLowerCase().split(/\s+/).filter(Boolean);

const countOf = (hay: string, word: string) => {
  let n = 0;
  for (let k = hay.indexOf(word); k > -1; k = hay.indexOf(word, k + word.length)) n++;
  return n;
};

const SNIP_BEFORE = 40;
const SNIP_AFTER = 90;

/** The part of a line around the first word found, with ellipses where it is cut. */
export function snippetFor(line: string, word: string): Snippet | null {
  const at = line.toLowerCase().indexOf(word);
  if (at < 0) return null;
  const from = Math.max(0, at - SNIP_BEFORE);
  const to = Math.min(line.length, at + word.length + SNIP_AFTER);
  return {
    before: `${from > 0 ? '...' : ''}${line.slice(from, at)}`,
    match: line.slice(at, at + word.length),
    after: `${line.slice(at + word.length, to)}${to < line.length ? '...' : ''}`,
  };
}

/** Guides that contain every word of the query, best first; an empty query lists all guides. */
export function searchGuides(guides: Guide[], query: string): SearchHit[] {
  const words = queryWords(query);
  if (words.length === 0) return guides.map((guide) => ({ guide, score: 0, count: 0, snippet: null }));
  const hits: SearchHit[] = [];
  for (const guide of guides) {
    const title = guide.title.toLowerCase();
    const body = guide.lines.join('\n').toLowerCase();
    if (!words.every((w) => title.includes(w) || body.includes(w))) continue;
    const count = words.reduce((n, w) => n + countOf(body, w), 0);
    const titleWords = words.filter((w) => title.includes(w)).length;
    const score = (titleWords === words.length ? 1000 : 0) + titleWords * 100 + count;
    // the snippet comes from the line that holds the most search words
    let best: string | null = null;
    let bestN = 0;
    for (const line of guide.lines) {
      const l = line.toLowerCase();
      const n = words.filter((w) => l.includes(w)).length;
      if (n > bestN) {
        best = line;
        bestN = n;
      }
    }
    const word = best ? words.find((w) => best!.toLowerCase().includes(w))! : '';
    hits.push({ guide, score, count, snippet: best ? snippetFor(best, word) : null });
  }
  return hits.sort((a, b) => b.score - a.score || a.guide.title.localeCompare(b.guide.title));
}

// tools whose guide file has another name than the tool id
const GUIDE_OF_TOOL: Record<string, string> = { claude: 'claude-access' };

/** The guide id of an app window page such as "tool:notes/notes"; null for app pages and Help itself. */
export function guideIdForPage(page: string): string | null {
  const m = /^tool:([^/]+)\//.exec(page);
  if (!m || m[1] === 'help') return null;
  return GUIDE_OF_TOOL[m[1]!] ?? m[1]!;
}
