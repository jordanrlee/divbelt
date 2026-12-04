import { cleanText } from './compose';
import type { CustomMessage, Presets, Target } from './types';

export const SLOT_COUNT = 12;
export const QUICK_MAX = 12;
export const TEXT_MAX = 240;

export const slotHotkeyId = (slot: number): string => `custom-${slot}`;

export const DEFAULT_QUICK_REPLIES: readonly string[] = ['One moment', 'Sold, sorry', 'Invite sent'];

export const DEFAULT_CUSTOM: readonly CustomMessage[] = [
  { id: 1, text: 'Wait until I say', target: 'party', slot: 1 },
  { id: 2, text: 'Everybody zone in', target: 'party', slot: 2 },
  { id: 3, text: "Zone in but don't move", target: 'party', slot: 3 },
];

export const defaultPresets = (): Presets => ({
  quickReplies: [...DEFAULT_QUICK_REPLIES],
  custom: DEFAULT_CUSTOM.map((m) => ({ ...m })),
});

const TARGETS = new Set<Target>(['party', 'guild', 'whisper-last', 'local']);

export const clip = (s: string): string => cleanText(s).slice(0, TEXT_MAX);

/** Keeps the text quick replies up to the limit; blanks stay so a new row can be typed into. */
export function cleanQuickReplies(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r): r is string => typeof r === 'string')
    .map((r) => r.replace(/\s+/g, ' ').slice(0, TEXT_MAX))
    .slice(0, QUICK_MAX);
}

/** The quick replies to offer: no blanks and no repeats. */
export const usableReplies = (list: readonly string[]): string[] => [
  ...new Set(list.map(clip).filter(Boolean)),
];

/** Keeps only well-formed custom messages with unique ids and slots, up to the slot count. */
export function cleanCustom(raw: unknown): CustomMessage[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<number>();
  const slots = new Set<number>();
  const out: CustomMessage[] = [];
  for (const r of raw as Array<Partial<CustomMessage> | null>) {
    if (!r || !Number.isInteger(r.id) || !Number.isInteger(r.slot) || typeof r.text !== 'string') continue;
    const id = r.id!;
    const slot = r.slot!;
    if (slot < 1 || slot > SLOT_COUNT || ids.has(id) || slots.has(slot)) continue;
    if (!TARGETS.has(r.target as Target)) continue;
    ids.add(id);
    slots.add(slot);
    out.push({ id, text: r.text.replace(/\s+/g, ' ').slice(0, TEXT_MAX), target: r.target as Target, slot });
  }
  return out.slice(0, SLOT_COUNT);
}

/** The lowest hotkey slot no message holds, or null when all are taken. */
export function freeSlot(list: readonly CustomMessage[]): number | null {
  const used = new Set(list.map((m) => m.slot));
  for (let s = 1; s <= SLOT_COUNT; s++) if (!used.has(s)) return s;
  return null;
}
