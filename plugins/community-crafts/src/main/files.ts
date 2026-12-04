import { mkdir, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { craftFileName, FILE_MAX, parseCraftText, serializeCraft, type CraftFile } from '../shared/format';
import type { ExportResult, ImportResult } from '../shared/types';
import type { CraftStore } from './store';

/** Most files one import takes. */
export const IMPORT_MAX = 50;

export interface IncomingFile {
  name: string;
  text: string;
}

/** The export folder: the setting when set, else Documents/DivBelt/crafts. */
export function exportFolder(setting: unknown, documents: string): string {
  if (typeof setting === 'string' && setting.trim()) return setting.trim();
  return join(documents, 'DivBelt', 'crafts');
}

/** Checks and adds each file on its own, so one bad file never stops the others. */
export function importFiles(store: CraftStore, files: readonly IncomingFile[]): ImportResult[] {
  return files.slice(0, IMPORT_MAX).map((f): ImportResult => {
    const source = typeof f?.name === 'string' && f.name.trim() ? f.name.trim().slice(0, 120) : 'Pasted text';
    if (typeof f?.text !== 'string')
      return { source, ok: false, title: null, id: null, errors: ['The file could not be read.'] };
    if (f.text.length > FILE_MAX)
      return {
        source,
        ok: false,
        title: null,
        id: null,
        errors: [`The file is larger than ${FILE_MAX / 1024} KB.`],
      };
    const v = parseCraftText(f.text);
    if (!v.ok) return { source, ok: false, title: null, id: null, errors: v.errors };
    const r = store.add(v.craft);
    if ('errors' in r) return { source, ok: false, title: null, id: null, errors: r.errors };
    return { source, ok: true, title: r.craft.title, id: r.craft.id, errors: [] };
  });
}

/** Writes a craft as "<title>.json" into the folder; adds "-2", "-3" and so on instead of overwriting. */
export async function exportCraft(folder: string, craft: CraftFile): Promise<ExportResult> {
  if (!folder.trim() || !isAbsolute(folder))
    return { ok: false, path: null, error: 'Choose a full folder path, such as C:\\Users\\You\\Documents.' };
  try {
    await mkdir(folder, { recursive: true });
    const text = serializeCraft(craft);
    const base = craftFileName(craft.title).replace(/\.json$/, '');
    for (let n = 1; n < 1000; n++) {
      const path = join(folder, n === 1 ? `${base}.json` : `${base}-${n}.json`);
      try {
        await writeFile(path, text, { encoding: 'utf8', flag: 'wx' });
        return { ok: true, path, error: null };
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
      }
    }
    return { ok: false, path: null, error: 'The folder already has too many files with this name.' };
  } catch (err) {
    return { ok: false, path: null, error: `The file could not be written: ${(err as Error).message}` };
  }
}
