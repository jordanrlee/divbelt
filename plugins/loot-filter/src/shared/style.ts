import type { SampleRarity, StylePatch } from './types';

export type Rgba = [number, number, number, number];

export const COLOR_KEYWORDS = ['SetTextColor', 'SetBorderColor', 'SetBackgroundColor'] as const;
export type ColorKeyword = (typeof COLOR_KEYWORDS)[number];

export const SOUND_KEYWORDS = [
  'PlayAlertSound',
  'PlayAlertSoundPositional',
  'CustomAlertSound',
  'CustomAlertSoundOptional',
] as const;

/** Every keyword the style editor reads or writes. */
export const STYLE_KEYWORDS = new Set<string>([
  ...COLOR_KEYWORDS,
  'SetFontSize',
  ...SOUND_KEYWORDS,
  'DisableDropSound',
  'EnableDropSound',
  'DisableDropSoundIfAlertSound',
  'EnableDropSoundIfAlertSound',
  'MinimapIcon',
  'PlayEffect',
]);

/** The named colors the game accepts for minimap icons and beams. */
export const NAMED_COLORS = [
  'Red',
  'Green',
  'Blue',
  'Brown',
  'White',
  'Yellow',
  'Cyan',
  'Grey',
  'Orange',
  'Pink',
  'Purple',
] as const;

/** Screen colors for the named colors, used only to draw previews. */
export const NAMED_RGB: Record<string, [number, number, number]> = {
  Red: [250, 60, 60],
  Green: [90, 220, 90],
  Blue: [80, 140, 255],
  Brown: [170, 110, 60],
  White: [245, 245, 245],
  Yellow: [250, 230, 70],
  Cyan: [70, 230, 230],
  Grey: [150, 150, 150],
  Orange: [255, 150, 40],
  Pink: [255, 130, 200],
  Purple: [170, 90, 240],
};

export const ICON_SHAPES = [
  'Circle',
  'Diamond',
  'Hexagon',
  'Square',
  'Star',
  'Triangle',
  'Cross',
  'Moon',
  'Raindrop',
  'Kite',
  'Pentagon',
  'UpsideDownHouse',
] as const;

export const ICON_SIZES = [
  { value: '0', label: 'Large' },
  { value: '1', label: 'Medium' },
  { value: '2', label: 'Small' },
] as const;

export const FONT_MIN = 1;
export const FONT_MAX = 45;
export const FONT_DEFAULT = 32;
export const VOLUME_MAX = 300;

/** Label colors the game uses when a rule sets none. */
export const DEFAULT_TEXT: Record<SampleRarity, [number, number, number]> = {
  normal: [200, 200, 200],
  magic: [136, 136, 255],
  rare: [255, 255, 119],
  unique: [175, 96, 37],
  currency: [170, 158, 130],
  gem: [27, 162, 155],
};
export const DEFAULT_BACKGROUND: Rgba = [0, 0, 0, 240];

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

/** An alert volume from 0 to 300; a missing or bad value plays at full volume. */
const volumeOf = (v: string | undefined): number => {
  const n = v === undefined || v.trim() === '' ? NaN : Number(v);
  return Number.isFinite(n) ? clamp(n, 0, VOLUME_MAX) : VOLUME_MAX;
};

/** The gain a preview plays at for an alert volume; the game's 300 is full volume. */
export const previewGain = (volume: number): number => clamp(volume, 0, VOLUME_MAX) / VOLUME_MAX;

/** Reads "r g b [a]" values; null when they are not numbers. */
export function parseColor(values: string[] | undefined): Rgba | null {
  if (!values || values.length < 3) return null;
  const n = values.slice(0, 4).map(Number);
  if (n.some((x) => !Number.isFinite(x))) return null;
  return [clamp(n[0]!, 0, 255), clamp(n[1]!, 0, 255), clamp(n[2]!, 0, 255), clamp(n[3] ?? 255, 0, 255)];
}

