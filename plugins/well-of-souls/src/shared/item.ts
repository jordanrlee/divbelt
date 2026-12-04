import type { BonePart } from './types';

/** Item class names of the game for each category word; categories name the item, classes name pools. */
const CLASS_CATEGORY: Record<string, string> = {
  crossbow: 'Crossbow',
  quarterstave: 'Quarterstaff',
  stave: 'Staff',
  staff: 'Staff',
  'one hand mace': 'One Handed Mace',
  'two hand mace': 'Two Handed Mace',
  'one hand axe': 'One Handed Axe',
  'two hand axe': 'Two Handed Axe',
  'one hand sword': 'One Handed Sword',
  'two hand sword': 'Two Handed Sword',
  helmet: 'Helmet',
  glove: 'Gloves',
  boot: 'Boots',
  amulet: 'Amulet',
  ring: 'Ring',
  belt: 'Belt',
  quiver: 'Quiver',
  bow: 'Bow',
  wand: 'Wand',
  sceptre: 'Sceptre',
  spear: 'Spear',
  mace: 'Mace',
  axe: 'Axe',
  sword: 'Sword',
  flail: 'Flail',
  dagger: 'Dagger',
  claw: 'Claw',
  talisman: 'Talisman',
};

/** Words that name a category anywhere in the text, tried in order. */
const KEYWORDS: ReadonlyArray<[string, RegExp]> = [
  ['Body Armour', /\bBody\s+Armou?r\b/i],
  ['Quarterstaff', /\bQuarter\s*staff\b|\bWarstaff\b/i],
  ['Two Handed Mace', /\bTwo\s+Hand(?:ed)?\s+Mace\b/i],
  ['One Handed Mace', /\bOne\s+Hand(?:ed)?\s+Mace\b/i],
  ['Two Handed Axe', /\bTwo\s+Hand(?:ed)?\s+Axe\b/i],
  ['One Handed Axe', /\bOne\s+Hand(?:ed)?\s+Axe\b/i],
  ['Two Handed Sword', /\bTwo\s+Hand(?:ed)?\s+Sword\b/i],
  ['One Handed Sword', /\bOne\s+Hand(?:ed)?\s+Sword\b/i],
  ['Shield', /\bShields?\b/i],
  ['Buckler', /\bBucklers?\b/i],
  ['Focus', /\bFocus\b|\bFoci\b/i],
  ['Claw', /\bClaws?\b/i],
  ['Crossbow', /\bCross\s*bow\b/i],
  ['Sceptre', /\bScept(?:re|er)\b/i],
  ['Staff', /\bStaff\b|\bStave\b/i],
  ['Boots', /\bBoots?\b/i],
  ['Gloves', /\bGloves?\b|\bGauntlets?\b/i],
  ['Helmet', /\bHelmets?\b|\bHelms?\b/i],
  ['Amulet', /\bAmulets?\b/i],
  ['Ring', /\bRings?\b/i],
  ['Belt', /\bBelts?\b/i],
  ['Quiver', /\bQuivers?\b/i],
  ['Bow', /\bBows?\b/i],
  ['Wand', /\bWands?\b/i],
  ['Spear', /\bSpears?\b/i],
  ['Mace', /\bMaces?\b/i],
  ['Axe', /\bAxes?\b/i],
  ['Sword', /\bSwords?\b/i],
  ['Flail', /\bFlails?\b/i],
  ['Dagger', /\bDaggers?\b/i],
  ['Talisman', /\bTalismans?\b/i],
];

/** The jewel category named by a line of its own, or "Jewel". */
function jewelCategory(text: string): string {
  const lost = /^\s*(Time-Lost (?:Ruby|Emerald|Sapphire|Diamond))\s*$/im.exec(text);
  if (lost) return lost[1]!;
  if (/^\s*Timeless Jewel\s*$/im.test(text)) return 'Time-Lost Jewel';
  const gem = /^\s*(Ruby|Emerald|Sapphire|Diamond)(?: Jewel)?\s*$/im.exec(text);
  if (!gem) return 'Jewel';
  const g = gem[1]!;
  return `${g[0]!.toUpperCase()}${g.slice(1).toLowerCase()} Jewel`;
}

/** The item category named in item text: the "Item Class" line, a jewel name, or a type word; null when none. */
export function detectCategory(text: string): string | null {
  if (!text.trim()) return null;
  const cls = /^\s*Item Class\s*:\s*([^\r\n]+)/im.exec(text);
  if (cls) {
    let name = cls[1]!.trim();
    const lower = name.toLowerCase();
    if (lower === 'jewels' || lower === 'jewel') return jewelCategory(text);
    if (lower === 'body armours' || lower === 'body armors') return 'Body Armour';
    if (lower === 'shields') return 'Shield';
    if (lower === 'bucklers') return 'Buckler';
    if (lower === 'foci') return 'Focus';
    if (name.length > 1 && lower.endsWith('s')) name = name.slice(0, -1);
    const hit = CLASS_CATEGORY[name.toLowerCase()];
    if (hit) return hit;
  }
  const jewel = jewelCategory(text);
  if (jewel !== 'Jewel') return jewel;
  const words = text.replace(/[^A-Za-z]+/g, ' ').trim();
  for (const [category, re] of KEYWORDS) if (re.test(words)) return category;
  return null;
}

