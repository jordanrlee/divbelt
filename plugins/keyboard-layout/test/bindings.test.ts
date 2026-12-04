import { describe, expect, it } from 'vitest';
import {
  bindingRows,
  comboId,
  comboLabel,
  conflicts,
  keyMap,
  layerMods,
  layerOf,
  LAYERS,
  placeHotkey,
  rowCombo,
  type GameBinding,
  type KeyboardState,
  type ToolHotkey,
} from '../src/shared/bindings';

const tool = (hotkey: string, id = hotkey): ToolHotkey => ({
  id: `t/${id}`,
  pluginId: 'notes',
  label: `Do ${id}`,
  hotkey,
});
const game = (key: string, layer: string, action: string, note = ''): GameBinding => ({
  key,
  layer,
  action,
  note,
});

describe('layers', () => {
  it('orders modifiers the same way every time', () => {
    expect(layerOf(['Shift', 'Ctrl'])).toBe('Ctrl+Shift');
    expect(layerOf([])).toBe('');
    expect(layerMods('Ctrl+Alt+Shift')).toEqual(['Ctrl', 'Alt', 'Shift']);
    expect(layerMods('')).toEqual([]);
    expect(LAYERS).toHaveLength(8);
    for (const l of LAYERS) expect(layerOf(layerMods(l))).toBe(l);
  });

  it('builds combination ids and labels', () => {
    expect(comboId('Q', '')).toBe('Q');
    expect(comboId('Q', 'Ctrl+Alt')).toBe('Ctrl+Alt+Q');
    expect(comboLabel('Mouse1', 'Shift')).toBe('Shift+Left mouse button');
  });
});

describe('placeHotkey', () => {
  it('maps canonical and loose hotkeys onto a key and layer', () => {
    expect(placeHotkey('Alt+K')).toEqual({ key: 'K', layer: 'Alt' });
    expect(placeHotkey('shift+ctrl+f5')).toEqual({ key: 'F5', layer: 'Ctrl+Shift' });
    expect(placeHotkey('Ctrl+num4')).toEqual({ key: 'num4', layer: 'Ctrl' });
    expect(placeHotkey('Ctrl+Plus')).toEqual({ key: '=', layer: 'Ctrl' });
    expect(placeHotkey('Space')).toEqual({ key: 'Space', layer: '' });
  });

  it('skips Windows key combinations, keys off the diagram and bad text', () => {
    expect(placeHotkey('Meta+K')).toBeNull();
    expect(placeHotkey('F20')).toBeNull();
    expect(placeHotkey('Ctrl+')).toBeNull();
    expect(placeHotkey('')).toBeNull();
  });
});

describe('keyMap', () => {
  const state: KeyboardState = {
    tools: [tool('Alt+K'), tool('Ctrl+D'), tool('Ctrl+D', 'second'), tool('Meta+X')],
    game: [
      game('Q', '', 'Flask 1'),
      game('D', 'Ctrl', 'Drop'),
      game('Mouse1', '', 'Move'),
      game('Nope', '', 'x'),
    ],
  };

  it('puts each binding on its key for the chosen layer only', () => {
    const none = keyMap(state, '');
    expect([...none.keys()].sort()).toEqual(['Mouse1', 'Q']);
    expect(none.get('Q')).toMatchObject({ kind: 'game', tools: [] });
    const alt = keyMap(state, 'Alt');
    expect([...alt.keys()]).toEqual(['K']);
    expect(alt.get('K')!.kind).toBe('tool');
    expect(alt.get('K')!.game).toBeNull();
    expect(keyMap(state, 'Shift').size).toBe(0);
  });

  it('marks a key with both a game binding and tool hotkeys as a conflict', () => {
    const d = keyMap(state, 'Ctrl').get('D')!;
    expect(d.kind).toBe('conflict');
    expect(d.tools.map((t) => t.id)).toEqual(['t/Ctrl+D', 't/second']);
    expect(d.game!.action).toBe('Drop');
  });

  it('lists the combinations with conflicts', () => {
    expect([...conflicts(state)]).toEqual(['Ctrl+D']);
    expect(conflicts({ tools: [tool('Q')], game: [game('Q', 'Shift', 'x')] }).size).toBe(0);
    expect([...keyMap(state, 'Ctrl+Alt+Shift').keys()]).toEqual([]);
  });
});

describe('bindingRows', () => {
  it('orders rows by layer, then key position, game first on the same keys', () => {
    const rows = bindingRows({
      tools: [tool('Ctrl+D'), tool('Alt+K'), tool('Meta+X')],
      game: [game('D', 'Ctrl', 'Drop'), game('W', '', 'Up'), game('Q', '', 'Flask')],
    });
    expect(rows.map(rowCombo)).toEqual(['Q', 'W', 'Meta+X', 'Ctrl+D', 'Ctrl+D', 'Alt+K']);
    expect(rows.map((r) => r.kind)).toEqual(['game', 'game', 'tool', 'game', 'tool', 'tool']);
    expect(rows.filter((r) => r.conflict).map((r) => r.kind)).toEqual(['game', 'tool']);
  });
});
