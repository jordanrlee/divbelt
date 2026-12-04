import { parseAdvancedHeader, parseModLine, splitKindMarker, stripMarkup, stripThousands } from './mods';
import {
  ItemParseError,
  type DamageRange,
  type Item,
  type ItemKind,
  type ModKind,
  type ParsedMod,
  type Rarity,
} from './types';

const SEPARATOR = '--------';
const FLAGS: Record<
  string,
  keyof Pick<Item, 'corrupted' | 'mirrored' | 'unidentified' | 'unmodifiable' | 'sanctified'>
> = {
  corrupted: 'corrupted',
  mirrored: 'mirrored',
  unidentified: 'unidentified',
  unmodifiable: 'unmodifiable',
  sanctified: 'sanctified',
};
const WARNING = /^You cannot use this item\b.*stats will be ignored/i;
const USAGE =
  /^(Right click|Place into|Can be used|Can only be|Used to|Shift click|Travel to|Use this|Take this|This is a Support Gem|Socket this|Drag this|Place this|Unstack)/i;
const WEAPON_CLASSES = [
  'claw',
  'dagger',
  'wand',
  'one hand sword',
  'one hand axe',
  'one hand mace',
  'sceptre',
  'spear',
  'flail',
  'bow',
  'staff',
  'staves',
  'two hand sword',
  'two hand axe',
  'two hand mace',
  'quarterstaff',
  'quarterstaves',
  'crossbow',
  'trap',
  'fishing rod',
];
const SOCKET_EFFECT =
  /^((?:Martial |Caster )?Weapons|Armour|Wands or Staves|Bows|Crossbows|Sceptres|Spears|Quarterstaves|Maces|Helmets|Gloves|Boots|Body Armours|Shields|Foci|Bucklers|Rings|Amulets|Belts|Jewellery|Charms|Flasks):\s*(.+)$/;
const FLASK_LINE =
  /^(Lasts (\d+(?:\.\d+)?) Seconds?|Consumes (\d+) of (\d+) Charges on use|Currently has (\d+) Charges?|Recovers (\d+) (\w+) over (\d+(?:\.\d+)?) Seconds?)$/i;
const ARMOUR_CLASSES = [
  'helmet',
  'glove',
  'boot',
  'body armour',
  'shield',
  'buckler',
  'focus',
  'foci',
  'quiver',
];

/** Parses the text the game puts on the clipboard for an item (Ctrl+C or Ctrl+Alt+C). */
export function parseItem(raw: string): Item {
  const lines = raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim());
  const sections: string[][] = [[]];
  for (const l of lines) {
    if (l === SEPARATOR) sections.push([]);
    else if (l) sections.at(-1)!.push(l);
  }
  const blocks = sections.filter((s) => s.length > 0);
  const header = blocks.shift();
  if (!header) throw new ItemParseError('Empty item text.');

  const item = readHeader(header);
  let seenItemLevel = false;
  let explicitTaken = false;
  let group = 0;

  for (const block of blocks) {
    if (block.length === 1 && FLAGS[block[0]!.toLowerCase()]) {
      item[FLAGS[block[0]!.toLowerCase()]!] = true;
      continue;
    }
    if (block[0]!.startsWith('Note:')) {
      item.note = block[0]!.slice(5).trim();
      continue;
    }
    if (block.length === 1 && /^\d+\s+uses?\s+remaining$/i.test(block[0]!)) {
      item.usesRemaining = Number(/^\d+/.exec(block[0]!)![0]);
      continue;
    }
    if (item.kind === 'socketable' && block.every((l) => SOCKET_EFFECT.test(l))) {
      item.socketEffects = block.map((l) => {
        const m = SOCKET_EFFECT.exec(l)!;
        return { target: m[1]!, text: stripMarkup(m[2]!) };
      });
      continue;
    }
    if (block.some((l) => l.startsWith('{') && l.endsWith('}'))) {
      item.advanced = true;
      group = readAdvanced(block, item, group);
      if (block.some((l) => /Prefix|Suffix|Unique Modifier/i.test(l))) explicitTaken = true;
      continue;
    }
    if (readKnownLines(block, item)) {
      if (block.some((l) => /^Item Level:/i.test(l))) seenItemLevel = true;
      continue;
    }
    const markers = block.map((l) => splitKindMarker(l).marker);
    if (markers.every((m) => m !== null && m !== 'fractured' && m !== 'desecrated' && m !== 'crafted')) {
      for (const l of block) {
        const { text, marker } = splitKindMarker(l);
        item.mods.push(parseModLine(text, marker!));
      }
      continue;
    }
    const modBearing = item.rarity === 'magic' || item.rarity === 'rare' || item.rarity === 'unique';
    if (modBearing && !explicitTaken && (seenItemLevel || item.kind === 'jewel') && !item.unidentified) {
      explicitTaken = true;
      for (const l of block) {
        if (USAGE.test(l)) {
          item.description.push(l);
          continue;
        }
        const { text, marker } = splitKindMarker(l);
        const kind: ModKind = marker ?? (item.rarity === 'unique' ? 'unique' : 'explicit');
        item.mods.push(parseModLine(text, kind));
      }
      continue;
    }
    item.description.push(...block);
  }
  return item;
}

