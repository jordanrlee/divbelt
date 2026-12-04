import raw from './default-profiles.json';
import type { Choice, Profile, ProfileIcon, StatWeight } from './types';
import { AUTO, FROM_BUILD } from './types';

interface RawProfile {
  id: string;
  name: string;
  description: string;
  icon: string;
  autoSlots: string[];
  autoKeywords: string[];
  stats: StatWeight[];
}

/** The profiles the app ships with, as fresh copies. */
export function defaultProfiles(): Profile[] {
  return (raw as RawProfile[]).map((p) => ({
    ...structuredClone(p),
    icon: p.icon as ProfileIcon,
    builtin: true,
  }));
}

export const defaultProfile = (id: string): Profile | undefined => defaultProfiles().find((p) => p.id === id);

/** Every stat any default profile weights, once per label and first id, sorted by label. */
export function statCatalog(): StatWeight[] {
  const seen = new Map<string, StatWeight>();
  for (const p of raw as RawProfile[])
    for (const s of p.stats) {
      const key = s.ids[0]!;
      if (!seen.has(key)) seen.set(key, { ids: [...s.ids], label: s.label, weight: s.weight });
    }
  return [...seen.values()].sort((a, b) => a.label.localeCompare(b.label));
}

export const MAX_NAME = 40;
export const MAX_WEIGHT = 1000;

/** Rounds a weight to three decimals and keeps it within 0..MAX_WEIGHT. */
export const cleanWeight = (w: number): number =>
  Number.isFinite(w) ? Math.min(MAX_WEIGHT, Math.max(0, Math.round(w * 1000) / 1000)) : 0;

/** Repairs a stored or edited profile so the rest of the code can trust its shape. */
export function cleanProfile(p: Partial<Profile> & { id: string }): Profile {
  const stats: StatWeight[] = [];
  const used = new Set<string>();
  for (const s of Array.isArray(p.stats) ? p.stats : []) {
    const ids = (Array.isArray(s?.ids) ? s.ids : []).filter(
      (id): id is string => typeof id === 'string' && /^[a-z]+\.[\w.]+$/.test(id) && !used.has(id),
    );
    if (!ids.length) continue;
    ids.forEach((id) => used.add(id));
    stats.push({
      ids,
      label: typeof s.label === 'string' && s.label ? s.label : ids[0]!,
      weight: cleanWeight(Number(s.weight)),
      ...(Array.isArray(s.slots) && s.slots.length
        ? { slots: s.slots.filter((x) => typeof x === 'string') }
        : {}),
    });
  }
  const name = (typeof p.name === 'string' ? p.name.trim() : '').slice(0, MAX_NAME);
  return {
    id: p.id,
    name: name || 'Untitled profile',
    description: typeof p.description === 'string' ? p.description : '',
    icon: (p.icon ?? 'custom') as ProfileIcon,
    builtin: Boolean(p.builtin),
    autoSlots: Array.isArray(p.autoSlots) ? p.autoSlots : [],
    autoKeywords: Array.isArray(p.autoKeywords) ? p.autoKeywords : [],
    stats,
  };
}

/** A name not used by any profile yet, such as "Caster copy 2". */
export function uniqueName(base: string, profiles: readonly Profile[]): string {
  const names = new Set(profiles.map((p) => p.name.toLowerCase()));
  const stem = base.slice(0, MAX_NAME - 3).trim();
  if (!names.has(stem.toLowerCase())) return stem;
  for (let i = 2; ; i++) {
    const n = `${stem} ${i}`;
    if (!names.has(n.toLowerCase())) return n;
  }
}

export const AUTO_CHOICE: Choice = {
  id: AUTO,
  name: 'Auto',
  description: 'Picks a profile from your build, or from the item when no build is active',
  icon: 'auto',
};

export const BUILD_CHOICE: Choice = {
  id: FROM_BUILD,
  name: 'From build',
  description: 'Weights the stats of the item your active build wears in this slot',
  icon: 'pob',
};

/** The picker's choices: auto, every profile, then from build. */
export const choices = (profiles: readonly Profile[]): Choice[] => [
  AUTO_CHOICE,
  ...profiles.map((p) => ({ id: p.id, name: p.name, description: p.description, icon: p.icon })),
  BUILD_CHOICE,
];
