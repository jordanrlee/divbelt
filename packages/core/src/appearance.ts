import { coerceSetting, defaultsOf, type SettingField, type SettingsSchema } from './settings';

/** The plugin id that owns the appearance settings; the app window and overlay read them from it. */
export const APPEARANCE_ID = 'appearance';

export const ACCENT_IDS = ['crimson', 'ember', 'gold', 'verdant', 'azure', 'violet'] as const;
export type AccentId = (typeof ACCENT_IDS)[number];

export const ACCENT_LABELS: Record<AccentId, string> = {
  crimson: 'Crimson',
  ember: 'Ember',
  gold: 'Gold',
  verdant: 'Verdant',
  azure: 'Azure',
  violet: 'Violet',
};

export type TextSize = 'normal' | 'large';

/** How the app window and overlay look; every field has a default that matches the stock theme. */
export interface Appearance {
  accent: AccentId;
  /** Overlay panel background opacity, in percent. */
  overlayOpacity: number;
  /** Overlay panel size, in percent. */
  overlayScale: number;
  textSize: TextSize;
  /** Turns off transitions and animations; the system setting does the same on its own. */
  reducedMotion: boolean;
}

export const APPEARANCE_LIMITS = {
  overlayOpacity: { min: 70, max: 100, step: 1 },
  overlayScale: { min: 90, max: 130, step: 5 },
} as const;

/** The app window zoom for each text size. */
export const TEXT_ZOOM: Record<TextSize, number> = { normal: 1, large: 1.125 };

const FIELDS = {
  accent: {
    type: 'select',
    key: 'accent',
    label: 'Accent color',
    hint: 'Buttons, switches, selection and highlights',
    default: 'crimson',
    options: ACCENT_IDS.map((id) => ({ value: id, label: ACCENT_LABELS[id] })),
  },
  overlayOpacity: {
    type: 'number',
    key: 'overlayOpacity',
    label: 'Panel background',
    hint: 'Lower shows more of the game',
    default: 94,
    ...APPEARANCE_LIMITS.overlayOpacity,
    unit: '%',
  },
  overlayScale: {
    type: 'number',
    key: 'overlayScale',
    label: 'Panel size',
    hint: 'Panels stay inside the game',
    default: 100,
    ...APPEARANCE_LIMITS.overlayScale,
    unit: '%',
  },
  textSize: {
    type: 'select',
    key: 'textSize',
    label: 'Text size',
    hint: 'Makes everything in the app window larger',
    default: 'normal',
    options: [
      { value: 'normal', label: 'Normal' },
      { value: 'large', label: 'Large' },
    ],
  },
  reducedMotion: {
    type: 'boolean',
    key: 'reducedMotion',
    label: 'Reduce motion',
    hint: 'Stops animations; also follows the Windows setting',
    default: false,
  },
} satisfies Record<keyof Appearance, SettingField>;

/** The settings schema of the appearance plugin. */
export const APPEARANCE_SETTINGS: SettingsSchema = {
  sections: [
    { id: 'color', title: 'Color', fields: [FIELDS.accent] },
    { id: 'overlay', title: 'Overlay panels', fields: [FIELDS.overlayOpacity, FIELDS.overlayScale] },
    { id: 'window', title: 'App window', fields: [FIELDS.textSize, FIELDS.reducedMotion] },
  ],
};

export const APPEARANCE_DEFAULTS = defaultsOf(APPEARANCE_SETTINGS) as unknown as Appearance;

/** Reads appearance values from stored settings; missing or invalid values fall back to their defaults. */
export function readAppearance(values: unknown): Appearance {
  const v = values && typeof values === 'object' ? (values as Record<string, unknown>) : {};
  const pick = (f: SettingField) => coerceSetting(f, v[f.key]);
  return {
    accent: pick(FIELDS.accent) as AccentId,
    overlayOpacity: pick(FIELDS.overlayOpacity) as number,
    overlayScale: pick(FIELDS.overlayScale) as number,
    textSize: pick(FIELDS.textSize) as TextSize,
    reducedMotion: pick(FIELDS.reducedMotion) as boolean,
  };
}