function readHeader(header: string[]): Item {
  let itemClass = '';
  let rarityText = '';
  const names: string[] = [];
  for (const l of header) {
    if (/^Item Class:/i.test(l)) itemClass = afterColon(l);
    else if (/^Rarity:/i.test(l)) rarityText = afterColon(l);
    else if (!WARNING.test(l)) names.push(stripMarkup(l));
  }
  if (!rarityText) throw new ItemParseError('Not item text: no "Rarity:" line.');
  if (names.length === 0) throw new ItemParseError('Not item text: no item name.');
  const rarity = toRarity(rarityText);
  const twoNames = names.length >= 2 && (rarity === 'rare' || rarity === 'unique');
  const item: Item = {
    itemClass,
    rarity,
    kind: 'other',
    name: twoNames ? names[0]! : null,
    baseType: twoNames ? names[1]! : names[0]!,
    requirements: {},
    properties: { other: {}, augmented: [] },
    mods: [],
    corrupted: false,
    mirrored: false,
    unidentified: false,
    unmodifiable: false,
    sanctified: false,
    advanced: false,
    description: [],
  };
  item.kind = toKind(item);
  return item;
}

function toRarity(text: string): Rarity {
  const t = text.toLowerCase();
  if (['normal', 'magic', 'rare', 'unique', 'currency', 'gem', 'quest'].includes(t)) return t as Rarity;
  return 'other';
}

/** Classifies an item by its class and rarity. */
export function toKind(item: Pick<Item, 'itemClass' | 'rarity' | 'baseType'>): ItemKind {
  const c = item.itemClass.toLowerCase();
  if (item.rarity === 'gem' || c.includes('gem')) return 'gem';
  if (c.includes('flask')) return 'flask';
  if (c.includes('charm')) return 'charm';
  if (c.includes('jewel') && !c.includes('jewellery')) return 'jewel';
  if (c.includes('waystone')) return 'waystone';
  if (c.includes('tablet')) return 'tablet';
  if (c.includes('relic')) return 'relic';
  if (c.includes('socketable')) return 'socketable';
  if (/fragment|key|splinter|breachstone|logbook|ultimatum|barya|trial coin|vault/.test(c)) return 'fragment';
  if (item.rarity === 'currency' || c.includes('currency') || c.includes('omen')) return 'currency';
  if (/\b(ring|amulet|belt)s?\b/.test(c)) return 'jewellery';
  if (ARMOUR_CLASSES.some((a) => c.includes(a))) return 'armour';
  if (WEAPON_CLASSES.some((w) => c.includes(w))) return 'weapon';
  return 'other';
}

