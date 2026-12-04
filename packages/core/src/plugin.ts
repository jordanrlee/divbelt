import type { HotkeyDef } from './hotkeys';
import type { SettingsSchema } from './settings';

export type PanelAnchor =
  'center' | 'top-left' | 'top-right' | 'left' | 'right' | 'bottom' | 'cursor' | 'cursor-center';

export interface PanelSpec {
  id: string;
  title: string;
  defaultSize: { width: number; height: number };
  anchor: PanelAnchor;
  /** Takes mouse input while shown; false keeps the panel click-through. */
  interactive: boolean;
  /** Closes on Escape and on a click outside the panel. */
  transient?: boolean;
  resizable?: boolean;
  /** Shows a frame with a drag handle and a close button. */
  framed?: boolean;
  /** Draws no card behind the panel; the panel draws its own shape. Move mode still shows the card. */
  bare?: boolean;
  /** Takes keyboard focus from the game when it opens, such as a panel with a text field. */
  takesFocus?: boolean;
}

export type PageGroup = 'build' | 'crafting' | 'trade' | 'league' | 'stash' | 'utilities';

/** Sidebar groups in display order. */
export const PAGE_GROUPS: ReadonlyArray<{ id: PageGroup; title: string }> = [
  { id: 'build', title: 'Build' },
  { id: 'crafting', title: 'Crafting' },
  { id: 'trade', title: 'Trade' },
  { id: 'league', title: 'League & maps' },
  { id: 'stash', title: 'Stash & filter' },
  { id: 'utilities', title: 'Utilities' },
];

export interface PageSpec {
  id: string;
  title: string;
  icon: string;
  /** Sidebar group of the page; a page without one goes in Utilities. */
  group?: PageGroup;
  /** Shows the page in the fixed sidebar footer, not in the scrolling tool list. */
  pinned?: boolean;
}

export interface PluginManifest {
  id: string;
  name: string;
  description: string;
  icon: string;
  settings?: SettingsSchema;
  hotkeys?: HotkeyDef[];
  panels?: PanelSpec[];
  pages?: PageSpec[];
}

export const PLUGIN_ID = /^[a-z][a-z0-9-]{1,40}$/;

/** Lists the problems that make a manifest unusable; empty when it is valid. */
export function validateManifest(m: PluginManifest): string[] {
  const problems: string[] = [];
  if (!PLUGIN_ID.test(m.id)) problems.push(`bad id "${m.id}"`);
  if (!m.name.trim()) problems.push('empty name');
  const dup = (label: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) problems.push(`duplicate ${label} "${id}"`);
      seen.add(id);
    }
  };
  dup(
    'panel',
    (m.panels ?? []).map((p) => p.id),
  );
  dup(
    'page',
    (m.pages ?? []).map((p) => p.id),
  );
  dup(
    'hotkey',
    (m.hotkeys ?? []).map((h) => h.id),
  );
  dup(
    'setting',
    (m.settings?.sections ?? []).flatMap((s) => s.fields.map((f) => f.key)),
  );
  return problems;
}

/** Global id for a plugin-owned thing, such as "notes/panel". */
export const qualify = (pluginId: string, localId: string): string => `${pluginId}/${localId}`;
