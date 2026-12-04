/** The parts of a hotkey binding the sheet reads. */
export interface SheetBinding {
  id: string;
  pluginId: string;
  label: string;
  hotkey: string | null;
  gameOnly: boolean;
}

export interface SheetSource {
  bindings: SheetBinding[];
  conflicts: Array<{ hotkey: string; ids: string[] }>;
  failed: string[];
}

/** ok works; unset has no key; conflict shares its key with another action; failed is held by another app. */
export type SheetStatus = 'ok' | 'unset' | 'conflict' | 'failed';

export interface SheetRow {
  id: string;
  label: string;
  hotkey: string | null;
  gameOnly: boolean;
  status: SheetStatus;
}

export interface SheetGroup {
  pluginId: string;
  name: string;
  rows: SheetRow[];
}

/** Groups every binding under its tool name, tools sorted by name and actions in their own order. */
export function hotkeySheet(state: SheetSource, names: ReadonlyMap<string, string>): SheetGroup[] {
  const conflicted = new Set(state.conflicts.flatMap((c) => c.ids));
  const failed = new Set(state.failed);
  const groups = new Map<string, SheetGroup>();
  for (const b of state.bindings) {
    let g = groups.get(b.pluginId);
    if (!g)
      groups.set(b.pluginId, (g = { pluginId: b.pluginId, name: names.get(b.pluginId) ?? '', rows: [] }));
    g.rows.push({
      id: b.id,
      label: b.label,
      hotkey: b.hotkey,
      gameOnly: b.gameOnly,
      status: !b.hotkey ? 'unset' : conflicted.has(b.id) ? 'conflict' : failed.has(b.id) ? 'failed' : 'ok',
    });
  }
  // a tool that is not in the name list is turned off or gone; its keys do nothing, so the sheet skips it
  return [...groups.values()].filter((g) => g.name).sort((a, b) => a.name.localeCompare(b.name));
}

/** Keeps the groups and rows whose tool name, action or key contains the text. */
export function filterSheet(groups: SheetGroup[], text: string): SheetGroup[] {
  const q = text.trim().toLowerCase();
  if (!q) return groups;
  return groups
    .map((g) =>
      g.name.toLowerCase().includes(q)
        ? g
        : {
            ...g,
            rows: g.rows.filter(
              (r) => r.label.toLowerCase().includes(q) || (r.hotkey ?? '').toLowerCase().includes(q),
            ),
          },
    )
    .filter((g) => g.rows.length > 0);
}
