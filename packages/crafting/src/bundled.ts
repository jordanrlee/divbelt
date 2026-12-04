import essencesFile from '../data/essences.json';
import weightsFile from '../data/weights.json';

/** Spawn weights per item class from a community source, keyed by RePoE mod id. */
export interface WeightTable {
  source: string;
  /** The day the source was read, as YYYY-MM-DD. */
  generatedAt: string;
  /** The weight most classes give each mod. */
  defaults: Record<string, number>;
  /**
   * Classes with a table, keyed "Item Class" or "Item Class|defence_tag": weights that differ from the default,
   * and RePoE mods that can roll on the class but have no row.
   */
  classes: Record<string, { weights?: Record<string, number>; none?: string[] }>;
}

/** One essence: the mods it guarantees per item class, and whether it removes a mod first. */
export interface EssenceDef {
  name: string;
  /** True for essences used on a rare item that remove a random mod first. */
  removes: boolean;
  /** Each mod with the classes it applies to: "Item Class" or "Item Class|defence_tag". */
  mods: Array<{ id: string; classes: string[] }>;
}

export interface EssenceTable {
  source: string;
  generatedAt: string;
  essences: EssenceDef[];
}

/** Weights read from poe2db.tw and mapped to RePoE mod ids by scripts/build-data.mjs. */
export const BUNDLED_WEIGHTS: WeightTable = weightsFile;

/** Essence mods read from poe2db.tw and mapped to RePoE mod ids by scripts/build-data.mjs. */
export const BUNDLED_ESSENCES: EssenceTable = essencesFile;
