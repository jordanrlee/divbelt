import type { ModOption, TabletType } from './catalog';
import { combine, compose, noneOf, type MatchMode, type Term } from './compose';
import { atLeast, between } from './numbers';
import { stashProperty } from './stash';

export interface Rarity {
  normal: boolean;
  magic: boolean;
  rare: boolean;
  unique: boolean;
}

export const ANY_RARITY: Rarity = { normal: false, magic: false, rare: false, unique: false };

/** A picked property or mod, with an optional minimum for its first number. */
export interface Choice {
  key: string;
  min: number | null;
}

const RARITY_LETTER: Record<keyof Rarity, string> = { normal: 'n', magic: 'm', rare: 'r', unique: 'u' };

/** A part for the "Rarity:" line, such as "y: (m|r)"; empty when all or none are picked. */
export function rarityPart(r: Rarity): string {
  const on = (Object.keys(RARITY_LETTER) as Array<keyof Rarity>).filter((k) => r[k]);
  if (on.length === 0 || on.length === 4) return '';
  const letters = on.map((k) => RARITY_LETTER[k]);
  return letters.length === 1 ? `y: ${letters[0]}` : `y: (${letters.join('|')})`;
}

const hasMin = (min: number | null): min is number => min !== null && Number.isFinite(min) && min > 0;

/** The part for one mod, with the minimum placed on the side of the fragment where the number is. */
export function modPart(option: ModOption, min: number | null): string {
  if (!hasMin(min) || option.numberFirst === null) return option.token;
  const n = atLeast(min);
  return option.numberFirst ? `${n}.*${option.token}` : `${option.token}.*${n}`;
}

const asTerms = (part: string): Term[] => (part ? [{ parts: [part] }] : []);

const modParts = (picks: readonly Choice[], options: readonly ModOption[]): string[] => {
  const byKey = new Map(options.map((o) => [o.key, o]));
  return picks.flatMap((p) => {
    const o = byKey.get(p.key);
    return o ? [modPart(o, p.min)] : [];
  });
};

export interface StashInput {
  rarity: Rarity;
  /** Picked property ids from the stash property list. */
  properties: Choice[];
  /** Extra words or fragments, used as typed. */
  words: string[];
  mode: MatchMode;
  extra: string;
}

export const DEFAULT_STASH: StashInput = {
  rarity: ANY_RARITY,
  properties: [],
  words: [],
  mode: 'any',
  extra: '',
};

/** Search text for stash tabs and vendor windows. */
export function buildStash(input: StashInput): string {
  const parts = input.properties.flatMap((p) => {
    const prop = stashProperty(p.key);
    if (!prop) return [];
    if (hasMin(p.min) && prop.withMin) return [prop.withMin.replace('{n}', atLeast(p.min))];
    return prop.plain ? [prop.plain] : [];
  });
  return compose(
    [...asTerms(rarityPart(input.rarity)), ...combine([...parts, ...input.words], input.mode)],
    input.extra,
  );
}

/** Header lines of a waystone that carry a percentage, as their search fragments. */
export const WAYSTONE_HEADERS = {
  packSize: { label: 'Monster pack size', fragment: 'ze: \\+' },
  magic: { label: 'Magic monsters', fragment: 'c monsters: \\+' },
  rare: { label: 'Rare monsters', fragment: 'e monsters: \\+' },
  rarity: { label: 'Item rarity', fragment: 'ty: \\+' },
  drop: { label: 'Waystone drop chance', fragment: 'ce: \\+' },
} as const;

export type WaystoneHeader = keyof typeof WAYSTONE_HEADERS;

export interface WaystoneInput {
  rarity: Rarity;
  tierMin: number;
  tierMax: number;
  want: Choice[];
  wantMode: MatchMode;
  avoid: string[];
  corrupted: 'any' | 'yes' | 'no';
  delirious: boolean;
  headers: Partial<Record<WaystoneHeader, number | null>>;
  extra: string;
}

export const MAX_TIER = 16;

export const DEFAULT_WAYSTONE: WaystoneInput = {
  rarity: ANY_RARITY,
  tierMin: 1,
  tierMax: MAX_TIER,
  want: [],
  wantMode: 'any',
  avoid: [],
  corrupted: 'any',
  delirious: false,
  headers: {},
  extra: '',
};

/** A part for the tier in the base name "Waystone (Tier 12)"; empty when the range covers all tiers. */
export function tierPart(min: number, max: number): string {
  const lo = Math.max(1, Math.floor(min));
  const hi = Math.min(MAX_TIER, Math.floor(max));
  if (hi < lo || (lo <= 1 && hi >= MAX_TIER)) return '';
  return `r ${between(lo, hi)}\\)`;
}

/** Search text for waystones: wanted mods, mods to avoid, tier, rarity and header minimums. */
export function buildWaystone(input: WaystoneInput, options: readonly ModOption[]): string {
  const terms: Term[] = [
    ...asTerms(rarityPart(input.rarity)),
    ...asTerms(tierPart(input.tierMin, input.tierMax)),
    ...combine(modParts(input.want, options), input.wantMode),
    ...noneOf(
      modParts(
        input.avoid.map((key) => ({ key, min: null })),
        options,
      ),
    ),
  ];
  if (input.delirious) terms.push({ parts: ['delir'] });
  if (input.corrupted === 'yes') terms.push({ parts: ['corr'] });
  if (input.corrupted === 'no') terms.push({ parts: ['corr'], not: true });
  for (const key of Object.keys(WAYSTONE_HEADERS) as WaystoneHeader[]) {
    const min = input.headers[key] ?? null;
    if (hasMin(min)) terms.push({ parts: [`${WAYSTONE_HEADERS[key].fragment}${atLeast(min)}%`] });
  }
  return compose(terms, input.extra);
}

export interface TabletInput {
  rarity: Rarity;
  /** Picked tablet type tags. */
  types: string[];
  minUses: number | null;
  mods: Choice[];
  mode: MatchMode;
  extra: string;
}

export const DEFAULT_TABLET: TabletInput = {
  rarity: ANY_RARITY,
  types: [],
  minUses: null,
  mods: [],
  mode: 'any',
  extra: '',
};

/** A part for the tablet base name, such as "(breach|ritual) tablet"; empty when all or none are picked. */
export function tabletTypePart(picked: readonly string[], types: readonly TabletType[]): string {
  const words = types.filter((t) => picked.includes(t.tag)).map((t) => t.word);
  if (words.length === 0 || words.length === types.length) return '';
  return words.length === 1 ? `${words[0]} tablet` : `(${words.join('|')}) tablet`;
}

/** Search text for precursor tablets: type, rarity, uses left and mods. */
export function buildTablet(
  input: TabletInput,
  options: readonly ModOption[],
  types: readonly TabletType[],
): string {
  const terms: Term[] = [
    ...asTerms(rarityPart(input.rarity)),
    ...asTerms(tabletTypePart(input.types, types)),
  ];
  if (hasMin(input.minUses)) terms.push({ parts: [`${atLeast(input.minUses)} uses`] });
  terms.push(...combine(modParts(input.mods, options), input.mode));
  return compose(terms, input.extra);
}

export interface RelicInput {
  mods: Choice[];
  mode: MatchMode;
  extra: string;
}

export const DEFAULT_RELIC: RelicInput = { mods: [], mode: 'any', extra: '' };

/** Search text for relics by their mods. */
export function buildRelic(input: RelicInput, options: readonly ModOption[]): string {
  return compose(combine(modParts(input.mods, options), input.mode), input.extra);
}
