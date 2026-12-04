import { parseModLine, stripMarkup } from '@divbelt/item-parser';
import type { ModText, Slot } from './types';

const NUM = String.raw`-?\d+(?:\.\d+)?`;
/** A range such as "(6-10)" or a plain number not glued to a word. */
const SLOT = new RegExp(String.raw`\((${NUM})-(${NUM})\)|(?<![\w.])(${NUM})(?![\w.])`, 'g');

const decimalsOf = (s: string): number => (s.includes('.') ? s.length - s.indexOf('.') - 1 : 0);

/** Splits a RePoE mod text into lines with their roll slots and match templates. */
export function parseModText(raw: string): ModText[] {
  return stripMarkup(raw)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((text) => {
      const slots: Slot[] = [];
      const sample = text.replace(SLOT, (_all, lo?: string, hi?: string, plain?: string) => {
        if (lo !== undefined && hi !== undefined) {
          const a = Number(lo);
          const b = Number(hi);
          slots.push({
            min: Math.min(a, b),
            max: Math.max(a, b),
            decimals: Math.max(decimalsOf(lo), decimalsOf(hi)),
          });
          return lo;
        }
        slots.push({ min: Number(plain), max: Number(plain), decimals: decimalsOf(plain!) });
        return plain!;
      });
      return { text, template: parseModLine(sample, 'explicit').template, slots };
    });
}

/** Template key with signs and spacing dropped, so "+#%" and "#%" compare equal. */
export const templateKey = (template: string): string =>
  template.replace(/[+-]#/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();

const fmt = (v: number, decimals: number): string =>
  decimals > 0 ? String(Number(v.toFixed(decimals))) : String(Math.round(v));

/** The mod lines with rolled values in place of the ranges. */
export function renderLines(lines: ModText[], values: readonly number[]): string[] {
  let i = 0;
  return lines.map((line) => {
    let s = 0;
    return line.text.replace(SLOT, (all) => {
      const slot = line.slots[s++];
      const v = values[i++];
      return slot && v !== undefined ? fmt(v, slot.decimals) : all;
    });
  });
}

/** Range text per slot, such as "6-10"; fixed slots are left out. */
export function rangeText(lines: ModText[]): string {
  const parts = lines.flatMap((l) =>
    l.slots.filter((s) => s.min !== s.max).map((s) => `${fmt(s.min, s.decimals)}-${fmt(s.max, s.decimals)}`),
  );
  return parts.join(', ');
}

export const allSlots = (lines: ModText[]): Slot[] => lines.flatMap((l) => l.slots);
