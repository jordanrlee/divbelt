import type { RawBaseItem, RawMod, RawUnique } from './types';

export interface BaseInfo {
  id: string;
  name: string;
  itemClass: string;
  /** The RePoE mod domain of the base, such as "item", "flask" or "misc". */
  domain: string;
  tags: string[];
  dropLevel: number;
  implicits: string[];
  width: number;
  height: number;
  requirements: { level: number; str: number; dex: number; int: number } | null;
  properties: Record<string, unknown>;
  icon: string | null;
}

const BASE_DOMAINS = new Set(['item', 'flask', 'misc', 'tablet', 'sanctum_relic']);

/** Lookups over released item bases: by exact name and by the base inside a magic item's name. */
export class BaseIndex {
  private readonly byName = new Map<string, BaseInfo>();
  /** Bases only uniques use, such as the Timeless Jewel; kept out of lookups by name. */
  private readonly uniqueOnly = new Map<string, BaseInfo>();
  /** Names sorted longest first, so "Ultimate Life Flask" wins over "Life Flask". */
  private readonly names: string[];

  constructor(bases: Record<string, RawBaseItem>) {
    for (const [id, b] of Object.entries(bases)) {
      if (!BASE_DOMAINS.has(b.domain) || !b.name) continue;
      const into =
        b.release_state === 'released'
          ? this.byName
          : b.release_state === 'unique_only'
            ? this.uniqueOnly
            : null;
      if (!into || into.has(b.name)) continue;
      into.set(b.name, {
        id,
        name: b.name,
        itemClass: b.item_class,
        domain: b.domain,
        tags: b.tags,
        dropLevel: b.drop_level,
        implicits: b.implicits,
        width: b.inventory_width,
        height: b.inventory_height,
        requirements: b.requirements
          ? {
              level: b.requirements.level,
              str: b.requirements.strength,
              dex: b.requirements.dexterity,
              int: b.requirements.intelligence,
            }
          : null,
        properties: b.properties,
        icon: b.visual_identity?.dds_file ?? null,
      });
    }
    this.names = [...this.byName.keys()].sort((a, b) => b.length - a.length);
  }

  get size(): number {
    return this.byName.size;
  }

  get(name: string): BaseInfo | undefined {
    return this.byName.get(name);
  }

  /** The base of a unique: a released base, or one only uniques use. */
  forUnique(name: string): BaseInfo | undefined {
    return this.byName.get(name) ?? this.uniqueOnly.get(name);
  }

  /** Finds the base named inside a magic item name such as "Healthy Ruby Ring of the Lynx". */
  fromMagicName(fullName: string): BaseInfo | undefined {
    const exact = this.byName.get(fullName);
    if (exact) return exact;
    for (const n of this.names) {
      const i = fullName.indexOf(n);
      if (i < 0) continue;
      const before = fullName[i - 1];
      const after = fullName[i + n.length];
      if ((before === undefined || before === ' ') && (after === undefined || after === ' '))
        return this.byName.get(n);
    }
    return undefined;
  }

  all(): BaseInfo[] {
    return [...this.byName.values()];
  }
}

export interface ModInfo {
  id: string;
  name: string;
  type: string;
  generation: string;
  domain: string;
  groups: string[];
  requiredLevel: number;
  spawnWeights: Array<{ tag: string; weight: number }>;
  stats: Array<{ id: string; min: number; max: number }>;
  text: string;
  tags: string[];
  essenceOnly: boolean;
}

/** Mods by id, with the spawn-weight rule the game uses: the first tag the base has decides. */
export class ModIndex {
  private readonly byId = new Map<string, ModInfo>();

  constructor(mods: Record<string, RawMod>) {
    for (const [id, m] of Object.entries(mods)) {
      this.byId.set(id, {
        id,
        name: m.name,
        type: m.type,
        generation: m.generation_type,
        domain: m.domain,
        groups: m.groups,
        requiredLevel: m.required_level,
        spawnWeights: m.spawn_weights,
        stats: m.stats,
        text: m.text ?? '',
        tags: m.implicit_tags,
        essenceOnly: m.is_essence_only,
      });
    }
  }

  get(id: string): ModInfo | undefined {
    return this.byId.get(id);
  }

  get size(): number {
    return this.byId.size;
  }

  all(): ModInfo[] {
    return [...this.byId.values()];
  }

  /** Spawn weight of a mod on a base with the given tags; 0 means it cannot roll. */
  static weightFor(mod: Pick<ModInfo, 'spawnWeights'>, baseTags: readonly string[]): number {
    for (const w of mod.spawnWeights) if (baseTags.includes(w.tag)) return w.weight;
    return 0;
  }
}

export interface CurrencyInfo {
  name: string;
  /** The game's own description of what the currency does, markup removed by the reader. */
  description: string;
  icon: string | null;
}

/** Released stackable currency and incubators by name, with the description the game shows. */
export function currencyNames(bases: Record<string, RawBaseItem>): Map<string, CurrencyInfo> {
  const out = new Map<string, CurrencyInfo>();
  for (const b of Object.values(bases)) {
    if (!b.item_class.endsWith('Stackable') && b.item_class !== 'StackableCurrency') continue;
    if (b.release_state !== 'released' || !b.name) continue;
    if (out.has(b.name)) continue;
    const d = b.properties?.description;
    out.set(b.name, {
      name: b.name,
      description: typeof d === 'string' ? d : '',
      icon: b.visual_identity?.dds_file ?? null,
    });
  }
  return out;
}

export function uniqueNames(uniques: Record<string, RawUnique>): Map<string, RawUnique> {
  const out = new Map<string, RawUnique>();
  for (const u of Object.values(uniques)) if (!u.is_alternate_art && !out.has(u.name)) out.set(u.name, u);
  return out;
}