export const colorValues = (c: Rgba): string[] => c.map((x) => String(clamp(x, 0, 255)));

export const cssColor = (c: Rgba | [number, number, number]): string =>
  c.length === 4 ? `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${(c[3] / 255).toFixed(3)})` : `rgb(${c.join(', ')})`;

export function fontSizeOf(style: Record<string, string[]>): number {
  const n = Number(style.SetFontSize?.[0]);
  return Number.isFinite(n) && n > 0 ? clamp(n, FONT_MIN, FONT_MAX) : FONT_DEFAULT;
}

export interface MinimapIcon {
  size: string;
  color: string;
  shape: string;
}

export function minimapIconOf(style: Record<string, string[]>): MinimapIcon | null {
  const v = style.MinimapIcon;
  if (!v || v.length < 3 || v[0] === '-1') return null;
  return { size: v[0]!, color: v[1]!, shape: v[2]! };
}

export interface Beam {
  color: string;
  temp: boolean;
}

export function beamOf(style: Record<string, string[]>): Beam | null {
  const v = style.PlayEffect;
  if (!v || !v[0] || v[0] === 'None') return null;
  return { color: v[0], temp: v[1] === 'Temp' };
}

export type Sound =
  | { kind: 'builtin'; id: string; volume: number; positional: boolean }
  | { kind: 'custom'; file: string; volume: number; optional: boolean }
  | null;

/** The alert sound a style plays; the last sound keyword in the block wins in the game, custom first here. */
export function soundOf(style: Record<string, string[]>): Sound {
  const custom = style.CustomAlertSound ?? style.CustomAlertSoundOptional;
  if (custom?.[0] && custom[0] !== 'None')
    return {
      kind: 'custom',
      file: custom[0],
      volume: volumeOf(custom[1]),
      optional: !style.CustomAlertSound,
    };
  const builtin = style.PlayAlertSound ?? style.PlayAlertSoundPositional;
  if (builtin?.[0] && builtin[0] !== 'None')
    return {
      kind: 'builtin',
      id: builtin[0],
      volume: volumeOf(builtin[1]),
      positional: !style.PlayAlertSound,
    };
  return null;
}

/** A patch that sets one alert sound and clears the other sound keywords. */
export function soundPatch(sound: Sound): StylePatch {
  const patch: StylePatch = Object.fromEntries(SOUND_KEYWORDS.map((k) => [k, null]));
  if (sound?.kind === 'builtin')
    patch[sound.positional ? 'PlayAlertSoundPositional' : 'PlayAlertSound'] = [
      sound.id,
      String(clamp(sound.volume, 0, VOLUME_MAX)),
    ];
  if (sound?.kind === 'custom')
    patch[sound.optional ? 'CustomAlertSoundOptional' : 'CustomAlertSound'] = [
      sound.file,
      String(clamp(sound.volume, 0, VOLUME_MAX)),
    ];
  return patch;
}

/** Applies a patch to a style map: values set a keyword, null removes it. */
export function patchStyle(style: Record<string, string[]>, patch: StylePatch): Record<string, string[]> {
  const out = { ...style };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else out[k] = v;
  }
  return out;
}

/** Merges patches; later keys win. */
export const mergePatch = (a: StylePatch | undefined, b: StylePatch): StylePatch => ({ ...(a ?? {}), ...b });

/** Keeps only style keywords with well-formed values; drops everything else. */
export function cleanPatch(patch: unknown): StylePatch {
  const out: StylePatch = {};
  if (!patch || typeof patch !== 'object') return out;
  for (const [k, v] of Object.entries(patch as Record<string, unknown>)) {
    if (!STYLE_KEYWORDS.has(k)) continue;
    if (v === null) out[k] = null;
    else if (Array.isArray(v) && v.length <= 6 && v.every((x) => typeof x === 'string' && !/["\r\n]/.test(x)))
      out[k] = v as string[];
  }
  return out;
}
