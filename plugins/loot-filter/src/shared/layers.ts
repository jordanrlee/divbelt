import { testCondition, type Block, type FilterDoc, type ItemFacts } from '@divbelt/filter';
import { categoryOf, refsOf, resolveRef } from './blocks';
import {
  applyPatch,
  baseList,
  disable,
  formatLine,
  indentOf,
  parseHead,
  setCondition,
  setVisibility,
} from './lines';
import type { BaseOverride, BlockRef, Profile } from './types';

export const HEADER_MARK = '# DivBelt managed filter';
export const OVERRIDE_NOTE = '# DivBelt override';
/** Marks of files written under the old app name ExileKit. */
const LEGACY_HEADER_MARK = '# exilekit managed filter';
export const LEGACY_OVERRIDE_NOTE = '# exilekit override';
const BOM = String.fromCharCode(0xfeff);

/** A parsed base filter with what the layers need, computed once. */
export interface BaseFilter {
  name: string;
  doc: FilterDoc;
  refs: BlockRef[];
  categories: string[];
}

export function baseFilter(name: string, doc: FilterDoc): BaseFilter {
  return { name, doc, refs: refsOf(doc), categories: doc.blocks.map(categoryOf) };
}

export interface Layered {
  /** The managed filter text. */
  text: string;
  /** Lines of each base block after edits; null when tier moves emptied it. */
  heads: Array<string[] | null>;
  edited: boolean[];
  movedIn: number[];
  movedOut: number[];
  stale: number;
  /** Blocks the base overrides add. */
  overrideBlocks: number;
}

/** Item class name of a base, or null when game data does not know it. */
export type ClassOf = (baseType: string) => string | null;

interface Split {
  prefix: string[];
  heads: string[][];
  tails: string[][];
}

function split(doc: FilterDoc): Split {
  const { lines, blocks } = doc;
  const first = blocks[0]?.start ?? lines.length;
  return {
    prefix: lines.slice(0, first),
    heads: blocks.map((b) => lines.slice(b.start, b.end)),
    tails: blocks.map((b, i) => lines.slice(b.end, blocks[i + 1]?.start ?? lines.length)),
  };
}

/** True unless the block's base or class conditions rule the base out. */
export function mayMatch(block: Block, baseType: string, itemClass: string | null): boolean {
  const facts: ItemFacts = { baseType, class: itemClass ?? '', rarity: 'Normal' };
  for (const c of block.conditions) {
    if (c.keyword === 'BaseType' && testCondition(c, facts) === false) return false;
    if (c.keyword === 'Class' && itemClass !== null && testCondition(c, facts) === false) return false;
  }
  return true;
}

const hasEffect = (o: BaseOverride) => o.visibility !== null || Object.keys(o.style).length > 0;

/** A copy of a block that matches only one base, with the override's visibility and style. */
function overrideCopy(head: string[], block: Block, o: BaseOverride): string[] {
  const drop = new Set(block.conditions.filter((c) => c.keyword === 'BaseType').map((c) => c.line));
  const indent = indentOf(head);
  const lead = /^\s*/.exec(head[0]!)![0];
  const lines = [
    `${lead}${o.visibility ?? block.visibility} ${OVERRIDE_NOTE}`,
    `${indent}${formatLine('BaseType', '==', [o.baseType])}`,
    ...head.slice(1).filter((_l, i) => !drop.has(i + 1)),
  ];
  return applyPatch(lines, o.style);
}

function catchAll(o: BaseOverride): string[] {
  const style = Object.entries(o.style)
    .filter((e): e is [string, string[]] => e[1] !== null)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `\t${formatLine(k, null, v)}`);
  return [
    `${o.visibility ?? 'Show'} ${OVERRIDE_NOTE}`,
    `\t${formatLine('BaseType', '==', [o.baseType])}`,
    ...style,
  ];
}

export function headerLines(base: string, profile: string): string[] {
  return [
    `${HEADER_MARK}. Base filter: "${base}". Profile: "${profile}".`,
    '# DivBelt writes this file again on each write; change the profile in DivBelt, not this file.',
  ];
}

