/** The craft file format version this app reads and writes. */
export const SCHEMA_VERSION = 1;

/** Largest craft file accepted, in characters. */
export const FILE_MAX = 256 * 1024;

export const LIMITS = {
  title: 120,
  author: 60,
  gameVersion: 20,
  base: 80,
  mod: 200,
  mods: 12,
  materialName: 80,
  materials: 40,
  count: 100_000,
  action: 300,
  currency: 80,
  result: 300,
  note: 500,
  steps: 100,
  tag: 24,
  tags: 12,
} as const;

export interface Material {
  name: string;
  count: number;
}

export interface CraftStep {
  /** What to do, such as "Use an Exalted Orb until the item has 3 prefixes". */
  action: string;
  /** The currency or omen this step uses, or null for a step without one. */
  currency: string | null;
  /** What the item looks like when the step works. */
  result: string;
  /** Chance that the step works, in percent, or null when unknown. */
  chance: number | null;
  note: string | null;
}

export interface CraftTarget {
  base: string;
  itemLevel: number;
  mods: string[];
}

/** One craft as stored in a file and in the library. */
export interface CraftFile {
  schemaVersion: typeof SCHEMA_VERSION;
  title: string;
  author: string;
  gameVersion: string;
  target: CraftTarget;
  materials: Material[];
  steps: CraftStep[];
  tags: string[];
  /** The user's own rating from 1 to 5, or null when not rated. */
  rating: number | null;
  /** ISO 8601 dates. */
  created: string;
  updated: string;
}

export type Validation = { ok: true; craft: CraftFile } | { ok: false; errors: string[] };

