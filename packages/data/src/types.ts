/** Shapes of the RePoE fork files the app reads; unknown fields are kept loose on purpose. */
export interface RawBaseItem {
  domain: string;
  drop_level: number;
  implicits: string[];
  inventory_height: number;
  inventory_width: number;
  item_class: string;
  name: string;
  properties: Record<string, unknown>;
  release_state: string;
  tags: string[];
  requirements?: { dexterity: number; intelligence: number; level: number; strength: number } | null;
  visual_identity?: { dds_file: string; id: string };
}

export interface RawSpawnWeight {
  tag: string;
  weight: number;
}

export interface RawMod {
  adds_tags: string[];
  domain: string;
  generation_type: string;
  generation_weights: RawSpawnWeight[];
  groups: string[];
  implicit_tags: string[];
  is_essence_only: boolean;
  name: string;
  required_level: number;
  spawn_weights: RawSpawnWeight[];
  stats: Array<{ id: string; min: number; max: number }>;
  text?: string;
  type: string;
}

export interface RawStatVariant {
  condition: Array<{ min?: number; max?: number; negated?: boolean }>;
  format: string[];
  index_handlers: string[][];
  string: string;
}

export interface RawTradeStat {
  id: string;
  text: string;
  type: string;
}

export interface RawStatDescription {
  English: RawStatVariant[];
  ids: string[];
  trade_stats?: RawTradeStat[];
}

export interface RawItemClass {
  category: string | null;
  category_id: string | null;
  name: string;
}

export interface RawUnique {
  id: string;
  item_class: string;
  name: string;
  is_alternate_art: boolean;
  inventory_height: number;
  inventory_width: number;
  visual_identity?: { dds_file: string; id: string };
}

export interface RawWorldArea {
  act: number;
  area_level: number;
  connections: string[];
  has_waypoint: boolean;
  id: string;
  is_town: boolean;
  name: string;
  tags: string[];
  bosses?: string[];
}

export interface RepoeFiles {
  base_items: Record<string, RawBaseItem>;
  mods: Record<string, RawMod>;
  stat_descriptions: RawStatDescription[];
  map_stat_descriptions: RawStatDescription[];
  endgame_map_stat_descriptions: RawStatDescription[];
  tablet_stat_descriptions: RawStatDescription[];
  sanctum_relic_stat_descriptions: RawStatDescription[];
  item_classes: Record<string, RawItemClass>;
  uniques: Record<string, RawUnique>;
  world_areas: Record<string, RawWorldArea>;
}

export type RepoeFileName = keyof RepoeFiles;

export const REPOE_PATHS: Record<RepoeFileName, string> = {
  base_items: 'base_items.min.json',
  mods: 'mods.min.json',
  stat_descriptions: 'stat_translations/stat_descriptions.min.json',
  map_stat_descriptions: 'stat_translations/map_stat_descriptions.min.json',
  endgame_map_stat_descriptions: 'stat_translations/endgame_map_stat_descriptions.min.json',
  tablet_stat_descriptions: 'stat_translations/tablet_stat_descriptions.min.json',
  sanctum_relic_stat_descriptions: 'stat_translations/sanctum_relic_stat_descriptions.min.json',
  item_classes: 'item_classes.min.json',
  uniques: 'uniques.min.json',
  world_areas: 'world_areas.min.json',
};