/** Layers a profile over a base filter: tier moves, group styles, rule edits, then base overrides. */
export function applyProfile(base: BaseFilter, profile: Profile, classOf: ClassOf): Layered {
  const { doc, refs } = base;
  const { prefix, heads: original, tails } = split(doc);
  const n = doc.blocks.length;
  const heads: Array<string[] | null> = original.map((h) => [...h]);
  const edited = new Array<boolean>(n).fill(false);
  const movedIn = new Array<number>(n).fill(0);
  const movedOut = new Array<number>(n).fill(0);
  let stale = 0;

  // tier moves work on base lists, then rewrite each changed list once
  const lists = new Map<number, string[]>();
  const listOf = (i: number) => {
    let l = lists.get(i);
    if (!l) {
      const found = baseList(doc.blocks[i]!);
      if (!found) return null;
      lists.set(i, (l = [...found.values]));
    }
    return l;
  };
  for (const m of profile.moves) {
    const f = resolveRef(refs, m.from);
    const t = resolveRef(refs, m.to);
    const from = f === null ? null : listOf(f);
    const to = t === null ? null : listOf(t);
    if (f === null || t === null || f === t || !from || !to || !from.includes(m.baseType)) {
      stale++;
      continue;
    }
    from.splice(from.indexOf(m.baseType), 1);
    if (!to.includes(m.baseType)) to.push(m.baseType);
    movedOut[f]!++;
    movedIn[t]!++;
  }
  for (const [i, values] of lists) {
    const found = baseList(doc.blocks[i]!)!;
    if (values.length === found.values.length && values.every((v, k) => v === found.values[k])) continue;
    edited[i] = true;
    heads[i] = values.length ? setCondition(heads[i]!, found.at, '==', values) : null;
  }

  const groups = Object.entries(profile.categories);
  for (const [key, patch] of groups) {
    let hit = false;
    base.categories.forEach((c, i) => {
      if (c !== key) return;
      hit = true;
      if (heads[i]) heads[i] = applyPatch(heads[i]!, patch);
      edited[i] = true;
    });
    if (!hit) stale++;
  }

  for (const e of profile.rules) {
    const i = resolveRef(refs, e.ref);
    if (i === null) {
      stale++;
      continue;
    }
    edited[i] = true;
    let h = heads[i];
    if (!h) continue;
    if (e.visibility) h = setVisibility(h, e.visibility);
    if (e.style) h = applyPatch(h, e.style);
    for (const [at, r] of Object.entries(e.ranges ?? {}))
      h = setCondition(h, Number(at), r.operator, [String(r.value)]);
    heads[i] = h;
  }

  // base overrides go in front of every rule that could catch the base, plus one catch-all at the end
  const before: string[][][] = Array.from({ length: n }, () => []);
  const after: string[][] = [];
  let overrideBlocks = 0;
  const overrides = [...profile.overrides]
    .filter(hasEffect)
    .sort((a, b) => a.baseType.localeCompare(b.baseType));
  const parsed = heads.map((h) => (h ? parseHead(h) : null));
  for (const o of overrides) {
    const cls = classOf(o.baseType);
    parsed.forEach((block, i) => {
      if (!block || block.continues || !mayMatch(block, o.baseType, cls)) return;
      before[i]!.push(overrideCopy(heads[i]!, block, o), ['']);
      overrideBlocks++;
    });
    after.push([''], catchAll(o));
    overrideBlocks++;
  }

  const out: string[] = [...prefix];
  for (let i = 0; i < n; i++) {
    for (const chunk of before[i]!) out.push(...chunk);
    out.push(...(heads[i] ?? disable(original[i]!)), ...tails[i]!);
  }
  if (after.length) {
    const endsWithNewline = out.length > 0 && out[out.length - 1] === '';
    const tail = after.flat();
    if (endsWithNewline) out.splice(out.length - 1, 0, ...tail);
    else out.push(...tail);
  }
  const bom = out[0]?.startsWith(BOM) ?? false;
  if (bom) out[0] = out[0]!.slice(1);
  const header = headerLines(base.name, profile.name);
  if (bom) header[0] = BOM + header[0];
  const text = [...header, ...out].join(doc.eol);
  return { text, heads, edited, movedIn, movedOut, stale, overrideBlocks };
}

/** True when text starts with the managed-file header, so DivBelt wrote it. */
export const isManagedText = (text: string): boolean => {
  const t = text.startsWith(BOM) ? text.slice(1) : text;
  return t.startsWith(HEADER_MARK) || t.startsWith(LEGACY_HEADER_MARK);
};
