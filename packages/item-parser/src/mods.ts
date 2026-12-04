import type { Affix, ModKind, ParsedMod } from './types';

const NUM = String.raw`[+-]?\d+(?:\.\d+)?`;
const RANGED = new RegExp(String.raw`(${NUM})\((${NUM})-(${NUM})\)`, 'g');
const NUMBER = /(?<![\w.])[+-]?\d+(?:\.\d+)?(?![\w.])/g;
const KIND_SUFFIX = /\s*\((implicit|rune|enchant|desecrated|fractured|crafted)\)\s*$/i;
const EM_DASH = String.fromCharCode(0x2014);

/** Turns game link markup "[Label]" and "[Key|Label]" into the label. */
export function stripMarkup(text: string): string {
  return text.replace(/\[(?:[^\]|]+\|)?([^\]|]+)\]/g, '$1');
}

/** Removes thousands separators in numbers such as "1,234". */
export function stripThousands(text: string): string {
  return text.replace(/(\d),(?=\d{3}\b)/g, '$1');
}

/** The kind marker at the end of a mod line, such as "(rune)", and the line without it. */
export function splitKindMarker(line: string): { text: string; marker: ModKind | null } {
  const m = KIND_SUFFIX.exec(line);
  if (!m) return { text: line, marker: null };
  return { text: line.slice(0, m.index), marker: m[1]!.toLowerCase() as ModKind };
}

/** Parses one mod line into display text, template, values and advanced-copy ranges. */
export function parseModLine(line: string, kind: ModKind, extra: Partial<ParsedMod> = {}): ParsedMod {
  let text = stripThousands(stripMarkup(line.trim()));
  const ranges: Array<[number, number]> = [];
  let hasRanges = false;
  text = text.replace(RANGED, (_all, v: string, lo: string, hi: string) => {
    hasRanges = true;
    ranges.push([Number(lo), Number(hi)]);
    return v;
  });
  const inactive = /\s*\((unmet|reduced)\)\s*$/i.test(text);
  if (inactive) text = text.replace(/\s*\((unmet|reduced)\)\s*$/i, '');
  const values: number[] = [];
  const template = text.replace(NUMBER, (n) => {
    values.push(Number(n));
    return n.startsWith('+') ? '+#' : n.startsWith('-') ? '-#' : '#';
  });
  const mod: ParsedMod = { text, template, kind, values, ...extra };
  if (hasRanges && ranges.length === values.length) mod.ranges = ranges;
  if (inactive) mod.inactive = true;
  return mod;
}

export interface AdvancedHeader {
  kind: ModKind;
  affix?: Affix;
}

/** Reads an advanced-copy header such as '{ Prefix Modifier "Healthy" (Tier: 3) - Life }'. */
export function parseAdvancedHeader(line: string): AdvancedHeader | null {
  const m = /^\{\s*(.+?)\s*\}$/.exec(line.trim());
  if (!m) return null;
  const body = m[1]!;
  const [head, tagText] = splitOnce(body, ` ${EM_DASH} `);
  const tags = tagText
    ? tagText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    : [];
  const name = /"([^"]*)"/.exec(head)?.[1] ?? null;
  const tierMatch = /\((?:Tier|Rank):\s*(\d+)\)/i.exec(head);
  const tier = tierMatch ? Number(tierMatch[1]) : null;
  const h = head.toLowerCase();
  const type = h.includes('prefix') ? 'prefix' : h.includes('suffix') ? 'suffix' : null;
  let kind: ModKind;
  if (h.startsWith('implicit')) kind = 'implicit';
  else if (h.includes('desecrated')) kind = 'desecrated';
  else if (h.includes('fractured')) kind = 'fractured';
  else if (h.includes('crafted')) kind = 'crafted';
  else if (h.includes('unique')) kind = 'unique';
  else if (h.includes('enchant') || h.includes('enhancement')) kind = 'enchant';
  else if (h.includes('modifier')) kind = 'explicit';
  else return null;
  const out: AdvancedHeader = { kind };
  if (type) out.affix = { type, name, tier, tags };
  return out;
}

function splitOnce(s: string, sep: string): [string, string | null] {
  const i = s.indexOf(sep);
  return i < 0 ? [s, null] : [s.slice(0, i), s.slice(i + sep.length)];
}
