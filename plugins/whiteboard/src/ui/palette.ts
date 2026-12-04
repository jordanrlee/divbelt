import type { PenColor } from '../shared/model';

/** The theme variable behind each pen color. */
export const COLOR_VAR: Record<PenColor, string> = {
  bone: '--ek-bone',
  crimson: '--ek-red',
  warn: '--ek-warn',
  good: '--ek-good',
  magic: '--ek-item-magic',
};

export const COLOR_LABEL: Record<PenColor, string> = {
  bone: 'White',
  crimson: 'Red',
  warn: 'Orange',
  good: 'Green',
  magic: 'Blue',
};

export const WIDTH_LABEL: Record<number, string> = { 3: 'Thin', 6: 'Medium', 12: 'Thick' };

/** Reads the current value of a theme variable for drawing on a canvas. */
export function themeColor(variable: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return v || 'white';
}

export const penColor = (c: PenColor): string => themeColor(COLOR_VAR[c]);
