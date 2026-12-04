import type { Operator, Visibility } from '@divbelt/filter';

export type CurrencyUnit = 'divine' | 'exalted' | 'chaos';

export interface LootFilterSettings {
  /** The filter folder; empty means the game's folder in Documents. */
  folder: string;
  /** Unit for new automatic tier thresholds. */
  currency: CurrencyUnit;
}

export const DEFAULT_SETTINGS: LootFilterSettings = { folder: '', currency: 'divine' };

/** Style actions to set (values) or remove (null), keyed by filter keyword. */
export type StylePatch = Record<string, string[] | null>;

/** A block of the base filter: its position and a hash of its tags and conditions. */
export interface BlockRef {
  index: number;
  hash: string;
}

export interface RangeEdit {
  operator: Operator;
  value: number;
}

/** Changes to one rule of the base filter. */
export interface RuleEdit {
  ref: BlockRef;
  visibility?: Visibility;
  style?: StylePatch;
  /** Numeric condition changes, keyed by the condition's position in the block. */
  ranges?: Record<string, RangeEdit>;
}

/** A per-base override: its own visibility (null keeps the filter's) and style. */
export interface BaseOverride {
  baseType: string;
  visibility: Visibility | null;
  style: StylePatch;
}

/** One base moved from one tier rule to another. */
export interface TierMove {
  baseType: string;
  from: BlockRef;
  to: BlockRef;
}

/** Minimum prices per tier rule, keyed by block hash; null leaves a tier out. */
export interface TierRule {
  unit: CurrencyUnit;
  thresholds: Record<string, number | null>;
}

export interface Profile {
  id: string;
  name: string;
  /** File name of the base filter in the filter folder. */
  source: string | null;
  rules: RuleEdit[];
  /** Group styles, keyed by category. */
  categories: Record<string, StylePatch>;
  overrides: BaseOverride[];
  moves: TierMove[];
  /** Saved tier thresholds, keyed by category. */
  tierRules: Record<string, TierRule>;
}

export interface ProfileSummary {
  id: string;
  name: string;
  source: string | null;
  edits: number;
}

export interface FilterFile {
  name: string;
  size: number;
  modified: number;
}

export interface Status {
  folder: string | null;
  /** True when the folder comes from detection rather than the setting. */
  detected: boolean;
  files: FilterFile[];
  profiles: ProfileSummary[];
  active: string;
  source: string | null;
  /** Name of the managed file the active profile writes. */
  target: string | null;
  error: string | null;
}

export interface RangeView {
  /** Position among the block's conditions. */
  at: number;
  keyword: string;
  operator: Operator | null;
  value: number;
}

export interface RuleView {
  ref: BlockRef;
  line: number;
  category: string;
  label: string;
  visibility: Visibility;
  /** Tier moves took every base out, so the managed file comments the rule out. */
  disabled: boolean;
  continues: boolean;
  /** The block's own actions after edits, keyword to values. */
  style: Record<string, string[]>;
  conditions: string[];
  ranges: RangeView[];
  sample: string;
  rarity: SampleRarity;
  edited: boolean;
  /** Bases moved out of or into this rule by tier moves. */
  movedIn: number;
  movedOut: number;
}

export type SampleRarity = 'normal' | 'magic' | 'rare' | 'unique' | 'currency' | 'gem';

export interface CategoryView {
  key: string;
  label: string;
  count: number;
  edited: boolean;
  /** A sample rule style for the list, from the first visible rule. */
  sample: Record<string, string[]>;
  sampleName: string;
  sampleRarity: SampleRarity;
}

export interface Overview {
  categories: CategoryView[];
  blocks: number;
  /** Edits that no longer find their rule in the base filter. */
  stale: number;
}

export interface BaseOption {
  name: string;
  itemClass: string;
}

export interface TierView {
  ref: BlockRef;
  label: string;
  visibility: Visibility;
  bases: string[];
  style: Record<string, string[]>;
  rarity: SampleRarity;
}

export interface TierFamily {
  key: string;
  label: string;
  unique: boolean;
  tiers: TierView[];
}

export interface TierProposal {
  baseType: string;
  price: number;
  from: TierView;
  to: TierView;
}

export interface TierPreview {
  proposals: TierProposal[];
  unpriced: string[];
  /** Bases listed in more than one tier of the family; they are left alone. */
  ambiguous: string[];
  league: string;
  fetchedAt: number;
}

export type DiffRow =
  | { kind: 'context' | 'added' | 'removed'; old: number | null; new: number | null; text: string }
  | { kind: 'gap'; hidden: number };

export interface Review {
  target: string;
  /** What the new text is compared with: the managed file on disk or the base filter. */
  against: 'managed' | 'base';
  rows: DiffRow[];
  added: number;
  removed: number;
  /** Hash of the new text; the write must name it. */
  hash: string;
  /** Why the file cannot be written, or null. */
  blocked: string | null;
}

export interface LookupResult {
  id: number;
  state: 'done' | 'error';
  message: string | null;
  name: string | null;
  baseType: string | null;
  rarity: SampleRarity;
  /** The deciding rule in the written profile, or null when no rule matches. */
  rule: { label: string; category: string; line: number; visibility: string } | null;
  style: Record<string, string[]>;
  override: BaseOverride | null;
}

/** A sound file for a preview, as base64 bytes. */
export interface SoundFile {
  mime: string;
  data: string;
}
