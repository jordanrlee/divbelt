import { APPEARANCE_DEFAULTS, type AccentId, type Appearance } from '@divbelt/core';

/** The only place colors are defined; components read them through the theme or CSS variables. */
export const SURFACE = {
  void: '#050405',
  obs0: '#0b090a',
  obs1: '#121011',
  obs2: '#1a1617',
  obs3: '#241e1f',
  obs4: '#352c2d',
  panel: '#141112',
  control: '#1d1819',
  controlLine: '#2c2526',
  well: '#0e0b0c',
  switchOff: '#2a2324',
} as const;

export const TEXT = { bone: '#ece4d8', ash: '#a39a92', ashDim: '#6f6762' } as const;

export const LINE = 'rgba(236, 228, 216, 0.08)';
export const LINE_STRONG = 'rgba(236, 228, 216, 0.16)';

/** The stock accent, crimson; ACCENT_PRESETS holds it with the others a user can pick. */
export const ACCENT = { blood: '#8e0e14', crimson: '#c4161f', scarlet: '#e8323a', ember: '#ff6a2b' } as const;

/** The three shades the theme uses from an accent: fills behind text, controls, and strokes. */
export interface AccentShades {
  dark: string;
  main: string;
  light: string;
}

/** Accent presets: bone text reads at 4.5:1 or more on main and dark, light reads at 3:1 or more on panels. */
export const ACCENT_PRESETS: Record<AccentId, AccentShades> = {
  crimson: { dark: ACCENT.blood, main: ACCENT.crimson, light: ACCENT.scarlet },
  ember: { dark: '#76310a', main: '#a6450d', light: '#d85a12' },
  gold: { dark: '#5c4105', main: '#815c07', light: '#c88f0b' },
  verdant: { dark: '#174f2f', main: '#217042', light: '#2d9b5b' },
  azure: { dark: '#124681', main: '#1a62b5', light: '#2e82e1' },
  violet: { dark: '#60229e', main: '#8536d4', light: '#9c5cdd' },
};

/** Chart series colors for the dark surface, in fixed order; checked for color-blind separation and 3:1 contrast. */
export const CHART_SERIES = ['#338ced', '#e76624', '#00a888', '#d28e05'] as const;

/** The color picker's drawing colors: the ends of the saturation square and the hue strip stops. */
export const PICKER = {
  white: '#ffffff',
  black: '#000000',
  hue: ['#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ff0000'],
} as const;

export const SEVERITY = { crit: '#ff3b3f', warn: '#ff8a3d', info: '#c9c0b6', good: '#5fd068' } as const;

/** Game rarity colors, only for item names and mod lines, always on a neutral surface. */
export const ITEM = {
  normal: '#c8c8c8',
  magic: '#8888ff',
  rare: '#ffff77',
  unique: '#af6025',
  gem: '#1ba29b',
  currency: '#aa9e82',
  corrupted: '#d20000',
  fractured: '#a29162',
  desecrated: '#c76df0',
  rune: '#ff9b2b',
} as const;

export const RADIUS = { control: 16, panel: 24, inner: 12 } as const;

export const FONT = '"Nunito", "Segoe UI", system-ui, sans-serif';
export const MONO = 'Consolas, "Cascadia Mono", monospace';

/** Overlay panels sit over the game, so their surface is a touch translucent. */
export const OVERLAY_SURFACE = 'rgba(18, 16, 17, 0.94)';
export const SCRIM = 'rgba(5, 4, 5, 0.6)';

/** The overlay panel surface at an opacity in percent. */
export function overlaySurface(percent: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(SURFACE.obs1.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${percent / 100})`;
}

/** The `--ek-*` variables for an appearance; the defaults give the stock theme. */
export const cssVariables = (appearance: Appearance = APPEARANCE_DEFAULTS): Record<string, string> => {
  const accent = ACCENT_PRESETS[appearance.accent] ?? ACCENT_PRESETS.crimson;
  return {
    '--ek-void': SURFACE.void,
    '--ek-obs0': SURFACE.obs0,
    '--ek-obs1': SURFACE.obs1,
    '--ek-obs2': SURFACE.obs2,
    '--ek-obs3': SURFACE.obs3,
    '--ek-obs4': SURFACE.obs4,
    '--ek-panel': SURFACE.panel,
    '--ek-control': SURFACE.control,
    '--ek-control-line': SURFACE.controlLine,
    '--ek-well': SURFACE.well,
    '--ek-bone': TEXT.bone,
    '--ek-ash': TEXT.ash,
    '--ek-ash-dim': TEXT.ashDim,
    '--ek-line': LINE,
    '--ek-line-strong': LINE_STRONG,
    '--ek-accent': accent.main,
    '--ek-accent-dark': accent.dark,
    '--ek-accent-light': accent.light,
    // the first accent's names, kept for existing panels; they follow the chosen accent
    '--ek-crimson': accent.main,
    '--ek-blood': accent.dark,
    '--ek-scarlet': accent.light,
    // a red that stays red whatever the accent, for user-picked colors
    '--ek-red': ACCENT.scarlet,
    '--ek-crit': SEVERITY.crit,
    '--ek-warn': SEVERITY.warn,
    '--ek-good': SEVERITY.good,
    '--ek-overlay-surface': overlaySurface(appearance.overlayOpacity),
    '--ek-scrim': SCRIM,
    ...Object.fromEntries(Object.entries(ITEM).map(([k, v]) => [`--ek-item-${k}`, v])),
    '--ek-radius': `${RADIUS.control}px`,
    '--ek-r-panel': `${RADIUS.panel}px`,
    '--ek-r-inner': `${RADIUS.inner}px`,
    '--ek-font': FONT,
    '--ek-mono': MONO,
  };
};