const ROOT_KEYS = [
  'schemaVersion',
  'title',
  'author',
  'gameVersion',
  'target',
  'materials',
  'steps',
  'tags',
  'rating',
  'created',
  'updated',
];
const TARGET_KEYS = ['base', 'itemLevel', 'mods'];
const MATERIAL_KEYS = ['name', 'count'];
const STEP_KEYS = ['action', 'currency', 'result', 'chance', 'note'];
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?)?$/;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const own = (o: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Collects problems while reading one file; each message names where the problem is. */
class Reader {
  readonly errors: string[] = [];

  fail(msg: string): void {
    this.errors.push(msg);
  }

  keys(o: Record<string, unknown>, allowed: string[], where: string): void {
    for (const k of Object.keys(o))
      if (!allowed.includes(k)) this.fail(`${where} has an unknown field "${k.slice(0, 40)}".`);
  }

  text(
    o: Record<string, unknown>,
    key: string,
    where: string,
    opts: { max: number; required?: boolean; fallback?: string; multiline?: boolean },
  ): string {
    if (!own(o, key) || o[key] === undefined) {
      if (opts.required) this.fail(`${where} needs "${key}".`);
      return opts.fallback ?? '';
    }
    return this.str(o[key], `${where} "${key}"`, opts);
  }

  /** One text value; `label` names it in messages. */
  str(v: unknown, label: string, opts: { max: number; required?: boolean; multiline?: boolean }): string {
    if (typeof v !== 'string') {
      this.fail(`${label} must be text.`);
      return '';
    }
    const t = v.trim();
    if (opts.required && !t) this.fail(`${label} is empty.`);
    if (t.length > opts.max) this.fail(`${label} is longer than ${opts.max} characters.`);
    if (CONTROL.test(t) || (!opts.multiline && /[\r\n]/.test(t)))
      this.fail(`${label} has characters that are not allowed.`);
    return t;
  }

  optionalText(o: Record<string, unknown>, key: string, where: string, max: number): string | null {
    if (!own(o, key) || o[key] === null || o[key] === undefined) return null;
    const t = this.text(o, key, where, { max, multiline: key === 'note' });
    return t || null;
  }

  integer(o: Record<string, unknown>, key: string, where: string, min: number, max: number): number {
    const v = o[key];
    if (!own(o, key) || v === undefined) {
      this.fail(`${where} needs "${key}".`);
      return min;
    }
    if (typeof v !== 'number' || !Number.isInteger(v)) {
      this.fail(`${where} "${key}" must be a whole number.`);
      return min;
    }
    if (v < min || v > max) this.fail(`${where} "${key}" must be from ${min} to ${max}.`);
    return v;
  }

  list(o: Record<string, unknown>, key: string, where: string, max: number, required = false): unknown[] {
    if (!own(o, key) || o[key] === undefined) {
      if (required) this.fail(`${where} needs "${key}".`);
      return [];
    }
    const v = o[key];
    if (!Array.isArray(v)) {
      this.fail(`${where} "${key}" must be a list.`);
      return [];
    }
    if (v.length > max) this.fail(`${where} "${key}" has more than ${max} entries.`);
    return v.slice(0, max);
  }

  date(o: Record<string, unknown>, key: string, now: string): string {
    if (!own(o, key) || o[key] === undefined) return now;
    const v = o[key];
    if (typeof v !== 'string' || !ISO_DATE.test(v) || Number.isNaN(Date.parse(v))) {
      this.fail(`"${key}" must be a date such as 2026-12-01T10:00:00Z.`);
      return now;
    }
    return new Date(v).toISOString();
  }
}

function readTarget(r: Reader, raw: unknown): CraftTarget {
  if (!isObject(raw)) {
    r.fail(raw === undefined ? 'The craft needs "target".' : '"target" must be an object.');
    return { base: '', itemLevel: 1, mods: [] };
  }
  r.keys(raw, TARGET_KEYS, 'The target');
  const base = r.text(raw, 'base', 'The target', { max: LIMITS.base, required: true });
  const itemLevel = r.integer(raw, 'itemLevel', 'The target', 1, 100);
  const mods: string[] = [];
  r.list(raw, 'mods', 'The target', LIMITS.mods).forEach((m, i) => {
    const t = r.str(m, `Wanted mod ${i + 1}`, { max: LIMITS.mod, required: true });
    if (t) mods.push(t);
  });
  return { base, itemLevel, mods };
}

function readMaterials(r: Reader, root: Record<string, unknown>): Material[] {
  const out: Material[] = [];
  const seen = new Set<string>();
  r.list(root, 'materials', 'The craft', LIMITS.materials).forEach((m, i) => {
    const where = `Material ${i + 1}`;
    if (!isObject(m)) return r.fail(`${where} must be an object with "name" and "count".`);
    r.keys(m, MATERIAL_KEYS, where);
    const name = r.text(m, 'name', where, { max: LIMITS.materialName, required: true });
    const count = r.integer(m, 'count', where, 1, LIMITS.count);
    const key = name.toLowerCase();
    if (name && seen.has(key)) r.fail(`${where} "${name}" is listed twice.`);
    seen.add(key);
    out.push({ name, count });
  });
  return out;
}

function readSteps(r: Reader, root: Record<string, unknown>): CraftStep[] {
  const raw = r.list(root, 'steps', 'The craft', LIMITS.steps, true);
  if (own(root, 'steps') && Array.isArray(root.steps) && raw.length === 0)
    r.fail('The craft needs at least one step.');
  return raw.map((s, i) => {
    const where = `Step ${i + 1}`;
    if (!isObject(s)) {
      r.fail(`${where} must be an object with "action" and "result".`);
      return { action: '', currency: null, result: '', chance: null, note: null };
    }
    r.keys(s, STEP_KEYS, where);
    const action = r.text(s, 'action', where, { max: LIMITS.action, required: true });
    const currency = r.optionalText(s, 'currency', where, LIMITS.currency);
    const result = r.text(s, 'result', where, { max: LIMITS.result, required: true });
    let chance: number | null = null;
    if (own(s, 'chance') && s.chance !== null && s.chance !== undefined) {
      if (typeof s.chance !== 'number' || !Number.isFinite(s.chance))
        r.fail(`${where} "chance" must be a number of percent.`);
      else if (s.chance <= 0 || s.chance > 100)
        r.fail(`${where} "chance" must be more than 0 and at most 100 percent.`);
      else chance = Math.round(s.chance * 100) / 100;
    }
    const note = r.optionalText(s, 'note', where, LIMITS.note);
    return { action, currency, result, chance, note };
  });
}

function readTags(r: Reader, root: Record<string, unknown>): string[] {
  const out: string[] = [];
  r.list(root, 'tags', 'The craft', LIMITS.tags).forEach((t, i) => {
    const tag = r.str(t, `Tag ${i + 1}`, { max: LIMITS.tag, required: true }).toLowerCase();
    if (!tag) return;
    if (out.includes(tag)) r.fail(`Tag "${tag}" is listed twice.`);
    else out.push(tag);
  });
  return out;
}

/** Checks a parsed craft file field by field; never runs or evaluates anything from it. */
export function validateCraft(raw: unknown, now = new Date().toISOString()): Validation {
  const r = new Reader();
  if (!isObject(raw)) return { ok: false, errors: ['The file must hold one craft object.'] };
  const v = raw.schemaVersion;
  if (!own(raw, 'schemaVersion') || v === undefined)
    return { ok: false, errors: ['The file needs "schemaVersion"; this is not a craft file.'] };
  if (v !== SCHEMA_VERSION)
    return {
      ok: false,
      errors: [
        typeof v === 'number' && Number.isInteger(v)
          ? `The file uses format version ${v}. This app reads version ${SCHEMA_VERSION}.`
          : '"schemaVersion" must be a whole number.',
      ],
    };
  r.keys(raw, ROOT_KEYS, 'The craft');
  const title = r.text(raw, 'title', 'The craft', { max: LIMITS.title, required: true });
  const author = r.text(raw, 'author', 'The craft', { max: LIMITS.author });
  const gameVersion = r.text(raw, 'gameVersion', 'The craft', { max: LIMITS.gameVersion });
  const target = readTarget(r, raw.target);
  const materials = readMaterials(r, raw);
  const steps = readSteps(r, raw);
  const tags = readTags(r, raw);
  let rating: number | null = null;
  if (own(raw, 'rating') && raw.rating !== null && raw.rating !== undefined)
    rating = r.integer(raw, 'rating', 'The craft', 1, 5);
  const created = r.date(raw, 'created', now);
  const updated = r.date(raw, 'updated', created);
  if (r.errors.length) return { ok: false, errors: r.errors };
  return {
    ok: true,
    craft: {
      schemaVersion: SCHEMA_VERSION,
      title,
      author,
      gameVersion,
      target,
      materials,
      steps,
      tags,
      rating,
      created,
      updated,
    },
  };
}

/** Reads craft file text: size, JSON syntax, then every field. */
export function parseCraftText(text: string, now?: string): Validation {
  if (text.length > FILE_MAX)
    return { ok: false, errors: [`The file is larger than ${FILE_MAX / 1024} KB.`] };
  const body = text.replace(/^\uFEFF/, '').trim();
  if (!body) return { ok: false, errors: ['The file is empty.'] };
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, errors: [`The file is not valid JSON: ${msg}`] };
  }
  return validateCraft(raw, now);
}

/** The file text for a craft, with every field in a fixed order. */
export function serializeCraft(c: CraftFile): string {
  const out: CraftFile = {
    schemaVersion: SCHEMA_VERSION,
    title: c.title,
    author: c.author,
    gameVersion: c.gameVersion,
    target: { base: c.target.base, itemLevel: c.target.itemLevel, mods: [...c.target.mods] },
    materials: c.materials.map((m) => ({ name: m.name, count: m.count })),
    steps: c.steps.map((s) => ({
      action: s.action,
      currency: s.currency,
      result: s.result,
      chance: s.chance,
      note: s.note,
    })),
    tags: [...c.tags],
    rating: c.rating,
    created: c.created,
    updated: c.updated,
  };
  return `${JSON.stringify(out, null, 2)}\n`;
}

// device names that Windows does not allow as file names
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/;

/** A file name for a craft: its title in lower case with dashes, safe on every system. */
export function craftFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  if (!slug) return 'craft.json';
  return RESERVED.test(slug) ? `craft-${slug}.json` : `${slug}.json`;
}
