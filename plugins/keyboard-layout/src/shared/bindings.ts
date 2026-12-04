import { normalizeHotkey } from '@divbelt/core';
import { INPUTS, inputById, inputName, keyIdForHotkeyKey } from './layout';

export const MODIFIERS = ['Ctrl', 'Alt', 'Shift'] as const;
export type Modifier = (typeof MODIFIERS)[number];

/** A modifier layer in canonical order, such as "", "Ctrl" or "Ctrl+Shift". */
export type Layer = string;

/** Every layer: none, each modifier, and each combination. */
export const LAYERS: readonly Layer[] = [
  '',
  'Ctrl',
  'Alt',
  'Shift',
  'Ctrl+Alt',
  'Ctrl+Shift',
  'Alt+Shift',
  'Ctrl+Alt+Shift',
];

export const ACTION_MAX = 60;
export const NOTE_MAX = 200;

/** A binding the user entered for the game. */
export interface GameBinding {
  /** Diagram key or mouse button id. */
  key: string;
  layer: Layer;
  action: string;
  note: string;
}

/** A hotkey of a DivBelt tool, as the user bound it. */
export interface ToolHotkey {
  id: string;
  pluginId: string;
  label: string;
  hotkey: string;
}

/** Everything the page and the panel show. */
export interface KeyboardState {
  tools: ToolHotkey[];
  game: GameBinding[];
}

/** Builds the canonical layer from a set of modifiers. */
export const layerOf = (mods: Iterable<string>): Layer => {
  const set = new Set(mods);
  return MODIFIERS.filter((m) => set.has(m)).join('+');
};

export const layerMods = (layer: Layer): Modifier[] => MODIFIERS.filter((m) => layer.split('+').includes(m));

export const isLayer = (v: unknown): v is Layer => typeof v === 'string' && LAYERS.includes(v);

/** The unique combination id of a key on a layer, such as "Ctrl+Q". */
export const comboId = (key: string, layer: Layer): string => (layer ? `${layer}+${key}` : key);

/** The combination as the user reads it, such as "Ctrl+Left mouse button". */
export const comboLabel = (key: string, layer: Layer): string => comboId(inputName(key), layer);

/** Where a tool hotkey lands on the diagram; null for keys the diagram lacks or Windows key combinations. */
export function placeHotkey(hotkey: string): { key: string; layer: Layer } | null {
  const hk = normalizeHotkey(hotkey);
  if (!hk) return null;
  const parts = hk.split('+');
  const keyName = parts.pop()!;
  if (parts.includes('Meta')) return null;
  const key = keyIdForHotkeyKey(keyName);
  return key ? { key, layer: layerOf(parts) } : null;
}

export type KeyKind = 'tool' | 'game' | 'conflict';

/** What one key does on one layer. */
export interface KeyInfo {
  tools: ToolHotkey[];
  game: GameBinding | null;
  kind: KeyKind;
}

/** Maps tool hotkeys and game bindings onto diagram keys for one layer; keys with neither are absent. */
export function keyMap(state: KeyboardState, layer: Layer): Map<string, KeyInfo> {
  const map = new Map<string, KeyInfo>();
  const at = (key: string) => {
    let info = map.get(key);
    if (!info) map.set(key, (info = { tools: [], game: null, kind: 'tool' }));
    return info;
  };
  for (const t of state.tools) {
    const p = placeHotkey(t.hotkey);
    if (p && p.layer === layer) at(p.key).tools.push(t);
  }
  for (const g of state.game) if (g.layer === layer && inputById(g.key)) at(g.key).game = g;
  for (const info of map.values()) {
    info.kind = info.game && info.tools.length ? 'conflict' : info.game ? 'game' : 'tool';
  }
  return map;
}

/** Combination ids where a game binding and a tool hotkey share the same keys. */
export function conflicts(state: KeyboardState): Set<string> {
  const tools = new Set(
    state.tools.flatMap((t) => {
      const p = placeHotkey(t.hotkey);
      return p ? [comboId(p.key, p.layer)] : [];
    }),
  );
  return new Set(state.game.map((g) => comboId(g.key, g.layer)).filter((c) => tools.has(c)));
}

/** One line of the full bindings list. */
export type BindingRow =
  | { kind: 'game'; combo: string; key: string; layer: Layer; binding: GameBinding; conflict: boolean }
  | { kind: 'tool'; combo: string; key: string | null; layer: Layer; tool: ToolHotkey; conflict: boolean };

const UNPLACED = Number.MAX_SAFE_INTEGER;
const ORDER = new Map(INPUTS.map((i, n) => [i.id, n]));

/** Every binding in one list, ordered by layer, then by key position. */
export function bindingRows(state: KeyboardState): BindingRow[] {
  const clash = conflicts(state);
  const rows: BindingRow[] = [
    ...state.game.map((g): BindingRow => {
      const combo = comboId(g.key, g.layer);
      return { kind: 'game', combo, key: g.key, layer: g.layer, binding: g, conflict: clash.has(combo) };
    }),
    ...state.tools.map((t): BindingRow => {
      const p = placeHotkey(t.hotkey);
      const combo = p ? comboId(p.key, p.layer) : t.hotkey;
      return {
        kind: 'tool',
        combo,
        key: p?.key ?? null,
        layer: p?.layer ?? '',
        tool: t,
        conflict: clash.has(combo),
      };
    }),
  ];
  const pos = (r: BindingRow) => (r.key === null ? UNPLACED : (ORDER.get(r.key) ?? UNPLACED));
  return rows.sort(
    (a, b) =>
      LAYERS.indexOf(a.layer) - LAYERS.indexOf(b.layer) ||
      pos(a) - pos(b) ||
      (a.kind === b.kind ? 0 : a.kind === 'game' ? -1 : 1),
  );
}

/** The combination text a list row shows. */
export const rowCombo = (r: BindingRow): string =>
  r.key === null && r.kind === 'tool' ? r.tool.hotkey : comboLabel(r.key!, r.layer);
