import type { BaseInfo, GameData, ModInfo } from '@divbelt/data';
import { BUNDLED_ESSENCES, BUNDLED_WEIGHTS, type EssenceTable, type WeightTable } from './bundled';
import { parseModText, templateKey } from './text';
import type { Affix, BonePart, CraftBase, CraftMod, Lord } from './types';

/** A spawn weight that replaces the game data weight of one mod, with where it came from. */
export interface WeightOverride {
  weight: number;
  /** "community" for estimates gathered by players. */
  source: string;
}

export interface CraftDataOptions {
  overrides?: Record<string, WeightOverride>;
  /** Community spawn weights per item class; the bundled table by default, null for RePoE weights only. */
  weights?: WeightTable | null;
  /** Essence mods per item class; the bundled table by default. */
  essences?: EssenceTable;
}

/** Where the weight of a mod on a base comes from. */
export type WeightSource = 'repoe' | 'table' | 'override';

/** An essence that applies to a base, with the mods it may give there. */
export interface Essence {
  name: string;
  removes: boolean;
  mods: CraftMod[];
}

/** Bundled weight rows whose mod id the loaded game data does not have. */
export interface WeightReport {
  rows: number;
  missing: string[];
}

const DEFENCES = [
  'str_armour',
  'dex_armour',
  'int_armour',
  'str_dex_armour',
  'str_int_armour',
  'dex_int_armour',
  'str_dex_int_armour',
];

/** Table keys for a base, most specific first: "Item Class|defence_tag", then "Item Class". */
export function classKeys(base: CraftBase): string[] {
  const defence = base.tags.find((t) => DEFENCES.includes(t));
  return defence ? [`${base.itemClass}|${defence}`, base.itemClass] : [base.itemClass];
}

const WEAPONS = [
  'One Hand Sword',
  'Two Hand Sword',
  'One Hand Axe',
  'Two Hand Axe',
  'One Hand Mace',
  'Two Hand Mace',
  'Spear',
  'Claw',
  'Dagger',
  'Warstaff',
  'Flail',
  'Wand',
  'Staff',
  'Bow',
  'Crossbow',
  'Sceptre',
  'Talisman',
];
const ARMOUR = ['Body Armour', 'Helmet', 'Gloves', 'Boots', 'Shield', 'Buckler', 'Focus'];
const JEWELLERY = ['Ring', 'Amulet', 'Belt'];

/** The bone part that desecrates each item class. */
export const BONE_PART: Readonly<Record<string, BonePart>> = Object.fromEntries([
  ...WEAPONS.map((c) => [c, 'jawbone' as const]),
  ['Quiver', 'jawbone' as const],
  ...ARMOUR.map((c) => [c, 'rib' as const]),
  ...JEWELLERY.map((c) => [c, 'collarbone' as const]),
]);

/** Item classes the crafting engine models: equipment with prefixes and suffixes. */
export const CRAFTABLE_CLASSES: ReadonlySet<string> = new Set(Object.keys(BONE_PART));

const LORD_TAGS: Readonly<Record<string, Lord>> = {
  ulaman_mod: 'ulaman',
  amanamu_mod: 'amanamu',
  kurgal_mod: 'kurgal',
};

/** Builds the engine's mod from a RePoE mod; null for mods that are not prefixes or suffixes. */
export function toCraftMod(m: ModInfo): CraftMod | null {
  if (m.generation !== 'prefix' && m.generation !== 'suffix') return null;
  if (m.domain !== 'item' && m.domain !== 'desecrated') return null;
  const affix: Affix = m.generation;
  const lines = parseModText(m.text);
  const lordTag = [...m.tags, ...m.spawnWeights.map((w) => w.tag)].find((t) => LORD_TAGS[t]);
  return {
    id: m.id,
    name: m.name,
    affix,
    domain: m.domain,
    groups: m.groups,
    type: m.type,
    level: m.requiredLevel,
    spawnWeights: m.spawnWeights,
    tags: m.tags,
    lines,
    essenceOnly: m.essenceOnly,
    lord: lordTag ? LORD_TAGS[lordTag]! : null,
    family: `${affix}|${m.type}|${lines.map((l) => templateKey(l.template)).join('/')}`,
  };
}

const toCraftBase = (b: BaseInfo): CraftBase => ({
  id: b.id,
  name: b.name,
  itemClass: b.itemClass,
  tags: b.tags,
  dropLevel: b.dropLevel,
  icon: b.icon,
});

/** The first spawn-weight tag the base has decides the weight; no tag means it cannot roll. */
export function spawnWeight(spawnWeights: CraftMod['spawnWeights'], baseTags: readonly string[]): number {
  for (const w of spawnWeights) if (baseTags.includes(w.tag)) return w.weight;
  return 0;
}

/** Mods and bases for crafting, with pools and tiers cached per base. */
export class CraftData {
  private readonly modById = new Map<string, CraftMod>();
  private readonly baseByName = new Map<string, CraftBase>();
  private readonly pools = new Map<string, CraftMod[]>();
  private readonly tiers = new Map<string, Map<string, { tier: number; count: number }>>();
  private readonly overrides: Record<string, WeightOverride>;
  /** The community weight table, or null when only RePoE weights apply. */
  readonly table: WeightTable | null;
  readonly essenceTable: EssenceTable;

