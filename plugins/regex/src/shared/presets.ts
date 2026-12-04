export const SLOT_COUNT = 8;
export const NAME_MAX = 40;
export const LABEL_MAX = 40;
export const REGEX_MAX = 1000;
export const PRESET_MAX = 50;

export interface Slot {
  label: string;
  regex: string;
}

export interface Preset {
  id: string;
  name: string;
  slots: Slot[];
}

export interface PresetState {
  presets: Preset[];
  activeId: string;
}

export const emptySlot = (): Slot => ({ label: '', regex: '' });

const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');

const cleanSlot = (raw: unknown): Slot => {
  const r = (raw ?? {}) as Record<string, unknown>;
  return { label: text(r.label, LABEL_MAX).trim(), regex: text(r.regex, REGEX_MAX).replace(/[\r\n]+/g, ' ') };
};

const cleanName = (name: unknown, fallback: string): string => text(name, NAME_MAX).trim() || fallback;

/** A preset with the given id and name and eight empty slots. */
export const newPreset = (id: string, name: string): Preset => ({
  id,
  name: cleanName(name, 'Preset'),
  slots: Array.from({ length: SLOT_COUNT }, emptySlot),
});

/** The state a new install starts with: one preset with two example slots. */
export function initialState(id: string): PresetState {
  const p = newPreset(id, 'General');
  p.slots[0] = { label: 'Movement speed', regex: '"movem"' };
  p.slots[1] = { label: 'Rare items', regex: '"y: r"' };
  return { presets: [p], activeId: id };
}

/** Repairs stored data into a valid state, or returns null when nothing usable is there. */
export function normalizeState(raw: unknown): PresetState | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (!Array.isArray(r.presets)) return null;
  const seen = new Set<string>();
  const presets: Preset[] = [];
  for (const item of r.presets.slice(0, PRESET_MAX)) {
    const p = (item ?? {}) as Record<string, unknown>;
    if (typeof p.id !== 'string' || !p.id || seen.has(p.id)) continue;
    seen.add(p.id);
    const slots = Array.isArray(p.slots) ? p.slots : [];
    presets.push({
      id: p.id,
      name: cleanName(p.name, 'Preset'),
      slots: Array.from({ length: SLOT_COUNT }, (_v, i) => cleanSlot(slots[i])),
    });
  }
  if (!presets.length) return null;
  const activeId = presets.some((p) => p.id === r.activeId) ? (r.activeId as string) : presets[0]!.id;
  return { presets, activeId };
}

export const activePreset = (s: PresetState): Preset =>
  s.presets.find((p) => p.id === s.activeId) ?? s.presets[0]!;

/** Adds a preset and makes it active; the list stops growing at the preset limit. */
export function addPreset(s: PresetState, id: string, name: string): PresetState {
  if (s.presets.length >= PRESET_MAX || s.presets.some((p) => p.id === id)) return s;
  return { presets: [...s.presets, newPreset(id, name)], activeId: id };
}

export function renamePreset(s: PresetState, id: string, name: string): PresetState {
  return {
    ...s,
    presets: s.presets.map((p) => (p.id === id ? { ...p, name: cleanName(name, p.name) } : p)),
  };
}

/** Removes a preset, keeps at least one, and moves the active choice to a neighbour when needed. */
export function deletePreset(s: PresetState, id: string): PresetState {
  const i = s.presets.findIndex((p) => p.id === id);
  if (i < 0 || s.presets.length <= 1) return s;
  const presets = s.presets.filter((p) => p.id !== id);
  const activeId = s.activeId === id ? presets[Math.min(i, presets.length - 1)]!.id : s.activeId;
  return { presets, activeId };
}

export function setActive(s: PresetState, id: string): PresetState {
  return s.presets.some((p) => p.id === id) ? { ...s, activeId: id } : s;
}

/** Replaces one slot of a preset; index is 0 to 7. */
export function setSlot(s: PresetState, presetId: string, index: number, slot: Slot): PresetState {
  if (!Number.isInteger(index) || index < 0 || index >= SLOT_COUNT) return s;
  return {
    ...s,
    presets: s.presets.map((p) =>
      p.id === presetId ? { ...p, slots: p.slots.map((x, i) => (i === index ? cleanSlot(slot) : x)) } : p,
    ),
  };
}

/** The search text of a slot in the active preset, or an empty string. */
export const activeSlotRegex = (s: PresetState, index: number): string =>
  activePreset(s).slots[index]?.regex.trim() ?? '';

/** The hotkey id for a slot, such as "slot-1" for index 0. */
export const slotHotkeyId = (index: number): string => `slot-${index + 1}`;
