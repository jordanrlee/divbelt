import type { ParsedReward, Tier } from './types';

/** Reward names and prefixes that start a new reward inside one OCR line. */
const MARKERS = [
  'Skill\\s*:',
  'Support\\s*:',
  'Rare\\s+Unique\\s+Item',
  'Unique\\s+Helmet',
  'Unique\\s+Gloves',
  'Unique\\s+Boots',
  'Unique\\s+Body\\s+Armou?r',
  'Unique\\s+Quarterstaff',
  'Unique\\s+Staff',
  'Unique\\s+Wand',
  'Unique\\s+Bow',
  'Unique\\s+Crossbow',
  'Unique\\s+One\\s+Hand\\s+Mace',
  'Unique\\s+Two\\s+Hand\\s+Mace',
  'Unique\\s+Sceptre',
  'Unique\\s+Shield',
  'Unique\\s+Focus',
  'Unique\\s+Amulet',
  'Unique\\s+Ring',
  'Unique\\s+Belt',
  'Uncut\\s+Skill\\s+Gem',
  'Uncut\\s+Support\\s+Gem',
  'Uncut\\s+Spirit\\s+Gem',
  '(?:Lesser|Greater|Perfect)\\s+Orb\\s+of\\s+Transmutation',
  '(?:Lesser|Greater|Perfect)\\s+Orb\\s+of\\s+Augmentation',
  '(?:Lesser|Greater|Perfect)\\s+Exalted\\s+Orb',
  '(?:Lesser|Greater|Perfect)\\s+Chaos\\s+Orb',
  '(?:Lesser|Greater|Perfect)\\s+Regal\\s+Orb',
  '(?:Lesser|Greater|Perfect)\\s+Alchemy\\s+Orb',
  '(?:Lesser|Greater|Perfect)\\s+Vaal\\s+Orb',
  '(?:Lesser|Greater|Perfect)\\s+Orb\\s+of\\s+Chance',
  '(?:Lesser|Greater|Perfect)\\s+Chance\\s+Orb',
  'Orb\\s+of\\s+Chance',
  'Orb\\s+of\\s+Transmutation',
  'Orb\\s+of\\s+Augmentation',
  'Orb\\s+of\\s+Alchemy',
  'Exalted\\s+Orb',
  'Chaos\\s+Orb',
  'Regal\\s+Orb',
  'Alchemy\\s+Orb',
  'Vaal\\s+Orb',
  'Divine\\s+Orb',
  'Masterwork\\s+Rune',
  'Prismatic\\s+Alloy',
];

/** A reward start: an optional stack count, then a known name, matched at a word start. */
const MARKER = new RegExp(`\\b(?:\\d+x\\s+)?(?:${MARKERS.join('|')})`, 'gi');

/** Generic rewards that stand for a random item, so no single price fits. */
const GENERIC = [
  /^rare unique item$/i,
  /^unique helmet\b/i,
  /^unique gloves\b/i,
  /^unique boots\b/i,
  /^unique body armou?r\b/i,
  /^uncut skill gem$/i,
  /^uncut spirit gem$/i,
];

/** Panel text that is not a reward, such as the title. */
const IGNORE = [/runeshap/i, /combination/i];

