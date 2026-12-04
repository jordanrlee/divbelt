import { existsSync, readdirSync } from 'node:fs';
import { readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isManagedText } from '../shared/layers';
import { isManagedName, isPlainName } from '../shared/naming';
import type { FilterFile } from '../shared/types';

const GAME_FOLDER = ['My Games', 'Path of Exile 2'];

/** The game's filter folder: the one in the reported Documents folder, else the best guess under home. */
export function detectFolder(home: string, documents?: string): string | null {
  // the Documents folder the system reports is the one the game uses
  const reported = documents ? join(documents, ...GAME_FOLDER) : null;
  if (reported && existsSync(reported)) return reported;
  const candidates = [
    join(home, 'Documents', ...GAME_FOLDER),
    join(home, 'OneDrive', 'Documents', ...GAME_FOLDER),
    join(home, 'My Documents', ...GAME_FOLDER),
  ].filter((d) => existsSync(d));
  const list = (d: string) => {
    try {
      return readdirSync(d);
    } catch {
      return [];
    }
  };
  return (
    candidates.find((d) => list(d).some((f) => /^poe2_production_Config\.ini$/i.test(f))) ??
    candidates.find((d) => list(d).some((f) => f.toLowerCase().endsWith('.filter'))) ??
    candidates[0] ??
    null
  );
}

/** Filters in the folder, without the managed files DivBelt writes, sorted by name. */
export async function listFilters(folder: string): Promise<FilterFile[]> {
  const names = (await readdir(folder)).filter((n) => isPlainName(n) && !isManagedName(n));
  const out: FilterFile[] = [];
  for (const name of names) {
    try {
      const s = await stat(join(folder, name));
      if (s.isFile()) out.push({ name, size: s.size, modified: s.mtimeMs });
    } catch {
      // a file that vanishes while listing is skipped
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export async function readFilterFile(
  folder: string,
  name: string,
): Promise<{ text: string; modified: number }> {
  if (!isPlainName(name)) throw new Error('That is not a filter file name.');
  const path = join(folder, name);
  const [text, s] = await Promise.all([readFile(path, 'utf8'), stat(path)]);
  return { text, modified: s.mtimeMs };
}

/** The managed file's text, or null when it does not exist. */
export async function readManaged(folder: string, name: string): Promise<string | null> {
  try {
    return await readFile(join(folder, name), 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

/** Why a managed file name cannot be written, or null when it can. */
export function writeBlock(name: string, existing: string | null): string | null {
  if (!isPlainName(name) || !isManagedName(name)) return 'DivBelt writes only its own managed file names.';
  if (existing !== null && !isManagedText(existing))
    return `"${name}" exists and DivBelt did not write it, so it stays untouched.`;
  return null;
}

/** Writes the managed file only when it still holds what the review compared against. */
export async function writeManaged(
  folder: string,
  name: string,
  text: string,
  expected: string | null,
): Promise<void> {
  const existing = await readManaged(folder, name);
  const blocked = writeBlock(name, existing);
  if (blocked) throw new Error(blocked);
  if (existing !== expected) throw new Error('The managed file changed since the review. Review again.');
  const path = join(folder, name);
  const temp = `${path}.divbelt-tmp`;
  await writeFile(temp, text, 'utf8');
  await rename(temp, path);
}
