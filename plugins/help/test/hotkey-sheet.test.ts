import { describe, expect, it } from 'vitest';
import { filterSheet, hotkeySheet, type SheetSource } from '../src/shared/hotkey-sheet';

const state: SheetSource = {
  bindings: [
    {
      id: 'price-check/check',
      pluginId: 'price-check',
      label: 'Check price',
      hotkey: 'Ctrl+D',
      gameOnly: true,
    },
    {
      id: 'price-check/alt',
      pluginId: 'price-check',
      label: 'Check with mods',
      hotkey: 'Alt+D',
      gameOnly: true,
    },
    { id: 'notes/panel', pluginId: 'notes', label: 'Show notes', hotkey: 'Alt+N', gameOnly: false },
    { id: 'notes/clear', pluginId: 'notes', label: 'Clear notes', hotkey: null, gameOnly: true },
    { id: 'economy/panel', pluginId: 'economy', label: 'Show prices', hotkey: 'Alt+D', gameOnly: true },
    { id: 'off/thing', pluginId: 'off', label: 'Hidden', hotkey: 'F9', gameOnly: true },
  ],
  conflicts: [{ hotkey: 'Alt+D', ids: ['price-check/alt', 'economy/panel'] }],
  failed: ['notes/panel'],
};

const names = new Map([
  ['price-check', 'Price check'],
  ['notes', 'Notes'],
  ['economy', 'Economy'],
]);

describe('hotkey sheet', () => {
  it('groups bindings by tool name in name order and keeps the action order', () => {
    const sheet = hotkeySheet(state, names);
    expect(sheet.map((g) => g.name)).toEqual(['Economy', 'Notes', 'Price check']);
    expect(sheet[2]!.rows.map((r) => r.label)).toEqual(['Check price', 'Check with mods']);
  });

  it('shows each key as the user bound it, with its state', () => {
    const rows = hotkeySheet(state, names).flatMap((g) => g.rows);
    const by = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(by['price-check/check']).toEqual({
      id: 'price-check/check',
      label: 'Check price',
      hotkey: 'Ctrl+D',
      gameOnly: true,
      status: 'ok',
    });
    expect(by['price-check/alt']!.status).toBe('conflict');
    expect(by['economy/panel']!.status).toBe('conflict');
    expect(by['notes/panel']!.status).toBe('failed');
    expect(by['notes/clear']!.status).toBe('unset');
    expect(by['notes/panel']!.gameOnly).toBe(false);
  });

  it('leaves out tools that are off', () => {
    expect(hotkeySheet(state, names).some((g) => g.pluginId === 'off')).toBe(false);
  });

  it('is empty without bindings', () => {
    expect(hotkeySheet({ bindings: [], conflicts: [], failed: [] }, names)).toEqual([]);
  });

  it('filters by tool name, action or key', () => {
    const sheet = hotkeySheet(state, names);
    expect(filterSheet(sheet, ' ')).toBe(sheet);
    expect(filterSheet(sheet, 'notes').map((g) => [g.name, g.rows.length])).toEqual([['Notes', 2]]);
    expect(filterSheet(sheet, 'alt+d').map((g) => [g.name, g.rows.map((r) => r.id)])).toEqual([
      ['Economy', ['economy/panel']],
      ['Price check', ['price-check/alt']],
    ]);
    expect(filterSheet(sheet, 'mods').flatMap((g) => g.rows.map((r) => r.id))).toEqual(['price-check/alt']);
    expect(filterSheet(sheet, 'zzz')).toEqual([]);
  });
});
