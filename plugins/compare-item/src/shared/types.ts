import type { SlotId } from '@divbelt/build';
import type { Rarity } from '@divbelt/item-parser';

export type Section = 'defences' | 'weapon' | 'requirements' | 'mods';

/** One compared stat. */
export interface StatRow {
  key: string;
  section: Section;
  /** The stat text with each number shown as "#". */
  text: string;
  /** Values on the hovered and the worn item; null when the item lacks the stat, [] for a line without numbers. */
  hovered: number[] | null;
  worn: number[] | null;
  /** Hovered minus worn, averaged over the values; null when the line has no numbers. */
  diff: number | null;
  /** True when the hovered item is better here, false when worse, null when equal or not comparable. */
  better: boolean | null;
  /** Values show a plus sign, as in "+12 to maximum Life". */
  signed: boolean;
  /** Decimals to show, such as 2 for attacks per second. */
  decimals: number;
  /** Shown after each value, such as "%". */
  unit: string;
}

/** An item as the panel names it. */
export interface ItemLabel {
  name: string | null;
  baseType: string;
  rarity: Rarity;
}

/** The hovered item against the item worn in one slot. */
export interface SlotComparison {
  slot: SlotId;
  label: string;
  worn: ItemLabel | null;
  /** What to do next when the slot is empty. */
  hint: string | null;
  rows: StatRow[];
}

export type BaseKind = 'build' | 'saved';

export interface CompareResult {
  /** Increases with every hotkey press, so panels can tell results apart. */
  id: number;
  state: 'loading' | 'done' | 'error' | 'saved';
  /** The error, or the sentence after a save. */
  message: string | null;
  hovered: ItemLabel | null;
  itemClass: string | null;
  base: BaseKind | null;
  /** What the hovered item is compared with, such as "Witch Blood Mage, level 95" or "Saved worn items". */
  baseLabel: string | null;
  /** What to do next when there is nothing to compare with. */
  hint: string | null;
  slots: SlotComparison[];
  /** The slot the panel shows first. */
  preferred: number;
}

export interface SavedWorn {
  slot: SlotId;
  label: string;
  item: ItemLabel;
  savedAt: number;
}

export interface DisplayOptions {
  showDefences: boolean;
  showWeapon: boolean;
  showRequirements: boolean;
  showMods: boolean;
}

export const DEFAULT_DISPLAY: DisplayOptions = {
  showDefences: true,
  showWeapon: true,
  showRequirements: true,
  showMods: true,
};

export const SECTION_SETTING: Record<Section, keyof DisplayOptions> = {
  defences: 'showDefences',
  weapon: 'showWeapon',
  requirements: 'showRequirements',
  mods: 'showMods',
};