/** Whole-word OCR misreads of the panel text, fixed before parsing. */
const WORD_FIXES: Array<[RegExp, string]> = [
  [/\bRuweshap/gi, 'Runeshap'],
  [/\bCoOiwat10[MN]\b/gi, 'Combination'],
  [/\b(?:I|l|lt)łem\b/g, 'Item'],
  [/\bItern\b/g, 'Item'],
  [/\bltem\b/g, 'Item'],
  [/\bSkl[il]l\b/gi, 'Skill'],
  [/\bSupp0rt\b/gi, 'Support'],
  [/\b0rb\b/g, 'Orb'],
  [/\bOrb Of\b/g, 'Orb of'],
  [/\bgreatwolfs\b/gi, "greatwolf's"],
  [/\bRare Unique I\w+\b/gi, 'Rare Unique Item'],
  [/(Uhtred|Olroth|Medved)[ď']s\b/gi, "$1's"],
];

/** Count characters OCR confuses with digits: O for 0 and I, l or | for 1. */
const DIGIT_LIKE: Record<string, string> = { o: '0', O: '0', i: '1', I: '1', l: '1', L: '1', '|': '1' };

/** Reads a stack count token such as "3", "1O" or "l"; null when it is not a count. */
function countToken(token: string): number | null {
  const fixed = [...token].map((c) => DIGIT_LIKE[c] ?? c).join('');
  if (!/^\d{1,3}$/.test(fixed)) return null;
  // a lone O is a letter far more often than a zero
  if (fixed === '0') return null;
  return Number(fixed);
}

/** Cleans OCR text: quotes, multiplication signs, misread counts and words, and extra spaces. */
export function normalizeText(text: string): string {
  let t = text.replace(/\r/g, '\n').replace(/\t/g, ' ').replace(/[‘’`]/g, "'").replace(/×/g, 'x');
  for (const [re, to] of WORD_FIXES) t = t.replace(re, to);
  // counts with misread digits, a capital X or no space before the name, such as "lOX " or "3xGreater"
  t = t.replace(/(^|[^\w'])([0-9OoIiLl|]{1,3})\s*[xX](?:\s+|(?=[A-Z]))/g, (m, lead: string, tok: string) => {
    const n = countToken(tok);
    return n === null ? m : `${lead}${n}x `;
  });
  t = t.replace(/[•·]\s*:\s*/g, ' Skill: ');
  t = t.replace(/\s*\[1\]\s*$/g, '');
  return t.replace(/[ \t]+/g, ' ').trim();
}

const ignored = (line: string) => line.length < 3 || IGNORE.some((re) => re.test(line));

/** Splits a line where a known reward name starts, so two merged rewards come apart. */
function splitByMarkers(line: string): string[] {
  const starts = [...line.matchAll(MARKER)].map((m) => m.index);
  if (starts.length === 0) return [line.trim()];
  return starts.map((s, i) => line.slice(s, starts[i + 1] ?? line.length).trim()).filter(Boolean);
}

/** Drops symbols around a name and squeezes its spaces. */
function cleanName(name: string): string {
  return name
    .trim()
    .replace(/^[^\w']+/, '')
    .replace(/[^\w'\s-]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tierOf(name: string): Tier | null {
  const m = /^(lesser|greater|perfect)\b/i.exec(name);
  return m ? (m[1]!.toLowerCase() as Tier) : null;
}

export const isGeneric = (name: string): boolean => GENERIC.some((re) => re.test(name.trim()));

/** One reward from a single reward text, such as "3x Greater Exalted Orb". */
function parseOne(text: string, highTier: boolean): ParsedReward | null {
  const m = /^(\d+(?:\.\d+)?)x\s+(.+)$/i.exec(text);
  const count = m ? Math.max(1, Math.round(Number(m[1]))) : 1;
  const name = cleanName(m ? m[2]! : text);
  if (!name || ignored(name)) return null;
  return { raw: text, name, count, tier: tierOf(name), highTier, priceable: !isGeneric(name) };
}

/** The rewards on one row of OCR text; a row can hold more than one when OCR merges them. */
export function parseRow(text: string, highTier = false): ParsedReward[] {
  const t = normalizeText(text);
  if (!t) return [];
  // a count always starts a new reward
  const pieces = t
    .replace(/\b(\d{1,3})x\s+/g, '\n$1x ')
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s && !ignored(s))
    .flatMap(splitByMarkers)
    .filter((s) => !ignored(s));
  const seen = new Set<string>();
  const out: ParsedReward[] = [];
  for (const p of pieces) {
    const key = p.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const r = parseOne(p, highTier);
    if (r) out.push(r);
  }
  return out;
}
