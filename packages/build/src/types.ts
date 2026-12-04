/** Equipment slots in one naming for every source; flasks and charms are numbered from 1. */
export type SlotId =
  | 'weapon1'
  | 'weapon2'
  | 'weapon1Swap'
  | 'weapon2Swap'
  | 'helmet'
  | 'bodyArmour'
  | 'gloves'
  | 'boots'
  | 'amulet'
  | 'ring1'
  | 'ring2'
  | 'ring3'
  | 'belt'
  | `flask${number}`
  | `charm${number}`;

/** One item of a build, read from a PoB item or a GGG item. */
export interface BuildItem {
  rarity: 'Normal' | 'Magic' | 'Rare' | 'Unique' | 'Relic' | 'Unknown';
  /** The unique or rare name; '' for normal and magic items. */
  name: string;
  /** The base type, such as "Moulded Mitts". */
  base: string;
  itemLevel: number | null;
  quality: number | null;
  levelReq: number | null;
  /** Property lines such as "Armour: 162", as written. */
  properties: string[];
  /** Mod lines with every value resolved and every source tag removed. */
  implicits: string[];
  explicits: string[];
  enchants: string[];
  runes: string[];
  /** Socketed rune and soul core names. */
  socketed: string[];
  corrupted: boolean;
  /** The text the item came from. */
  raw: string;
}

export interface BuildGem {
  name: string;
  /** Game id of the skill, such as "SparkPlayer"; '' when unknown. */
  skillId: string;
  level: number;
  quality: number;
  enabled: boolean;
  support: boolean;
}

export interface BuildSkill {
  label: string;
  enabled: boolean;
  /** Where the skill comes from, such as an item slot or a passive; '' when socketed normally. */
  source: string;
  gems: BuildGem[];
}

export interface BuildTree {
  /** Tree data version, such as "0_3". */
  version: string;
  classId: number;
  ascendancyId: number;
  /** Allocated node ids. */
  nodes: number[];
}

/** A jewel socketed in the passive tree. */
export interface BuildJewel {
  /** The tree socket the jewel sits in; null when the source does not say. */
  nodeId: number | null;
  item: BuildItem;
}

/** A character build from any source, in one shape every tool reads. */
export interface BuildSnapshot {
  source: 'pob' | 'ggg';
  /** Where it came from for display, such as a link or "Pasted code". */
  origin: string;
  character: string;
  /** The league the character plays in; absent when the source does not say. */
  league?: string;
  className: string;
  ascendancy: string;
  level: number;
  /** Stats as the source calculated them, such as Life or TotalDPS; empty when the source has none. */
  stats: Record<string, number>;
  /** Items worn in the active item set, by slot. */
  equipment: Partial<Record<SlotId, BuildItem>>;
  /** Jewels in the passive tree; absent in builds saved before jewels were read. */
  jewels?: BuildJewel[];
  tree: BuildTree | null;
  skills: BuildSkill[];
  notes: string;
  importedAt: number;
}
