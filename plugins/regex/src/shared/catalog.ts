import { hashNumbers, stripTags, template, uniqueTokens } from './tokens';

/** The parts of a game data mod the catalog reads. */
export interface ModSource {
  id: string;
  name: string;
  domain: string;
  generation: string;
  text: string;
  spawnWeights: ReadonlyArray<{ tag: string; weight: number }>;
}

/** The parts of a game data base item the catalog reads. */
export interface BaseSource {
  name: string;
  itemClass: string;
  tags: readonly string[];
}

/** One mod the user can pick, with the search fragment that finds it. */
export interface ModOption {
  key: string;
  /** The main line with "#" for each number, such as "Monsters deal #% of Damage as Extra Fire". */
  text: string;
  affix: 'prefix' | 'suffix';
  token: string;
  /** True when the first number comes before the fragment, null when the line has no number. */
  numberFirst: boolean | null;
  /** Lowest and highest roll of the first number over all tiers. */
  range: [number, number] | null;
  /** Spawn tags that let the mod roll, such as a tablet type. */
  tags: string[];
}

export interface TabletType {
  tag: string;
  label: string;
  /** The first word of the base name, such as "breach". */
  word: string;
}

export interface Catalog {
  waystone: ModOption[];
  tablet: ModOption[];
  tabletTypes: TabletType[];
  relic: ModOption[];
}

export const EMPTY_CATALOG: Catalog = { waystone: [], tablet: [], tabletTypes: [], relic: [] };

const RARITY_LINES = [
  'Rarity: Normal',
  'Rarity: Magic',
  'Rarity: Rare',
  'Rarity: Unique',
  'Corrupted',
  'Unidentified',
];

/** Item header lines a waystone shows besides its mods. */
export const WAYSTONE_NOISE = [
  ...RARITY_LINES,
  'Item Class: Waystones',
  'Waystone (Tier 1)',
  'Waystone Tier: 1',
  'Item Level: 1',
  'Revives Available: 1',
  'Monster Pack Size: +1%',
  'Magic Monsters: +1%',
  'Rare Monsters: +1%',
  'Item Rarity: +1%',
  'Waystone Drop Chance: +1%',
  'Delirious',
  'Can be used in a Map Device, allowing you to enter a Map. Waystones can only be used once.',
];

/** Item header lines a tablet shows besides its mods. */
export const TABLET_NOISE = [
  ...RARITY_LINES,
  'Item Class: Tablet',
  'Item Level: 1',
  '1 uses remaining',
  'Can be used in a completed Tower on your Atlas to influence surrounding Maps. Tablets are consumed once placed into a Tower.',
];

/** Item header lines a relic shows besides its mods. */
export const RELIC_NOISE = [
  ...RARITY_LINES,
  'Item Class: Relics',
  'Item Level: 1',
  'Place this item on the Altar at the start of a Trial of the Sekhemas to apply its bonuses.',
];

const firstRange = (line: string): [number, number] | null => {
  const m = /\((-?[\d.]+)-(-?[\d.]+)\)|(-?[\d.]+)/.exec(stripTags(line));
  if (!m) return null;
  const a = Number(m[1] ?? m[3]);
  const b = Number(m[2] ?? m[3]);
  return [Math.min(a, b), Math.max(a, b)];
};

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Groups the rolling prefix and suffix mods of one domain by main line and gives each a unique fragment. */
export function modOptions(
  mods: readonly ModSource[],
  domain: string,
  noise: readonly string[],
  keep: (m: ModSource) => boolean = () => true,
): ModOption[] {
  const groups = new Map<string, { mods: ModSource[]; lines: string[]; display: string }>();
  for (const m of mods) {
    if (m.domain !== domain || (m.generation !== 'prefix' && m.generation !== 'suffix')) continue;
    if (!m.text.trim() || !keep(m)) continue;
    const lines = m.text.split('\n').filter((l) => l.trim());
    const key = template(lines[0]!);
    const g = groups.get(key);
    if (g) {
      g.mods.push(m);
      if (m.name) g.lines.push(m.name);
    } else {
      const display = hashNumbers(stripTags(lines[0]!));
      groups.set(key, { mods: [m], lines: [...lines, ...(m.name ? [m.name] : [])], display });
    }
  }
  const list = [...groups.entries()];
  const tokens = uniqueTokens(
    list.map(([, g]) => ({ lines: g.lines })),
    noise,
  );
  return list
    .map(([key, g], i): ModOption => {
      const tok = tokens[i]!;
      const hash = key.indexOf('#');
      let range: [number, number] | null = null;
      for (const m of g.mods) {
        const r = firstRange(m.text.split('\n')[0]!);
        if (r) range = range ? [Math.min(range[0], r[0]), Math.max(range[1], r[1])] : r;
      }
      const tags = new Set<string>();
      for (const m of g.mods) for (const w of m.spawnWeights) if (w.weight > 0) tags.add(w.tag);
      return {
        key: `${domain}:${key}`,
        text: capital(g.display),
        affix: g.mods[0]!.generation as 'prefix' | 'suffix',
        token: tok.text,
        numberFirst: hash < 0 || tok.exact ? null : hash < tok.at,
        range: hash < 0 ? null : range,
        tags: [...tags].sort(),
      };
    })
    .sort((a, b) => a.affix.localeCompare(b.affix) || a.text.localeCompare(b.text));
}

/** Tablet bases, used when the game data leaves them out of its base list. */
export const KNOWN_TABLETS: readonly BaseSource[] = [
  ['Abyss', 'abyss'],
  ['Breach', 'breach'],
  ['Delirium', 'delirium'],
  ['Expedition', 'expedition'],
  ['Irradiated', 'generic'],
  ['Overseer', 'map_boss'],
  ['Ritual', 'ritual'],
  ['Temple', 'incursion'],
].map(([name, tag]) => ({
  name: `${name} Tablet`,
  itemClass: 'TowerAugmentation',
  tags: [`tower_augment_${tag}`],
}));

/** Relic bases, used when the game data leaves them out of its base list. */
export const KNOWN_RELICS: readonly BaseSource[] = [
  'Urn',
  'Amphora',
  'Vase',
  'Seal',
  'Coffer',
  'Tapestry',
  'Incense',
].map((name) => ({ name: `${name} Relic`, itemClass: 'Relic', tags: [] }));

/** Builds the waystone, tablet and relic mod lists from game data. */
export function buildCatalog(mods: readonly ModSource[], bases: readonly BaseSource[]): Catalog {
  const found = bases.filter((b) => b.itemClass === 'TowerAugmentation');
  const tabletBases = found.length ? found : KNOWN_TABLETS;
  const tabletTypes = tabletBases
    .map((b): TabletType | null => {
      const tag = b.tags.find((t) => t.startsWith('tower_augment_'));
      const word = b.name.split(' ')[0]?.toLowerCase() ?? '';
      return tag && word ? { tag, label: b.name, word } : null;
    })
    .filter((t): t is TabletType => t !== null)
    .sort((a, b) => a.label.localeCompare(b.label));
  const relics = bases.filter((b) => b.itemClass === 'Relic');
  const relicNames = (relics.length ? relics : KNOWN_RELICS).map((b) => b.name);
  return {
    waystone: modOptions(mods, 'area', WAYSTONE_NOISE),
    tablet: modOptions(mods, 'tablet', [...TABLET_NOISE, ...tabletBases.map((b) => b.name)]),
    tabletTypes,
    relic: modOptions(mods, 'sanctum_relic', [...RELIC_NOISE, ...relicNames]),
  };
}