  constructor(mods: Iterable<CraftMod>, bases: Iterable<CraftBase>, opts: CraftDataOptions = {}) {
    for (const m of mods) this.modById.set(m.id, m);
    for (const b of bases) if (CRAFTABLE_CLASSES.has(b.itemClass)) this.baseByName.set(b.name, b);
    this.overrides = opts.overrides ?? {};
    this.table = opts.weights === undefined ? BUNDLED_WEIGHTS : opts.weights;
    this.essenceTable = opts.essences ?? BUNDLED_ESSENCES;
  }

  /** Reads the loaded RePoE game data. */
  static fromGameData(g: Pick<GameData, 'mods' | 'bases'>, opts: CraftDataOptions = {}): CraftData {
    const mods: CraftMod[] = [];
    for (const m of g.mods.all()) {
      const c = toCraftMod(m);
      if (c) mods.push(c);
    }
    return new CraftData(mods, g.bases.all().map(toCraftBase), opts);
  }

  mod(id: string): CraftMod | undefined {
    return this.modById.get(id);
  }

  base(name: string): CraftBase | undefined {
    return this.baseByName.get(name);
  }

  /** Bases the engine can craft, by name. */
  bases(): CraftBase[] {
    return [...this.baseByName.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  /** The table weight of a mod on a base; undefined when the class has no table or no row for the mod. */
  private tableWeight(mod: CraftMod, base: CraftBase): number | undefined {
    if (!this.table) return undefined;
    const key = classKeys(base).find((k) => this.table!.classes[k]);
    const cls = key ? this.table.classes[key]! : undefined;
    if (!cls || cls.none?.includes(mod.id)) return undefined;
    return cls.weights?.[mod.id] ?? this.table.defaults[mod.id];
  }

  /** Where the weight of a mod on a base comes from. */
  weightSource(mod: CraftMod, base: CraftBase): WeightSource {
    if (this.overrides[mod.id]) return 'override';
    return this.tableWeight(mod, base) === undefined ? 'repoe' : 'table';
  }

  /**
   * The spawn weight of a mod on a base: an override, else the community table, else the game data rule. A mod
   * the game data does not let roll on the base stays at 0.
   */
  weight(mod: CraftMod, base: CraftBase): number {
    const repoe = spawnWeight(mod.spawnWeights, base.tags);
    if (repoe <= 0) return 0;
    const o = this.overrides[mod.id];
    if (o) return o.weight;
    return this.tableWeight(mod, base) ?? repoe;
  }

  /** True when the weight of the mod on the base comes from a community source, not game data. */
  estimated(modId: string, base: CraftBase): boolean {
    const mod = this.mod(modId);
    return !!mod && this.weightSource(mod, base) !== 'repoe';
  }

  /** Bundled weight rows that name a mod the loaded game data does not have. */
  weightReport(): WeightReport {
    if (!this.table) return { rows: 0, missing: [] };
    const ids = new Set(Object.keys(this.table.defaults));
    for (const c of Object.values(this.table.classes)) {
      for (const id of Object.keys(c.weights ?? {})) ids.add(id);
      for (const id of c.none ?? []) ids.add(id);
    }
    return { rows: ids.size, missing: [...ids].filter((id) => !this.modById.has(id)).sort() };
  }

  /** Essences that apply to the base, each with the mods it may give there. */
  essences(base: CraftBase): Essence[] {
    const keys = classKeys(base);
    const out: Essence[] = [];
    for (const e of this.essenceTable.essences) {
      const listed = e.mods
        .filter((m) => m.classes.some((c) => keys.includes(c)))
        .map((m) => this.mod(m.id))
        .filter((m): m is CraftMod => !!m);
      // a table row names a class page; the game data spawn tags pick the mod that fits the base
      const rolling = listed.filter((m) => spawnWeight(m.spawnWeights, base.tags) > 0);
      const mods = rolling.length ? rolling : listed;
      if (mods.length) out.push({ name: e.name, removes: e.removes, mods });
    }
    return out;
  }

  /** One essence on a base, or undefined when it does not apply. */
  essence(name: string, base: CraftBase): Essence | undefined {
    return this.essences(base).find((e) => e.name === name);
  }

  /** Every mod of a domain that can roll on the base at some item level. */
  pool(base: CraftBase, domain: CraftMod['domain']): CraftMod[] {
    const key = `${base.name}|${domain}`;
    let list = this.pools.get(key);
    if (!list) {
      list = [...this.modById.values()].filter(
        (m) => m.domain === domain && !m.essenceOnly && this.weight(m, base) > 0,
      );
      this.pools.set(key, list);
    }
    return list;
  }

  /** Mods of one family on the base, best tier first. */
  family(base: CraftBase, family: string): CraftMod[] {
    return [...this.pool(base, 'item'), ...this.pool(base, 'desecrated')]
      .filter((m) => m.family === family)
      .sort((a, b) => b.level - a.level || a.id.localeCompare(b.id));
  }

  /** The tier of a mod on the base, 1 being the best, with the number of tiers. */
  tier(modId: string, base: CraftBase): { tier: number; count: number } | null {
    let map = this.tiers.get(base.name);
    if (!map) {
      map = new Map();
      const byFamily = new Map<string, CraftMod[]>();
      for (const m of [...this.pool(base, 'item'), ...this.pool(base, 'desecrated')]) {
        const list = byFamily.get(m.family) ?? [];
        list.push(m);
        byFamily.set(m.family, list);
      }
      for (const list of byFamily.values()) {
        list.sort((a, b) => b.level - a.level || a.id.localeCompare(b.id));
        list.forEach((m, i) => map!.set(m.id, { tier: i + 1, count: list.length }));
      }
      this.tiers.set(base.name, map);
    }
    return map.get(modId) ?? null;
  }
}
