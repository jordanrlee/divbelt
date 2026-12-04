export interface HotkeyDef {
  id: string;
  label: string;
  default: string | null;
  /** Fires only while the game window has focus. */
  gameOnly?: boolean;
}

const MOD_ORDER = ['Ctrl', 'Alt', 'Shift', 'Meta'] as const;
const MOD_ALIASES: Record<string, (typeof MOD_ORDER)[number]> = {
  ctrl: 'Ctrl',
  control: 'Ctrl',
  commandorcontrol: 'Ctrl',
  cmdorctrl: 'Ctrl',
  alt: 'Alt',
  option: 'Alt',
  shift: 'Shift',
  meta: 'Meta',
  super: 'Meta',
  cmd: 'Meta',
  command: 'Meta',
  win: 'Meta',
};
const KEY_ALIASES: Record<string, string> = {
  esc: 'Escape',
  escape: 'Escape',
  return: 'Enter',
  enter: 'Enter',
  space: 'Space',
  ' ': 'Space',
  plus: 'Plus',
  '+': 'Plus',
  del: 'Delete',
  delete: 'Delete',
  up: 'Up',
  arrowup: 'Up',
  down: 'Down',
  arrowdown: 'Down',
  left: 'Left',
  arrowleft: 'Left',
  right: 'Right',
  arrowright: 'Right',
  tab: 'Tab',
  backspace: 'Backspace',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  insert: 'Insert',
};

/** Canonical form "Ctrl+Alt+Shift+K", or null when the text is not one valid key with optional modifiers. */
export function normalizeHotkey(text: string | null | undefined): string | null {
  if (!text) return null;
  const t = text === '+' ? 'Plus' : text.endsWith('++') ? `${text.slice(0, -1)}Plus` : text;
  const parts = t.split('+').map((p) => p.trim());
  if (parts.some((p) => p === '')) return null;
  const mods = new Set<string>();
  let key: string | null = null;
  for (const raw of parts) {
    const lower = raw.toLowerCase();
    const mod = MOD_ALIASES[lower];
    if (mod) {
      mods.add(mod);
      continue;
    }
    if (key !== null) return null;
    key = normalizeKey(raw);
    if (key === null) return null;
  }
  if (key === null) return null;
  return [...MOD_ORDER.filter((m) => mods.has(m)), key].join('+');
}

const PUNCTUATION_KEYS = new Set(['-', '`', '=', '[', ']', String.fromCharCode(92), ';', "'", ',', '.', '/']);

function normalizeKey(raw: string): string | null {
  const lower = raw.toLowerCase();
  if (KEY_ALIASES[lower]) return KEY_ALIASES[lower];
  if (/^[a-z0-9]$/i.test(raw)) return raw.toUpperCase();
  if (/^f([1-9]|1[0-9]|2[0-4])$/i.test(raw)) return raw.toUpperCase();
  if (/^num(pad)?[0-9]$/i.test(raw)) return `num${raw.slice(-1)}`;
  if (PUNCTUATION_KEYS.has(raw)) return raw;
  return null;
}

/** Electron accelerator for a canonical hotkey. */
export function toAccelerator(hotkey: string): string {
  return hotkey
    .split('+')
    .map((p) => (p === 'Ctrl' ? 'CommandOrControl' : p === 'Meta' ? 'Super' : p))
    .join('+');
}

export interface HotkeyConflict {
  hotkey: string;
  ids: string[];
}

/** Lists every hotkey bound to more than one id; unbound ids are ignored. */
export function findConflicts(bindings: Record<string, string | null>): HotkeyConflict[] {
  const byKey = new Map<string, string[]>();
  for (const [id, raw] of Object.entries(bindings)) {
    const hk = normalizeHotkey(raw);
    if (!hk) continue;
    byKey.set(hk, [...(byKey.get(hk) ?? []), id]);
  }
  return [...byKey.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([hotkey, ids]) => ({ hotkey, ids: ids.sort() }));
}

/** Builds a canonical hotkey from a DOM keyboard event, or null for a lone modifier. */
export function hotkeyFromKeyboardEvent(e: {
  key: string;
  code: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}): string | null {
  if (['Control', 'Alt', 'Shift', 'Meta', 'OS'].includes(e.key)) return null;
  let key: string | null;
  if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3);
  else if (/^Digit[0-9]$/.test(e.code)) key = e.code.slice(5);
  else if (/^Numpad[0-9]$/.test(e.code)) key = `num${e.code.slice(6)}`;
  else key = normalizeKey(e.key);
  if (!key) return null;
  const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Meta'].filter(
    Boolean,
  );
  return [...mods, key].join('+');
}
