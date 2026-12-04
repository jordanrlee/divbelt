import { APPEARANCE_DEFAULTS, type Appearance } from '@divbelt/core';
import { alpha, createTheme, type Theme } from '@mui/material/styles';
import { ACCENT_PRESETS, FONT, LINE, RADIUS, SEVERITY, SURFACE, TEXT } from './tokens';

/** A palette path such as "text.secondary" from the palette below, or a CSS color as given; null for other values. */
export function resolveTextColor(palette: object, color: unknown): string | null {
  if (typeof color !== 'string') return null;
  if (/^(var\(|#|rgb|hsl)/.test(color)) return color;
  if (!color.includes('.')) return null;
  let at: unknown = palette;
  for (const key of color.split('.'))
    at = at && typeof at === 'object' ? (at as Record<string, unknown>)[key] : undefined;
  return typeof at === 'string' ? at : null;
}

/** Zero durations and no transition, for reduced motion. */
const NO_MOTION = {
  create: () => 'none',
  duration: {
    shortest: 0,
    shorter: 0,
    short: 0,
    standard: 0,
    complex: 0,
    enteringScreen: 0,
    leavingScreen: 0,
  },
};

/** The MUI theme for the app and overlay from appearance values: flat dark surfaces, one accent, no edge highlights. */
export function createAppTheme(
  appearance: Pick<Appearance, 'accent' | 'reducedMotion'> = APPEARANCE_DEFAULTS,
): Theme {
  const accent = ACCENT_PRESETS[appearance.accent] ?? ACCENT_PRESETS.crimson;
  return createTheme({
    ...(appearance.reducedMotion ? { transitions: NO_MOTION } : {}),
    palette: {
      mode: 'dark',
      primary: { main: accent.main, dark: accent.dark, light: accent.light, contrastText: TEXT.bone },
      secondary: { main: TEXT.ash },
      error: { main: SEVERITY.crit },
      warning: { main: SEVERITY.warn },
      success: { main: SEVERITY.good },
      info: { main: SEVERITY.info },
      background: { default: SURFACE.obs0, paper: SURFACE.obs1 },
      text: { primary: TEXT.bone, secondary: TEXT.ash, disabled: TEXT.ashDim },
      divider: LINE,
      action: {
        hover: alpha(TEXT.bone, 0.06),
        selected: alpha(accent.main, 0.18),
        focus: alpha(TEXT.bone, 0.12),
      },
    },
    shape: { borderRadius: RADIUS.control },
    typography: {
      fontFamily: FONT,
      fontSize: 14,
      h1: { fontSize: 28, fontWeight: 800 },
      h2: { fontSize: 22, fontWeight: 800 },
      h3: { fontSize: 16, fontWeight: 800 },
      h4: { fontSize: 14, fontWeight: 800 },
      body1: { fontSize: 14 },
      body2: { fontSize: 13 },
      caption: { fontSize: 12, color: TEXT.ash },
      button: { textTransform: 'none', fontWeight: 700 },
    },
    components: {
      MuiButtonBase: { defaultProps: { disableRipple: true } },
      // Typography maps only palette keys from its color prop; paths and CSS colors resolve here
      MuiTypography: {
        styleOverrides: {
          root: ({ ownerState, theme: t }) => {
            const c = resolveTextColor(t.palette, ownerState.color);
            return c ? { color: c } : {};
          },
        },
      },
      MuiCssBaseline: {
        styleOverrides: {
          // a standard scrollbar-color would make Chromium ignore these rules and draw arrow buttons
          body: { backgroundColor: SURFACE.obs0 },
          '*::-webkit-scrollbar': { width: 10, height: 10 },
          '*::-webkit-scrollbar-thumb': {
            background: SURFACE.obs4,
            backgroundClip: 'padding-box',
            borderRadius: 10,
            border: '2px solid transparent',
          },
          '*::-webkit-scrollbar-track, *::-webkit-scrollbar-corner': { background: 'transparent' },
          '*::-webkit-scrollbar-button': { display: 'none' },
        },
      },
      MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { borderRadius: RADIUS.control, minHeight: 36, paddingInline: 16 },
          outlined: {
            borderColor: SURFACE.controlLine,
            color: TEXT.bone,
            '&:hover': { borderColor: TEXT.ashDim, background: SURFACE.obs3 },
          },
          text: { color: TEXT.bone },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: { borderRadius: RADIUS.inner, color: TEXT.ash, '&:hover': { color: TEXT.bone } },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: RADIUS.control,
            background: SURFACE.control,
            '& .MuiOutlinedInput-notchedOutline': { borderColor: SURFACE.controlLine },
            '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: TEXT.ashDim },
            '&.Mui-focused': { background: SURFACE.obs3 },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: TEXT.ashDim, borderWidth: 1 },
          },
          input: { paddingBlock: 9 },
        },
      },
      MuiInputLabel: { styleOverrides: { root: { color: TEXT.ash } } },
      MuiMenu: {
        styleOverrides: {
          paper: {
            borderRadius: RADIUS.inner,
            background: SURFACE.obs2,
            border: `1px solid ${SURFACE.controlLine}`,
          },
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            marginInline: 4,
            minHeight: 34,
            '&.Mui-selected': { background: alpha(accent.main, 0.22) },
            '&.Mui-selected:hover': { background: alpha(accent.main, 0.3) },
          },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          root: { padding: 8 },
          track: { borderRadius: 11, backgroundColor: SURFACE.switchOff, opacity: 1 },
          thumb: { boxShadow: 'none' },
          switchBase: {
            '&.Mui-checked + .MuiSwitch-track': { backgroundColor: accent.main, opacity: 1 },
            '&.Mui-checked': { color: TEXT.bone },
          },
        },
      },
      MuiSlider: {
        styleOverrides: { thumb: { boxShadow: 'none' }, rail: { background: SURFACE.switchOff, opacity: 1 } },
      },
      MuiTooltip: {
        defaultProps: { arrow: false, enterDelay: 400, disableInteractive: true },
        styleOverrides: {
          tooltip: {
            background: SURFACE.obs3,
            color: TEXT.bone,
            fontSize: 12,
            borderRadius: 8,
            border: `1px solid ${SURFACE.controlLine}`,
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: { borderRadius: RADIUS.panel, background: SURFACE.obs1, border: `1px solid ${LINE}` },
        },
      },
      MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 700, minHeight: 40 } } },
      MuiTabs: { styleOverrides: { indicator: { display: 'none' } } },
      MuiChip: { styleOverrides: { root: { borderRadius: 999, fontWeight: 700 } } },
      MuiDivider: { styleOverrides: { root: { borderColor: LINE } } },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: RADIUS.inner,
            '&.Mui-selected': { background: alpha(accent.main, 0.2) },
            '&.Mui-selected:hover': { background: alpha(accent.main, 0.26) },
          },
        },
      },
    },
  });
}

/** The stock theme. */
export const theme = createAppTheme();
