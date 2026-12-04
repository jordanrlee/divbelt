import { inlineText, type Block, type Inline } from './markdown';

/** A key placeholder `{{key:<plugin id>/<action id>}}` or a show-me placeholder `{{show:<test id>}}` in a guide. */
const PLACEHOLDER = /\{\{(?:key:([\w-]+\/[\w-]+)|show:([\w-]+))\}\}/g;
/** A paragraph that is only `{{hotkeys:<plugin id>}}` lists every key of that tool. */
const HOTKEYS = /^\{\{hotkeys:([\w-]+)\}\}$/;

export type KeyPart = string | { key: string } | { show: string };

/** Splits text into plain parts, key placeholders and show-me placeholders. */
export function splitKeys(text: string): KeyPart[] {
  const out: KeyPart[] = [];
  let at = 0;
  for (const m of text.matchAll(PLACEHOLDER)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push(m[1] ? { key: m[1] } : { show: m[2]! });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** The tool id of a `{{hotkeys:...}}` paragraph; null for any other block. */
export function hotkeyListOf(block: Block): string | null {
  if (block.t !== 'para') return null;
  return HOTKEYS.exec(inlineText(block.c).trim())?.[1] ?? null;
}

const walkInline = (nodes: Inline[], visit: (text: string) => void): void => {
  for (const n of nodes) {
    if (n.t === 'text') visit(n.v);
    else if (n.t === 'strong' || n.t === 'em' || n.t === 'link') walkInline(n.c, visit);
  }
};

const walkBlocks = (blocks: Block[], visit: (text: string) => void): void => {
  for (const b of blocks) {
    if (b.t === 'para' || b.t === 'heading') walkInline(b.c, visit);
    else if (b.t === 'list')
      for (const it of b.items) {
        walkInline(it.c, visit);
        walkBlocks(it.sub, visit);
      }
    else if (b.t === 'table')
      for (const row of [b.head, ...b.rows]) for (const cell of row as Inline[][]) walkInline(cell, visit);
  }
};

/** Every action id (`plugin/action`) a guide names with a key placeholder. */
export function keyIdsOf(blocks: Block[]): string[] {
  const ids = new Set<string>();
  walkBlocks(blocks, (t) => {
    for (const p of splitKeys(t)) if (typeof p !== 'string' && 'key' in p) ids.add(p.key);
  });
  return [...ids];
}

/** Every test id a guide points at with a show-me placeholder. */
export function showIdsOf(blocks: Block[]): string[] {
  const ids = new Set<string>();
  walkBlocks(blocks, (t) => {
    for (const p of splitKeys(t)) if (typeof p !== 'string' && 'show' in p) ids.add(p.show);
  });
  return [...ids];
}

/** Every tool id a guide lists with a `{{hotkeys:...}}` paragraph. */
export function hotkeyListIdsOf(blocks: Block[]): string[] {
  return blocks.map(hotkeyListOf).filter((id): id is string => id !== null);
}

/** Plain text for search: a key placeholder reads "hotkey" and a show-me placeholder is dropped. */
export const searchText = (text: string): string =>
  text.replace(PLACEHOLDER, (_m, key?: string) => (key ? 'hotkey' : '')).replace(/\s+$/, '');