/** Handles property, requirement and info lines; true when every line of the block was one. */
function readKnownLines(block: string[], item: Item): boolean {
  const p = item.properties;
  let all = true;
  let reqBlock = false;
  const gemProps = item.kind === 'gem' && block.some((l) => /^Level:/i.test(l));
  const flaskProps = block.some((l) => FLASK_LINE.test(l));
  for (const [i, raw] of block.entries()) {
    const fl = FLASK_LINE.exec(raw);
    if (fl) {
      if (fl[2]) p.durationSeconds = Number(fl[2]);
      if (fl[3]) p.charges = { ...p.charges, perUse: Number(fl[3]), max: Number(fl[4]) };
      if (fl[5])
        p.charges = { perUse: p.charges?.perUse ?? 0, max: p.charges?.max ?? 0, current: Number(fl[5]) };
      if (fl[6]) {
        p.recovers = { amount: Number(fl[6]), resource: fl[7]! };
        p.durationSeconds = Number(fl[8]);
      }
      continue;
    }
    if (gemProps && i === 0 && !raw.includes(':')) {
      p.gemTags = raw.split(',').map((t) => t.trim());
      continue;
    }
    if (flaskProps && !raw.includes(':')) {
      p.effects = [...(p.effects ?? []), stripMarkup(raw)];
      continue;
    }
    const line = stripThousands(stripMarkup(raw));
    const augmented = /\(augmented\)/i.test(line);
    const clean = line.replace(/\s*\((augmented|unmet|base)\)/gi, '').trim();
    const kv = /^([^:]+):\s*(.*)$/.exec(clean);
    if (/^Requirements:$/i.test(clean)) {
      reqBlock = true;
      continue;
    }
    if (/^Requires:/i.test(clean)) {
      readRequires(clean.slice(9), item);
      continue;
    }
    if (!kv) {
      all = false;
      continue;
    }
    const key = kv[1]!.trim();
    const value = kv[2]!.trim();
    const k = key.toLowerCase();
    if (augmented) p.augmented.push(key);
    if (reqBlock && ['level', 'str', 'dex', 'int', 'strength', 'dexterity', 'intelligence'].includes(k)) {
      const n = toInt(value);
      if (n === undefined) continue;
      if (k === 'level') item.requirements.level = n;
      else item.requirements[k.slice(0, 3) as 'str' | 'dex' | 'int'] = n;
      continue;
    }
    switch (k) {
      case 'item level':
        item.itemLevel = toInt(value);
        break;
      case 'level':
        if (item.kind === 'gem') item.gemLevel = toInt(value);
        else p.other[key] = value;
        break;
      case 'quality':
        p.quality = toNumber(value);
        break;
      case 'armour':
        p.armour = toNumber(value);
        break;
      case 'evasion rating':
        p.evasion = toNumber(value);
        break;
      case 'energy shield':
        p.energyShield = toNumber(value);
        break;
      case 'block chance':
        p.blockChance = toNumber(value);
        break;
      case 'spirit':
        p.spirit = toNumber(value);
        break;
      case 'physical damage':
        p.physicalDamage = toRange(value);
        break;
      case 'elemental damage':
      case 'fire damage':
      case 'cold damage':
      case 'lightning damage': {
        const ranges = value
          .split(',')
          .map((v) => toRange(v))
          .filter((r): r is DamageRange => r !== undefined);
        p.elementalDamage = [...(p.elementalDamage ?? []), ...ranges];
        break;
      }
      case 'chaos damage':
        p.chaosDamage = toRange(value);
        break;
      case 'critical hit chance':
      case 'critical strike chance':
        p.critChance = toNumber(value);
        break;
      case 'attacks per second':
        p.attacksPerSecond = toNumber(value);
        break;
      case 'reload time':
        p.reloadTime = toNumber(value);
        break;
      case 'waystone tier':
      case 'map tier':
        p.waystoneTier = toInt(value);
        break;
      case 'stack size': {
        const m = /^(\d+)\s*\/\s*(\d+)$/.exec(value);
        if (m) item.stack = { size: Number(m[1]), max: Number(m[2]) };
        break;
      }
      case 'sockets':
        item.sockets = { count: (value.match(/\S+/g) ?? []).length, text: value };
        break;
      case 'note':
        item.note = value;
        break;
      default:
        if (/^[A-Z][A-Za-z' ]{1,40}$/.test(key)) p.other[key] = value;
        else all = false;
    }
  }
  return all;
}

function readRequires(text: string, item: Item): void {
  for (const part of text.split(',')) {
    const t = part.trim();
    const lv = /^Level\s+(\d+)/i.exec(t);
    if (lv) {
      item.requirements.level = Number(lv[1]);
      continue;
    }
    const attr = /^(\d+)\s+(Str|Dex|Int)/i.exec(t);
    if (attr) item.requirements[attr[2]!.toLowerCase() as 'str' | 'dex' | 'int'] = Number(attr[1]);
  }
}

function readAdvanced(block: string[], item: Item, group: number): number {
  let header: ReturnType<typeof parseAdvancedHeader> = null;
  for (const raw of block) {
    if (raw.startsWith('{') && raw.endsWith('}')) {
      header = parseAdvancedHeader(raw);
      group++;
      continue;
    }
    if (USAGE.test(raw) || /^\d+\s+uses?\s+remaining$/i.test(raw)) {
      item.description.push(raw);
      continue;
    }
    if (!header) {
      const { text, marker } = splitKindMarker(raw);
      if (marker) item.mods.push(parseModLine(text, marker));
      else item.description.push(raw);
      continue;
    }
    const { text, marker } = splitKindMarker(raw);
    const kind = header.kind === 'explicit' && marker ? marker : header.kind;
    const extra: Partial<ParsedMod> = { group };
    if (header.affix) extra.affix = header.affix;
    item.mods.push(parseModLine(text, kind, extra));
  }
  return group;
}

function afterColon(l: string): string {
  const i = l.indexOf(':');
  return i < 0 ? l.trim() : l.slice(i + 1).trim();
}

function toNumber(v: string): number | undefined {
  const m = /[+-]?\d+(?:\.\d+)?/.exec(v);
  return m ? Number(m[0]) : undefined;
}

function toInt(v: string): number | undefined {
  const n = toNumber(v);
  return n === undefined ? undefined : Math.trunc(n);
}

function toRange(v: string): DamageRange | undefined {
  const m = /(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/.exec(v);
  return m ? { min: Number(m[1]), max: Number(m[2]) } : undefined;
}
