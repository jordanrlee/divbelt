import { describe, expect, it, vi } from 'vitest';
import {
  clampRect,
  coerceSetting,
  createEventBus,
  defaultsOf,
  findConflicts,
  hotkeyFromKeyboardEvent,
  normalizeHotkey,
  rectContains,
  resolveSettings,
  toAccelerator,
  validateManifest,
  type SettingsSchema,
} from '../src';

describe('event bus', () => {
  it('delivers, unsubscribes and isolates throwing listeners', () => {
    const errors: unknown[] = [];
    const bus = createEventBus<{ a: number }>((e) => errors.push(e));
    const seen: number[] = [];
    bus.on('a', () => {
      throw new Error('boom');
    });
    const off = bus.on('a', (n) => seen.push(n));
    bus.emit('a', 1);
    off();
    bus.emit('a', 2);
    expect(seen).toEqual([1]);
    expect(errors).toHaveLength(2);
  });

  it('once fires a single time', () => {
    const bus = createEventBus<{ a: number }>();
    const fn = vi.fn();
    bus.once('a', fn);
    bus.emit('a', 1);
    bus.emit('a', 2);
    expect(fn).toHaveBeenCalledOnce();
  });
});

describe('hotkeys', () => {
  it.each([
    ['ctrl+d', 'Ctrl+D'],
    ['Shift+Ctrl+k', 'Ctrl+Shift+K'],
    ['CommandOrControl+Alt+F5', 'Ctrl+Alt+F5'],
    ['Ctrl++', 'Ctrl+Plus'],
    ['alt+esc', 'Alt+Escape'],
    ['Shift+1', 'Shift+1'],
    ['F12', 'F12'],
  ])('normalizes %s', (raw, want) => expect(normalizeHotkey(raw)).toBe(want));

  it.each(['', 'Ctrl', 'Ctrl+A+B', 'Ctrl+Nope', 'Ctrl+'])('rejects "%s"', (raw) =>
    expect(normalizeHotkey(raw)).toBeNull(),
  );

  it('maps to Electron accelerators', () => {
    expect(toAccelerator('Ctrl+Shift+K')).toBe('CommandOrControl+Shift+K');
  });

  it('finds conflicts across ids regardless of spelling', () => {
    expect(findConflicts({ a: 'ctrl+d', b: 'Ctrl+D', c: 'Alt+D', d: null })).toEqual([
      { hotkey: 'Ctrl+D', ids: ['a', 'b'] },
    ]);
  });

  it('reads keyboard events by physical key', () => {
    const ev = { key: '!', code: 'Digit1', ctrlKey: false, altKey: false, shiftKey: true, metaKey: false };
    expect(hotkeyFromKeyboardEvent(ev)).toBe('Shift+1');
    expect(hotkeyFromKeyboardEvent({ ...ev, key: 'Shift', code: 'ShiftLeft' })).toBeNull();
  });
});

describe('settings', () => {
  const schema: SettingsSchema = {
    sections: [
      {
        id: 'main',
        title: 'Main',
        fields: [
          { type: 'boolean', key: 'on', label: 'On', default: true },
          { type: 'number', key: 'opacity', label: 'Opacity', default: 0.9, min: 0.2, max: 1 },
          {
            type: 'select',
            key: 'mode',
            label: 'Mode',
            default: 'a',
            options: [
              { value: 'a', label: 'A' },
              { value: 'b', label: 'B' },
            ],
          },
          { type: 'string', key: 'name', label: 'Name', default: '', maxLength: 3 },
        ],
      },
    ],
  };

  it('fills defaults, clamps numbers and drops bad values', () => {
    expect(defaultsOf(schema)).toEqual({ on: true, opacity: 0.9, mode: 'a', name: '' });
    expect(resolveSettings(schema, { on: 'yes', opacity: 5, mode: 'z', name: 'abcdef', extra: 1 })).toEqual({
      on: true,
      opacity: 1,
      mode: 'a',
      name: 'abc',
    });
    expect(coerceSetting(schema.sections[0]!.fields[1]!, Number.NaN)).toBe(0.9);
  });
});

describe('geometry', () => {
  it('clamps rects into bounds', () => {
    const b = { x: 0, y: 0, width: 100, height: 100 };
    expect(clampRect({ x: 90, y: -5, width: 20, height: 20 }, b)).toEqual({
      x: 80,
      y: 0,
      width: 20,
      height: 20,
    });
    expect(clampRect({ x: 0, y: 0, width: 200, height: 50 }, b).width).toBe(100);
    expect(rectContains(b, { x: 100, y: 0 })).toBe(false);
  });
});

describe('manifest', () => {
  it('reports bad ids and duplicates', () => {
    expect(
      validateManifest({
        id: 'Bad Id',
        name: ' ',
        description: '',
        icon: 'x',
        panels: [
          { id: 'p', title: 'P', anchor: 'center', interactive: true, defaultSize: { width: 1, height: 1 } },
          { id: 'p', title: 'P', anchor: 'center', interactive: true, defaultSize: { width: 1, height: 1 } },
        ],
      }),
    ).toEqual(['bad id "Bad Id"', 'empty name', 'duplicate panel "p"']);
  });
});
