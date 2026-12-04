import type { SearchSpec } from '@divbelt/trade';
import type { ImportReport, Outcome } from './types';
import { checkTradeUrl, upgradeLegacyUrl } from './url';

export const EXPORT_FORMAT = 'divbelt-trade-links';
export const MAX_IMPORT = 5000;
export const MAX_NAME = 120;

export interface ExportRow {
  name: string;
  url: string;
  folder?: string;
  subfolder?: string;
  favorite?: boolean;
  spec?: SearchSpec;
}

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: 1;
  exportedAt: string;
  links: ExportRow[];
}

export interface ImportRow {
  name: string;
  url: string;
  folder: string | null;
  subfolder: string | null;
  favorite: boolean;
  spec: SearchSpec | null;
}

export interface ParsedImport {
  rows: ImportRow[];
  skipped: ImportReport['skipped'];
}

/** Reads pasted JSON: a list of links, an older tool's link list, or this tool's export. */
export function parseImport(text: string, league: string): Outcome<ParsedImport> {
  if (!text.trim()) return { ok: false, error: 'Paste the JSON text of your links first.' };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That is not valid JSON.' };
  }
  const list = Array.isArray(json)
    ? json
    : isObject(json) && Array.isArray(field(json, 'links'))
      ? (field(json, 'links') as unknown[])
      : isObject(json) && field(json, 'url') !== undefined
        ? [json]
        : null;
  if (!list) return { ok: false, error: 'Paste a list of links or a file exported from Trade links.' };
  if (list.length > MAX_IMPORT) return { ok: false, error: `Import at most ${MAX_IMPORT} links at a time.` };
  const rows: ImportRow[] = [];
  const skipped: ImportReport['skipped'] = [];
  list.forEach((entry, i) => {
    const row = parseRow(entry, league);
    if (row.ok) rows.push(row.value);
    else skipped.push({ name: entryName(entry) ?? `Entry ${i + 1}`, reason: row.error });
  });
  return { ok: true, value: { rows, skipped } };
}

function parseRow(entry: unknown, league: string): Outcome<ImportRow> {
  if (!isObject(entry)) return { ok: false, error: 'It is not a link entry.' };
  const rawUrl = text(field(entry, 'url', 'link', 'href'));
  if (!rawUrl) return { ok: false, error: 'It has no link.' };
  const url = checkTradeUrl(upgradeLegacyUrl(rawUrl, league));
  if (!url.ok) return url;
  const name = entryName(entry);
  if (!name) return { ok: false, error: 'It has no name.' };
  return {
    ok: true,
    value: {
      name,
      url: url.value,
      folder: folderName(text(field(entry, 'folder', 'category', 'group'))),
      subfolder: folderName(text(field(entry, 'subfolder'))),
      favorite: field(entry, 'favorite', 'isFavorite') === true,
      spec: asSpec(field(entry, 'spec')),
    },
  };
}

/** Builds the export file for a list of links. */
export function toExport(rows: ExportRow[], now: Date): ExportFile {
  return { format: EXPORT_FORMAT, version: 1, exportedAt: now.toISOString(), links: rows };
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** The first present value among the keys, matching key names without regard to case. */
function field(o: Record<string, unknown>, ...keys: string[]): unknown {
  const wanted = keys.map((k) => k.toLowerCase());
  for (const k of wanted) {
    const hit = Object.keys(o).find((key) => key.toLowerCase() === k);
    if (hit !== undefined && o[hit] !== undefined && o[hit] !== null) return o[hit];
  }
  return undefined;
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

const entryName = (entry: unknown): string | null => {
  if (!isObject(entry)) return null;
  const name = text(field(entry, 'name', 'label', 'labelEn', 'title', 'key'));
  return name ? name.slice(0, MAX_NAME) : null;
};

/** Folder names; ids such as "custom_link" become "Custom link". */
function folderName(raw: string): string | null {
  if (!raw) return null;
  const name = /^[a-z0-9]+(_[a-z0-9]+)+$/.test(raw)
    ? raw.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
    : raw;
  return name.slice(0, MAX_NAME);
}

/** Keeps a saved search only when it has the shape this tool writes. */
function asSpec(v: unknown): SearchSpec | null {
  if (!isObject(v) || !Array.isArray(v.stats)) return null;
  const statsOk = v.stats.every(
    (s) =>
      isObject(s) && typeof s.id === 'string' && typeof s.text === 'string' && typeof s.enabled === 'boolean',
  );
  return statsOk && typeof v.onlineOnly === 'boolean' ? (v as unknown as SearchSpec) : null;
}
