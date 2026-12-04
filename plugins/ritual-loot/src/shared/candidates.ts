import { isItemSize } from './geometry';
import type { Pixels } from './image';
import { fingerprint, normalizedArtwork, type Artwork, type Fingerprint } from './precise';
import { prepare, type Prepared } from './shape';
import { signature, type Signature } from './signature';

export type Category = 'Unique' | 'Omen' | 'Ritual';

/** A reward the grid can hold, before its art is loaded. */
export interface CandidateSpec {
  /** Stable key: the art path and size. */
  id: string;
  name: string;
  category: Category;
  /** Footprint in cells; 0 when unknown until the art is loaded. */
  width: number;
  height: number;
  /** Art path or CDN URL for the host's icon services. */
  icon: string;
  /** Price in divine orbs; null when unpriced. */
  value: number | null;
}

/** A candidate with everything matching needs, built once from its art. */
export interface Candidate extends CandidateSpec {
  signature: Signature;
  fingerprint: Fingerprint;
  artwork: Artwork;
  prepared: Prepared;
}

/** The footprint implied by an icon's shape when the data gives none. */
export function sizeFromAspect(width: number, height: number): [number, number] {
  const a = width / Math.max(1, height);
  if (a <= 0.36) return [1, 4];
  if (a <= 0.58) return [2, 4];
  if (a <= 0.8) return [2, 3];
  if (a <= 1.18) return [2, 2];
  return [1, 1];
}

const CLASS_SIZES: Array<[RegExp, number, number]> = [
  [/^(omens?|rings?|amulets?|jewels?|charms?)$/, 1, 1],
  [/^belts?$/, 2, 1],
  [/^flasks?$/, 1, 2],
  [/^(boots|gloves|helmets?|talismans?|bucklers?)$/, 2, 2],
  [/^(body armours?|foci|focus|focii|quivers?|sceptres?|scepters?|one hand(ed)? maces?)$/, 2, 3],
  [/^wands?$/, 1, 3],
  [/^(spears?|staff|staves)$/, 1, 4],
  [/^(warstaff|warstaves|quarterstaff|quarterstaves|bows?|crossbows?|two hand(ed)? maces?)$/, 2, 4],
];

const normClass = (s: string | null | undefined): string =>
  (s ?? '')
    .trim()
    .toLowerCase()
    .split(/[\s_\-/\\]+/)
    .filter(Boolean)
    .join(' ');

/** The usual footprint of an item class, such as "Belt" or "Body Armour"; null when it varies or is unknown. */
export function sizeOfClass(itemClass: string | null | undefined): [number, number] | null {
  const c = normClass(itemClass);
  for (const [re, w, h] of CLASS_SIZES) if (re.test(c)) return [w, h];
  return null;
}

/** Turns loaded art into a matchable candidate; null when the art is empty. */
export function buildCandidate(spec: CandidateSpec, art: Pixels): Candidate | null {
  if (art.width < 4 || art.height < 4) return null;
  let { width, height } = spec;
  if (!isItemSize(width, height)) [width, height] = sizeFromAspect(art.width, art.height);
  const artwork = normalizedArtwork(art, false, width, height);
  if (!artwork.mask.some((m) => m === 1)) return null;
  return {
    ...spec,
    width,
    height,
    signature: signature(art),
    fingerprint: fingerprint(art, false, width, height),
    artwork,
    prepared: prepare(artwork),
  };
}

/** Candidates grouped by footprint, keyed "WxH". */
export function bySize(list: readonly Candidate[]): Map<string, Candidate[]> {
  const out = new Map<string, Candidate[]>();
  for (const c of list) {
    const k = `${c.width}x${c.height}`;
    const g = out.get(k);
    if (g) g.push(c);
    else out.set(k, [c]);
  }
  return out;
}
