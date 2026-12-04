import type { BuildItem } from './types';

const RARITIES: Record<string, BuildItem['rarity']> = {
  normal: 'Normal',
  magic: 'Magic',
  rare: 'Rare',
  unique: 'Unique',
  relic: 'Relic',
};

/** Header lines of a PoB item that hold data, not mods. */
const DATA_LINE =
  /^(Unique ID|Item Level|Quality|Sockets|Rune|LevelReq|Implicits|Variant|Selected Variant|Has Variants|Prefix|Suffix|Crafted|Radius|Limited to|Catalyst|CatalystQuality|League|Source|Talisman Tier|Requires|Charm Slots|Spirit|Armour|Evasion|Evasion Rating|Energy Shield|Ward|Block|Physical Damage|Elemental Damage|Fire Damage|Cold Damage|Lightning Damage|Chaos Damage|Critical Hit Chance|Attacks per Second|Reload Time|Weapon Range|Item Class|Quality \([^)]*\)|ArmourBasePercentile|EvasionBasePercentile|EnergyShieldBasePercentile|WardBasePercentile|Mirrored|Split|Unidentified)\s*:?/i;

/** Lines that show on the item as properties rather than mods. */
const PROPERTY_LINE =
  /^(Armour|Evasion|Evasion Rating|Energy Shield|Ward|Block|Spirit|Charm Slots|Physical Damage|Elemental Damage|Fire Damage|Cold Damage|Lightning Damage|Chaos Damage|Critical Hit Chance|Attacks per Second|Reload Time|Weapon Range|Radius|Limited to|Quality \([^)]*\))\s*:/i;

/** Replaces each "(a-b)" in a mod line with the value at `range` between a and b; 0.5 when no range is known. */
export function resolveRanges(line: string, range = 0.5): string {
  return line.replace(/\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g, (_m, a: string, b: string) => {
    const lo = Number(a);
    const hi = Number(b);
    const decimals = Math.max(a.split('.')[1]?.length ?? 0, b.split('.')[1]?.length ?? 0);
    const v = lo + (hi - lo) * Math.min(1, Math.max(0, range));
    return decimals ? v.toFixed(decimals) : String(Math.round(v));
  });
}

interface TaggedLine {
  text: string;
  tags: Set<string>;
  range: number | null;
  variants: number[] | null;
}

/** Splits the leading "{tag}" and "{key:value}" markers off a PoB mod line. */
function untag(line: string): TaggedLine {
  const tags = new Set<string>();
  let range: number | null = null;
  let variants: number[] | null = null;
  let rest = line;
  for (let m = /^\{([^}]*)\}/.exec(rest); m; m = /^\{([^}]*)\}/.exec(rest)) {
    const [key, value] = m[1]!.split(':', 2) as [string, string | undefined];
    if (key === 'range' && value !== undefined) range = Number(value);
    else if (key === 'variant' && value !== undefined) variants = value.split(',').map(Number);
    else tags.add(key.toLowerCase());
    rest = rest.slice(m[0].length);
  }
  return { text: rest.trim(), tags, range, variants };
}

/** Reads one item in PoB's text format; `ranges` holds the roll of each mod line by its 1-based index. */
export function parsePobItem(raw: string, ranges: Record<number, number> = {}): BuildItem {
  const lines = raw
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const item: BuildItem = {
    rarity: 'Unknown',
    name: '',
    base: '',
    itemLevel: null,
    quality: null,
    levelReq: null,
    properties: [],
    implicits: [],
    explicits: [],
    enchants: [],
    runes: [],
    socketed: [],
    corrupted: false,
    raw,
  };
  let i = 0;
  const rarity = /^Rarity:\s*(\w+)/i.exec(lines[0] ?? '');
  if (rarity) {
    item.rarity = RARITIES[rarity[1]!.toLowerCase()] ?? 'Unknown';
    i = 1;
  }
  const named = item.rarity === 'Rare' || item.rarity === 'Unique' || item.rarity === 'Relic';
  if (named) item.name = lines[i++] ?? '';
  item.base = lines[i++] ?? '';
  if (!named) item.name = '';

  let implicitCount = 0;
  let selectedVariant: number | null = null;
  let modIndex = 0;
  let inMods = false;
  for (; i < lines.length; i++) {
    const line = lines[i]!;
    if (!inMods) {
      const sel = /^Selected Variant:\s*(\d+)/i.exec(line);
      if (sel) selectedVariant = Number(sel[1]);
      const imp = /^Implicits:\s*(\d+)/i.exec(line);
      if (imp) {
        implicitCount = Number(imp[1]);
        inMods = true;
        continue;
      }
      const lvl = /^Item Level:\s*(\d+)/i.exec(line);
      if (lvl) item.itemLevel = Number(lvl[1]);
      const q = /^Quality:\s*\+?(\d+)/i.exec(line);
      if (q) item.quality = Number(q[1]);
      const req = /^(?:LevelReq|Requires Level):\s*(\d+)/i.exec(line);
      if (req) item.levelReq = Number(req[1]);
      const rune = /^Rune:\s*(.+)$/i.exec(line);
      if (rune) item.socketed.push(rune[1]!.trim());
      if (PROPERTY_LINE.test(line)) item.properties.push(line);
      if (/^Corrupted$/i.test(line)) item.corrupted = true;
      if (DATA_LINE.test(line) || /^Corrupted$/i.test(line)) continue;
      // an item without an "Implicits:" line starts its mods at the first other line
      inMods = true;
    }
    if (/^Corrupted$/i.test(line)) {
      item.corrupted = true;
      continue;
    }
    if (PROPERTY_LINE.test(line)) {
      item.properties.push(line);
      continue;
    }
    if (DATA_LINE.test(line) && !/^\{/.test(line)) continue;
    const t = untag(line);
    modIndex++;
    if (t.variants && selectedVariant !== null && !t.variants.includes(selectedVariant)) continue;
    const text = resolveRanges(t.text, t.range ?? ranges[modIndex] ?? 0.5);
    if (!text) continue;
    if (t.tags.has('rune')) item.runes.push(text);
    else if (t.tags.has('enchant')) item.enchants.push(text);
    else if (modIndex <= implicitCount || t.tags.has('implicit')) item.implicits.push(text);
    else item.explicits.push(text);
  }
  return item;
}

/** Every mod line of an item, runes and enchants included. */
export const allMods = (item: BuildItem): string[] => [
  ...item.enchants,
  ...item.runes,
  ...item.implicits,
  ...item.explicits,
];
