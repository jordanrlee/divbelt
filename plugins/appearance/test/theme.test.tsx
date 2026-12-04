import { ACCENT_IDS, APPEARANCE_DEFAULTS, type AccentId } from '@divbelt/core';
import { describe, expect, it } from 'vitest';
import {
  ACCENT_PRESETS,
  createAppTheme,
  theme,
  cssVariables,
  OVERLAY_SURFACE,
  overlaySurface,
  SURFACE,
  TEXT,
} from '@divbelt/ui';

/** WCAG relative luminance of a #rrggbb color. */
const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe('theme from appearance values', () => {
  it('gives the stock theme for the defaults', () => {
    const t = createAppTheme();
    expect(t.palette.primary).toMatchObject({
      main: '#c4161f',
      dark: '#8e0e14',
      light: '#e8323a',
      contrastText: '#ece4d8',
    });
    expect(t.palette.action.selected).toBe('rgba(196, 22, 31, 0.18)');
    expect(t.transitions.duration.standard).toBe(300);
    expect(JSON.stringify(createAppTheme(APPEARANCE_DEFAULTS))).toBe(JSON.stringify(theme));
  });

  it('gives the stock CSS variables for the defaults', () => {
    const v = cssVariables();
    expect(v['--ek-crimson']).toBe('#c4161f');
    expect(v['--ek-blood']).toBe('#8e0e14');
    expect(v['--ek-scarlet']).toBe('#e8323a');
    expect(v['--ek-overlay-surface']).toBe('rgba(18, 16, 17, 0.94)');
    expect(v['--ek-overlay-surface']).toBe(OVERLAY_SURFACE);
    expect(v['--ek-obs1']).toBe('#121011');
    expect(cssVariables(APPEARANCE_DEFAULTS)).toEqual(v);
  });

  it.each(ACCENT_IDS)('sets every accent variable and the palette for %s', (id: AccentId) => {
    const p = ACCENT_PRESETS[id];
    const v = cssVariables({ ...APPEARANCE_DEFAULTS, accent: id });
    expect([v['--ek-accent'], v['--ek-accent-dark'], v['--ek-accent-light']]).toEqual([
      p.main,
      p.dark,
      p.light,
    ]);
    expect([v['--ek-crimson'], v['--ek-blood'], v['--ek-scarlet']]).toEqual([p.main, p.dark, p.light]);
    expect(v['--ek-red']).toBe('#e8323a');
    const t = createAppTheme({ accent: id, reducedMotion: false });
    expect(t.palette.primary).toMatchObject({ main: p.main, dark: p.dark, light: p.light });
  });

  it('keeps the accents apart', () => {
    const mains = ACCENT_IDS.map((id) => ACCENT_PRESETS[id].main);
    expect(new Set(mains).size).toBe(ACCENT_IDS.length);
  });

  it('sets the overlay surface from the opacity', () => {
    expect(overlaySurface(70)).toBe('rgba(18, 16, 17, 0.7)');
    expect(overlaySurface(100)).toBe('rgba(18, 16, 17, 1)');
    expect(cssVariables({ ...APPEARANCE_DEFAULTS, overlayOpacity: 80 })['--ek-overlay-surface']).toBe(
      'rgba(18, 16, 17, 0.8)',
    );
  });

  it('turns transitions off for reduced motion', () => {
    const t = createAppTheme({ accent: 'crimson', reducedMotion: true });
    expect(t.transitions.create('opacity')).toBe('none');
    expect(t.transitions.duration.enteringScreen).toBe(0);
  });
});

describe('accent contrast on the dark surfaces', () => {
  it.each(ACCENT_IDS)('%s: button text meets WCAG AA on main and on dark', (id) => {
    const p = ACCENT_PRESETS[id];
    expect(contrast(TEXT.bone, p.main)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(TEXT.bone, p.dark)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(ACCENT_IDS)('%s: controls and strokes stand out from the surfaces', (id) => {
    const p = ACCENT_PRESETS[id];
    for (const surface of [SURFACE.obs0, SURFACE.obs1, SURFACE.panel, SURFACE.obs3]) {
      expect(contrast(p.light, surface)).toBeGreaterThanOrEqual(3);
    }
    // a checked switch track against the card it sits on
    expect(contrast(p.main, SURFACE.obs1)).toBeGreaterThanOrEqual(3);
  });
});
