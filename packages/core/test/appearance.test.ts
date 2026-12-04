import { describe, expect, it } from 'vitest';
import {
  APPEARANCE_DEFAULTS,
  APPEARANCE_SETTINGS,
  defaultsOf,
  readAppearance,
  resolveSettings,
  scaledRect,
  TEXT_ZOOM,
} from '../src';

describe('readAppearance', () => {
  it('gives the defaults for missing values', () => {
    const want = {
      accent: 'crimson',
      overlayOpacity: 94,
      overlayScale: 100,
      textSize: 'normal',
      reducedMotion: false,
    };
    expect(APPEARANCE_DEFAULTS).toEqual(want);
    expect(readAppearance(null)).toEqual(want);
    expect(readAppearance(undefined)).toEqual(want);
    expect(readAppearance('azure')).toEqual(want);
    expect(readAppearance({})).toEqual(want);
    expect(defaultsOf(APPEARANCE_SETTINGS)).toEqual(want);
  });

  it('keeps valid values', () => {
    const v = {
      accent: 'azure',
      overlayOpacity: 80,
      overlayScale: 130,
      textSize: 'large',
      reducedMotion: true,
    };
    expect(readAppearance(v)).toEqual(v);
    expect(readAppearance(resolveSettings(APPEARANCE_SETTINGS, v))).toEqual(v);
  });

  it('replaces bad values with defaults and clamps numbers to their range', () => {
    expect(
      readAppearance({
        accent: 'pink',
        overlayOpacity: 10,
        overlayScale: 400,
        textSize: 'huge',
        reducedMotion: 'yes',
      }),
    ).toEqual({ ...APPEARANCE_DEFAULTS, overlayOpacity: 70, overlayScale: 130 });
    expect(readAppearance({ overlayOpacity: Number.NaN, overlayScale: '120', accent: 3 })).toEqual(
      APPEARANCE_DEFAULTS,
    );
  });

  it('zooms the app window only for large text', () => {
    expect(TEXT_ZOOM.normal).toBe(1);
    expect(TEXT_ZOOM.large).toBeGreaterThan(1);
  });
});

describe('scaledRect', () => {
  const bounds = { x: 0, y: 0, width: 1280, height: 720 };

  it('scales from the top-left corner', () => {
    expect(scaledRect({ x: 100, y: 50, width: 400, height: 300 }, 1.3, bounds)).toEqual({
      x: 100,
      y: 50,
      width: 520,
      height: 390,
    });
  });

  it('moves a panel back inside the window when the larger size would leave it', () => {
    const r = scaledRect({ x: 1000, y: 500, width: 260, height: 200 }, 1.3, bounds);
    expect(r).toEqual({ x: 1280 - 338, y: 720 - 260, width: 338, height: 260 });
  });

  it('fits a panel larger than the window', () => {
    const r = scaledRect({ x: 200, y: 100, width: 1200, height: 700 }, 1.3, bounds);
    expect(r).toEqual(bounds);
  });
});
