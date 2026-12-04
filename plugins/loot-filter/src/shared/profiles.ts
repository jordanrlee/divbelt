import type { BlockRef, Profile, ProfileSummary, RuleEdit, StylePatch } from './types';

export const DEFAULT_PROFILE_ID = 'default';

export function emptyProfile(id: string, name: string, source: string | null = null): Profile {
  return { id, name, source, rules: [], categories: {}, overrides: [], moves: [], tierRules: {} };
}

export const editCount = (p: Profile): number =>
  p.rules.length + Object.keys(p.categories).length + p.overrides.length + p.moves.length;

export const summary = (p: Profile): ProfileSummary => ({
  id: p.id,
  name: p.name,
  source: p.source,
  edits: editCount(p),
});

/** Removes every edit, so the profile writes the base filter as it is. */
export const resetProfile = (p: Profile): Profile => ({ ...emptyProfile(p.id, p.name, p.source) });

const sameRef = (a: BlockRef, b: BlockRef) => a.index === b.index && a.hash === b.hash;

const isEmptyEdit = (e: RuleEdit) =>
  !e.visibility && !Object.keys(e.style ?? {}).length && !Object.keys(e.ranges ?? {}).length;

/** Merges a change into a rule's edit; an edit with nothing left is dropped. */
export function editRule(
  p: Profile,
  ref: BlockRef,
  change: Omit<RuleEdit, 'ref'> & { originalVisibility?: string },
): Profile {
  const prior = p.rules.find((e) => sameRef(e.ref, ref)) ?? { ref };
  const next: RuleEdit = { ref };
  const visibility = change.visibility ?? prior.visibility;
  if (visibility && visibility !== change.originalVisibility) next.visibility = visibility;
  const style = { ...(prior.style ?? {}), ...(change.style ?? {}) };
  if (Object.keys(style).length) next.style = style;
  const ranges = { ...(prior.ranges ?? {}), ...(change.ranges ?? {}) };
  if (Object.keys(ranges).length) next.ranges = ranges;
  const rest = p.rules.filter((e) => !sameRef(e.ref, ref));
  return {
    ...p,
    rules: isEmptyEdit(next) ? rest : [...rest, next].sort((a, b) => a.ref.index - b.ref.index),
  };
}

export const revertRule = (p: Profile, ref: BlockRef): Profile => ({
  ...p,
  rules: p.rules.filter((e) => !sameRef(e.ref, ref)),
});

/** Sets a category's whole group style; an empty style removes it. */
export function styleCategory(p: Profile, key: string, patch: StylePatch): Profile {
  if (!Object.keys(patch).length) return revertCategory(p, key);
  return { ...p, categories: { ...p.categories, [key]: patch } };
}

export function revertCategory(p: Profile, key: string): Profile {
  const categories = { ...p.categories };
  delete categories[key];
  return { ...p, categories };
}

/** Reads stored profiles, dropping anything malformed. */
export function readProfiles(raw: unknown): Profile[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x): Profile[] => {
    if (!x || typeof x !== 'object') return [];
    const o = x as Partial<Profile>;
    if (typeof o.id !== 'string' || typeof o.name !== 'string') return [];
    return [
      {
        ...emptyProfile(o.id, o.name, typeof o.source === 'string' ? o.source : null),
        rules: Array.isArray(o.rules) ? o.rules : [],
        categories: o.categories && typeof o.categories === 'object' ? o.categories : {},
        overrides: Array.isArray(o.overrides) ? o.overrides : [],
        moves: Array.isArray(o.moves) ? o.moves : [],
        tierRules: o.tierRules && typeof o.tierRules === 'object' ? o.tierRules : {},
      },
    ];
  });
}
