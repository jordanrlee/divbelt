import { stripMarkup } from '@divbelt/item-parser';
import {
  CATALOG_SCHEMA,
  type Augment,
  type AugmentEffect,
  type Catalog,
  type Family,
  type Limit,
} from './types';

/** One category of a RePoE augment entry. */
export interface RawAugmentCategory {
  stat_text?: string[];
  bonded_stat_text?: string[];
  target?: string | string[];
}

/** The fields of a RePoE augment entry the tool reads. */
export interface RawAugment {
  categories?: Record<string, RawAugmentCategory>;
  limit?: string;
  required_level?: number;
  type_id?: string;
  type_name?: string;
}

/** The fields of a RePoE base item the tool reads. */
export interface RawAugmentBase {
  name?: string;
  release_state?: string;
  visual_identity?: { dds_file?: string } | null;
}

const FAMILY: Record<string, Family> = { Rune: 'rune', SoulCore: 'soul-core', Idol: 'idol' };
const FAMILY_ORDER: Record<Family, number> = { rune: 0, 'soul-core': 1, idol: 2, other: 3 };

/** Plain lines from game text: markup removed, one entry per printed line. */
export function cleanLines(texts: readonly string[] | undefined): string[] {
  return (texts ?? [])
    .flatMap((t) => stripMarkup(t).split('\n'))
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** Reads a limit such as "1" or "1 [Ancient|Ancient Augment]". */
export function parseLimit(text: string | undefined): Limit | null {
  const m = /^\s*(\d+)\s*(.*)$/.exec(text ?? '');
  if (!m) return null;
  const max = Number(m[1]);
  if (!Number.isInteger(max) || max < 1) return null;
  const rest = m[2]!.trim();
  if (!rest) return { max, group: null, label: null };
  const link = /^\[(?:([^\]|]+)\|)?([^\]|]+)\]$/.exec(rest);
  const label = link ? link[2]!.trim() : rest;
  return { max, group: link?.[1]?.trim() ?? label, label };
}

function effectsOf(raw: RawAugment): AugmentEffect[] {
  const out: AugmentEffect[] = [];
  for (const [category, c] of Object.entries(raw.categories ?? {})) {
    const lines = cleanLines(c.stat_text);
    if (!lines.length) continue;
    const target = Array.isArray(c.target) ? c.target.join(', ') : (c.target ?? category);
    out.push({
      category,
      target: stripMarkup(target).trim() || category,
      classes: Array.isArray(c.target) ? c.target.map((t) => stripMarkup(t).trim()) : [],
      lines,
      bonded: cleanLines(c.bonded_stat_text),
    });
  }
  return out;
}

/** The released augments with at least one effect, runes first, then by level and name. */
export function augmentsFrom(
  augments: Record<string, RawAugment>,
  bases: Record<string, RawAugmentBase>,
): Augment[] {
  const out: Augment[] = [];
  for (const [id, raw] of Object.entries(augments)) {
    const base = bases[id];
    const name = base?.name?.trim();
    // unreleased and placeholder items carry a bracketed tag in front of the name
    if (!base || base.release_state !== 'released' || !name || name.startsWith('[')) continue;
    const effects = effectsOf(raw);
    if (!effects.length) continue;
    out.push({
      key: id.slice(id.lastIndexOf('/') + 1),
      name,
      family: FAMILY[raw.type_id ?? ''] ?? 'other',
      kind: stripMarkup(raw.type_name ?? '').trim() || 'Augment',
      level: typeof raw.required_level === 'number' && raw.required_level > 0 ? raw.required_level : null,
      limit: parseLimit(raw.limit),
      art: base.visual_identity?.dds_file ?? null,
      effects,
    });
  }
  out.sort(
    (a, b) =>
      FAMILY_ORDER[a.family] - FAMILY_ORDER[b.family] ||
      (a.level ?? 0) - (b.level ?? 0) ||
      a.name.localeCompare(b.name),
  );
  return out;
}

/** Builds the catalog from the RePoE augment and base item files. */
export function buildCatalog(
  files: { augments: unknown; bases: unknown },
  version: string | null,
  now: number,
): Catalog {
  const augments = augmentsFrom(
    files.augments as Record<string, RawAugment>,
    files.bases as Record<string, RawAugmentBase>,
  );
  if (!augments.length) throw new Error('The game data has no augments.');
  return { version, builtAt: now, schema: CATALOG_SCHEMA, augments };
}