const CATEGORY_CLASSES: Record<string, string[]> = {
  'time-lost ruby': ['Time-Lost Ruby Jewels'],
  'time-lost emerald': ['Time-Lost Emerald Jewels'],
  'time-lost sapphire': ['Time-Lost Sapphire Jewels'],
  'time-lost diamond': ['Time-Lost Diamond Jewels'],
  'time-lost jewel': [
    'Time-Lost Ruby Jewels',
    'Time-Lost Emerald Jewels',
    'Time-Lost Sapphire Jewels',
    'Time-Lost Diamond Jewels',
  ],
  'ruby jewel': ['Ruby Jewels'],
  'emerald jewel': ['Emerald Jewels'],
  'sapphire jewel': ['Sapphire Jewels'],
  'diamond jewel': ['Diamond Jewels'],
  jewel: ['Ruby Jewels', 'Emerald Jewels', 'Sapphire Jewels', 'Diamond Jewels'],
  amulet: ['Amulets'],
  ring: ['Rings'],
  belt: ['Belts'],
  boots: ['Boots'],
  gloves: ['Gloves'],
  helmet: ['Helmets'],
  'body armour': ['Body Armours'],
  quiver: ['Quivers'],
  bow: ['Bows'],
  crossbow: ['Crossbows'],
  trap: ['Traps'],
  wand: ['Wands'],
  sceptre: ['Sceptres'],
  staff: ['Staves'],
  quarterstaff: ['Quarterstaves'],
  spear: ['Spears'],
  talisman: ['Talismans'],
  mace: ['One Hand Maces', 'Two Hand Maces'],
  'one handed mace': ['One Hand Maces'],
  'two handed mace': ['Two Hand Maces'],
  axe: ['One Hand Axes', 'Two Hand Axes'],
  'one handed axe': ['One Hand Axes'],
  'two handed axe': ['Two Hand Axes'],
  sword: ['One Hand Swords', 'Two Hand Swords'],
  'one handed sword': ['One Hand Swords'],
  'two handed sword': ['Two Hand Swords'],
  flail: ['Flails'],
  dagger: ['Daggers'],
  claw: ['Claws'],
  shield: ['Shields'],
  buckler: ['Bucklers'],
  focus: ['Foci'],
};

/** The pool item classes of a category; empty when the category is unknown. */
export const categoryClasses = (category: string | null): string[] =>
  category ? (CATEGORY_CLASSES[category.trim().toLowerCase()] ?? []) : [];

/** The defence tag named by the defence lines of item text, such as "str_int_armour"; "" when none. */
export function detectDefence(text: string): string {
  const ar = /\bArmou?r\s*:\s*\d+/i.test(text);
  const ev = /\bEvasion(?:\s+Rating)?\s*:\s*\d+/i.test(text);
  const es = /\bEnergy\s+Shield\s*:\s*\d+/i.test(text);
  const parts = [ar && 'str', ev && 'dex', es && 'int'].filter(Boolean);
  return parts.length ? `${parts.join('_')}_armour` : '';
}

/** The item level in item text, allowing common OCR misreads of "Item". */
export function detectItemLevel(text: string): number | null {
  const m = /(?:Item|ltem|Itern)\s*Level\s*:?\s*(\d{1,3})/i.exec(text);
  return m ? Number(m[1]) : null;
}

export const DEFENCE_NAMES: Record<string, string> = {
  str_armour: 'Armour',
  dex_armour: 'Evasion',
  int_armour: 'Energy Shield',
  str_dex_armour: 'Armour and Evasion',
  str_int_armour: 'Armour and Energy Shield',
  dex_int_armour: 'Evasion and Energy Shield',
  str_dex_int_armour: 'Armour, Evasion and Energy Shield',
};

/** The bone part that desecrates items of a pool class. */
export function bonePart(itemClass: string | null): BonePart | null {
  if (!itemClass) return null;
  const c = itemClass.toLowerCase();
  if (c.includes('jewel')) return 'Cranium';
  if (/ring|amulet|belt/.test(c)) return 'Collarbone';
  if (/armour|helmet|glove|boot|shield|buckler|foci/.test(c)) return 'Rib';
  return 'Jawbone';
}

/** The singular name of a pool class for display, such as "Body Armour" for "Body Armours". */
export function className(itemClass: string): string {
  const special: Record<string, string> = {
    Foci: 'Focus',
    Staves: 'Staff',
    Quarterstaves: 'Quarterstaff',
    Boots: 'Boots',
    Gloves: 'Gloves',
  };
  if (special[itemClass]) return special[itemClass];
  if (itemClass.endsWith('Jewels')) return itemClass.slice(0, -1);
  return itemClass.endsWith('s') ? itemClass.slice(0, -1) : itemClass;
}

/** A base type the item header can name. */
export interface BaseName {
  id: string;
  name: string;
}

const letters = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Edit distance of two strings, giving up above `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      low = Math.min(low, v);
    }
    if (low > max) return max + 1;
    prev = cur;
  }
  return prev[b.length]!;
}

/** The base a header line names: exactly, inside a magic item name, or within a few OCR misreads. */
export function findBase(lines: string[], bases: BaseName[]): BaseName | null {
  const byName = new Map(bases.map((b) => [letters(b.name), b]));
  const longest = [...byName.keys()].filter((n) => n.length >= 4).sort((a, b) => b.length - a.length);
  const read = lines.map(letters).filter((l) => l.length >= 3);
  for (const l of read) {
    const exact = byName.get(l);
    if (exact) return exact;
  }
  for (const l of read) for (const n of longest) if (` ${l} `.includes(` ${n} `)) return byName.get(n)!;
  let best: BaseName | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const l of read)
    for (const [n, b] of byName) {
      const max = Math.max(1, Math.floor(n.length / 8));
      const d = editDistance(l, n, max);
      if (d <= max && d < bestD) {
        best = b;
        bestD = d;
      }
    }
  return best;
}
