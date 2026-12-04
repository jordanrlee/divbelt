import type { Folder } from './types';

export interface FolderEntry {
  folder: Folder;
  depth: 0 | 1;
  /** "Parent / Child" for subfolders. */
  path: string;
}

/** Folders in display order: each top folder followed by its subfolders, by name. */
export function folderTree(folders: Folder[]): FolderEntry[] {
  const byName = (a: Folder, b: Folder) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  const out: FolderEntry[] = [];
  for (const top of folders.filter((f) => f.parentId === null).sort(byName)) {
    out.push({ folder: top, depth: 0, path: top.name });
    for (const child of folders.filter((f) => f.parentId === top.id).sort(byName))
      out.push({ folder: child, depth: 1, path: `${top.name} / ${child.name}` });
  }
  return out;
}

/** The folder and its subfolders, as ids. */
export function folderScope(folders: Folder[], id: number): Set<number> {
  return new Set([id, ...folders.filter((f) => f.parentId === id).map((f) => f.id)]);
}
