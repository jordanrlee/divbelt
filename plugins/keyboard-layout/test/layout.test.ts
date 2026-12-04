import { describe, expect, it } from 'vitest';
import { normalizeHotkey } from '@divbelt/core';
import {
  DIAGRAM_HEIGHT,
  DIAGRAM_WIDTH,
  INPUTS,
  KEYBOARD_KEYS,
  KEYBOARD_ROWS,
  KEYBOARD_WIDTH,
  MAIN_WIDTH,
  MOUSE_BUTTONS,
  inputName,
  keyIdForHotkeyKey,
} from '../src/shared/layout';

const EPS = 1e-9;
const rowWidth = (cells: (typeof KEYBOARD_ROWS)[number]['cells']) =>
  cells.reduce((s, c) => s + ('gap' in c ? c.gap : (c.w ?? 1)), 0);

describe('keyboard layout', () => {
  it('has unique ids across keys and mouse buttons', () => {
    const ids = INPUTS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(KEYBOARD_KEYS).toHaveLength(104);
    expect(MOUSE_BUTTONS.map((m) => m.id).sort()).toEqual(
      ['Mouse1', 'Mouse2', 'Mouse3', 'Mouse4', 'Mouse5', 'WheelDown', 'WheelUp'].sort(),
    );
  });

  it('fills every main row to the same width', () => {
    const main = KEYBOARD_ROWS.filter((r) => r.x === 0);
    expect(main).toHaveLength(6);
    for (const r of main) expect(rowWidth(r.cells), `row at y ${r.y}`).toBe(MAIN_WIDTH);
  });

  it('keeps keys inside the diagram and never overlapping', () => {
    for (const k of INPUTS) {
      expect(k.x).toBeGreaterThanOrEqual(0);
      expect(k.y).toBeGreaterThanOrEqual(0);
      expect(k.x + k.w).toBeLessThanOrEqual(DIAGRAM_WIDTH + EPS);
      expect(k.y + k.h).toBeLessThanOrEqual(DIAGRAM_HEIGHT + EPS);
    }
    for (const k of KEYBOARD_KEYS) expect(k.x + k.w).toBeLessThanOrEqual(KEYBOARD_WIDTH);
    for (let i = 0; i < INPUTS.length; i++)
      for (let j = i + 1; j < INPUTS.length; j++) {
        const a = INPUTS[i]!;
        const b = INPUTS[j]!;
        const overlap =
          a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y < b.y + b.h - EPS && b.y < a.y + a.h - EPS;
        expect(overlap, `${a.id} and ${b.id}`).toBe(false);
      }
  });

  it('gives every key a name and a cap', () => {
    for (const k of INPUTS) {
      expect(k.cap.trim()).not.toBe('');
      expect(inputName(k.id).trim()).not.toBe('');
    }
    expect(inputName('ShiftLeft')).toBe('Left Shift');
    expect(inputName('Mouse1')).toBe('Left mouse button');
  });

  it('finds a diagram key for every canonical hotkey key on a full-size keyboard', () => {
    const names = [
      ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split(''),
      ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`),
      ...Array.from({ length: 10 }, (_, i) => `num${i}`),
      ...['Escape', 'Enter', 'Space', 'Delete', 'Up', 'Down', 'Left', 'Right', 'Tab', 'Backspace'],
      ...['Home', 'End', 'PageUp', 'PageDown', 'Insert', 'Plus'],
      ...['-', '`', '=', '[', ']', '\\', ';', "'", ',', '.', '/'],
    ];
    for (const n of names) {
      const key = normalizeHotkey(n);
      expect(key, n).not.toBeNull();
      expect(keyIdForHotkeyKey(key!), n).not.toBeNull();
    }
    expect(keyIdForHotkeyKey('Plus')).toBe('=');
    expect(keyIdForHotkeyKey('F13')).toBeNull();
    expect(keyIdForHotkeyKey('Mouse1')).toBeNull();
  });
});
