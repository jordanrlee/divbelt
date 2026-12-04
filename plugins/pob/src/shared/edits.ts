import { CHANGE_OPS, type BuildChange, type BuildEdits, type ConfigValue } from './types';

/** A change to the edits: a number sets a field, null puts the build's own value back. */
export interface EditPatch {
  mainGroup?: number | null;
  mainSkill?: number | null;
  level?: number | null;
  config?: Record<string, ConfigValue>;
  /** The whole change list; null removes every change. */
  changes?: BuildChange[] | null;
}

const MAX_LEVEL = 100;
/** More changes than a player makes by hand; the replay of each load stays quick. */
export const MAX_CHANGES = 200;

const isChange = (c: unknown): c is BuildChange => {
  const r = c as Partial<BuildChange> | null;
  return (
    !!r &&
    Number.isInteger(r.id) &&
    (CHANGE_OPS as readonly string[]).includes(r.op as string) &&
    !!r.args &&
    typeof r.args === 'object' &&
    !Array.isArray(r.args) &&
    typeof r.label === 'string'
  );
};

const whole = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : undefined;

/** Applies a patch; picking another main group drops the active skill picked inside the old one. */
export function mergeEdits(base: BuildEdits, patch: EditPatch): BuildEdits {
  const out: BuildEdits = { ...base, config: { ...base.config } };
  if (patch.mainGroup !== undefined) {
    if (patch.mainGroup !== out.mainGroup) delete out.mainSkill;
    if (patch.mainGroup === null) delete out.mainGroup;
    else out.mainGroup = whole(patch.mainGroup, 1, 999);
  }
  if (patch.mainSkill !== undefined) {
    if (patch.mainSkill === null) delete out.mainSkill;
    else out.mainSkill = whole(patch.mainSkill, 1, 99);
  }
  if (patch.level !== undefined) {
    if (patch.level === null) delete out.level;
    else out.level = whole(patch.level, 1, MAX_LEVEL);
  }
  if (patch.changes !== undefined) {
    const list = Array.isArray(patch.changes) ? patch.changes.filter(isChange).slice(0, MAX_CHANGES) : [];
    if (list.length) out.changes = list;
    else delete out.changes;
  }
  for (const [k, v] of Object.entries(patch.config ?? {})) {
    if (v === null || v === undefined) delete out.config![k];
    else if (typeof v === 'boolean' || typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)))
      out.config![k] = v;
  }
  return out;
}

/** The same edits with no empty fields and config in name order, so equal edits compare equal. */
export function normalizeEdits(e: BuildEdits): BuildEdits {
  const out: BuildEdits = {};
  if (e.mainGroup !== undefined) out.mainGroup = e.mainGroup;
  if (e.mainSkill !== undefined) out.mainSkill = e.mainSkill;
  if (e.level !== undefined) out.level = e.level;
  const keys = Object.keys(e.config ?? {}).sort();
  if (keys.length) out.config = Object.fromEntries(keys.map((k) => [k, e.config![k]!]));
  if (e.changes?.length) out.changes = e.changes;
  return out;
}

/** How many changes the edits hold, for the page. */
export const editCount = (e: BuildEdits): number =>
  (e.mainGroup !== undefined || e.mainSkill !== undefined ? 1 : 0) +
  (e.level !== undefined ? 1 : 0) +
  Object.keys(e.config ?? {}).length +
  (e.changes?.length ?? 0);
