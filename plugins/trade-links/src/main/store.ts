import type { Db, Migration } from '@divbelt/storage';
import type { SearchSpec } from '@divbelt/trade';
import { MAX_NAME, toExport, type ExportFile, type ExportRow, type ImportRow } from '../shared/importer';
import type {
  Folder,
  ImportReport,
  LinkInput,
  LinkList,
  LinkPatch,
  Outcome,
  TradeLink,
} from '../shared/types';
import { checkTradeUrl } from '../shared/url';

export const MIGRATIONS: Migration[] = [
  {
    id: 'trade-links/001_links',
    sql: `
CREATE TABLE trade_links_folders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  parent_id INTEGER REFERENCES trade_links_folders(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);
CREATE TABLE trade_links_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  spec TEXT,
  folder_id INTEGER REFERENCES trade_links_folders(id) ON DELETE SET NULL,
  favorite INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX trade_links_links_folder ON trade_links_links (folder_id);
CREATE INDEX trade_links_links_url ON trade_links_links (url);
`,
  },
];

interface LinkRow {
  id: number;
  name: string;
  url: string;
  spec: string | null;
  folder_id: number | null;
  favorite: number;
  created_at: number;
  used_at: number | null;
}

interface FolderRow {
  id: number;
  name: string;
  parent_id: number | null;
}

const toLink = (r: LinkRow): TradeLink => ({
  id: r.id,
  name: r.name,
  url: r.url,
  spec: r.spec ? parseSpec(r.spec) : null,
  folderId: r.folder_id,
  favorite: r.favorite === 1,
  createdAt: r.created_at,
  usedAt: r.used_at,
});

const parseSpec = (s: string): SearchSpec | null => {
  try {
    return JSON.parse(s) as SearchSpec;
  } catch {
    return null;
  }
};

const toFolder = (r: FolderRow): Folder => ({ id: r.id, name: r.name, parentId: r.parent_id });

const cleanName = (name: string): string => name.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME);

const sameName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'accent' }) === 0;

/** Saved trade links and their folders in the shared database. */
export class LinkStore {
  constructor(
    private readonly db: Db,
    private readonly now: () => number = Date.now,
  ) {}

  list(): LinkList {
    return { folders: this.folders(), links: this.links() };
  }

  folders(): Folder[] {
    return this.db
      .all<FolderRow>('SELECT id, name, parent_id FROM trade_links_folders ORDER BY name COLLATE NOCASE, id')
      .map(toFolder);
  }

  links(): TradeLink[] {
    return this.db
      .all<LinkRow>('SELECT * FROM trade_links_links ORDER BY name COLLATE NOCASE, id')
      .map(toLink);
  }

  get(id: number): TradeLink | null {
    const r = this.db.get<LinkRow>('SELECT * FROM trade_links_links WHERE id = ?', id);
    return r ? toLink(r) : null;
  }

  findByUrl(url: string): TradeLink | null {
    const r = this.db.get<LinkRow>('SELECT * FROM trade_links_links WHERE url = ? ORDER BY id LIMIT 1', url);
    return r ? toLink(r) : null;
  }

  add(input: LinkInput): Outcome<TradeLink> {
    const name = cleanName(input.name);
    if (!name) return { ok: false, error: 'Give the link a name.' };
    const url = checkTradeUrl(input.url);
    if (!url.ok) return url;
    const dup = this.findByUrl(url.value);
    if (dup) return { ok: false, error: `This link is already saved as "${dup.name}".` };
    const folderId = input.folderId ?? null;
    if (folderId !== null && !this.folder(folderId))
      return { ok: false, error: 'That folder no longer exists.' };
    const r = this.db.run(
      'INSERT INTO trade_links_links (name, url, spec, folder_id, favorite, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      name,
      url.value,
      input.spec ? JSON.stringify(input.spec) : null,
      folderId,
      input.favorite ? 1 : 0,
      this.now(),
    );
    return { ok: true, value: this.get(Number(r.lastInsertRowid))! };
  }

  update(id: number, patch: LinkPatch, spec?: SearchSpec | null): Outcome<TradeLink> {
    const cur = this.get(id);
    if (!cur) return { ok: false, error: 'That link no longer exists.' };
    const name = patch.name === undefined ? cur.name : cleanName(patch.name);
    if (!name) return { ok: false, error: 'Give the link a name.' };
    let url = cur.url;
    if (patch.url !== undefined) {
      const checked = checkTradeUrl(patch.url);
      if (!checked.ok) return checked;
      const dup = this.findByUrl(checked.value);
      if (dup && dup.id !== id) return { ok: false, error: `This link is already saved as "${dup.name}".` };
      url = checked.value;
    }
    const folderId = patch.folderId === undefined ? cur.folderId : patch.folderId;
    if (folderId !== null && !this.folder(folderId))
      return { ok: false, error: 'That folder no longer exists.' };
    const favorite = patch.favorite ?? cur.favorite;
    const nextSpec = spec === undefined ? cur.spec : spec;
    this.db.run(
      'UPDATE trade_links_links SET name = ?, url = ?, folder_id = ?, favorite = ?, spec = ? WHERE id = ?',
      name,
      url,
      folderId,
      favorite ? 1 : 0,
      nextSpec ? JSON.stringify(nextSpec) : null,
      id,
    );
    return { ok: true, value: this.get(id)! };
  }

  remove(id: number): boolean {
    return this.db.run('DELETE FROM trade_links_links WHERE id = ?', id).changes > 0;
  }

  /** Records that the user opened the link. */
  touch(id: number): void {
    this.db.run('UPDATE trade_links_links SET used_at = ? WHERE id = ?', this.now(), id);
  }

  /** Favorites, the most recently opened first. */
  favorites(): TradeLink[] {
    return this.db
      .all<LinkRow>(
        'SELECT * FROM trade_links_links WHERE favorite = 1 ORDER BY used_at IS NULL, used_at DESC, name COLLATE NOCASE',
      )
      .map(toLink);
  }

  folder(id: number): Folder | null {
    const r = this.db.get<FolderRow>('SELECT id, name, parent_id FROM trade_links_folders WHERE id = ?', id);
    return r ? toFolder(r) : null;
  }

  addFolder(rawName: string, parentId: number | null = null): Outcome<Folder> {
    const name = cleanName(rawName);
    if (!name) return { ok: false, error: 'Give the folder a name.' };
    if (parentId !== null) {
      const parent = this.folder(parentId);
      if (!parent) return { ok: false, error: 'That folder no longer exists.' };
      if (parent.parentId !== null) return { ok: false, error: 'Folders go one level deep at most.' };
    }
    if (this.siblings(parentId).some((f) => sameName(f.name, name)))
      return { ok: false, error: 'A folder with that name is already there.' };
    const r = this.db.run(
      'INSERT INTO trade_links_folders (name, parent_id, created_at) VALUES (?, ?, ?)',
      name,
      parentId,
      this.now(),
    );
    return { ok: true, value: this.folder(Number(r.lastInsertRowid))! };
  }

  renameFolder(id: number, rawName: string): Outcome<Folder> {
    const cur = this.folder(id);
    if (!cur) return { ok: false, error: 'That folder no longer exists.' };
    const name = cleanName(rawName);
    if (!name) return { ok: false, error: 'Give the folder a name.' };
    if (this.siblings(cur.parentId).some((f) => f.id !== id && sameName(f.name, name)))
      return { ok: false, error: 'A folder with that name is already there.' };
    this.db.run('UPDATE trade_links_folders SET name = ? WHERE id = ?', name, id);
    return { ok: true, value: this.folder(id)! };
  }

  /** Deletes a folder and its subfolders; their links move up to the folder's parent. */
  removeFolder(id: number): boolean {
    const cur = this.folder(id);
    if (!cur) return false;
    this.db.transaction(() => {
      this.db.run(
        `UPDATE trade_links_links SET folder_id = ?
         WHERE folder_id = ? OR folder_id IN (SELECT id FROM trade_links_folders WHERE parent_id = ?)`,
        cur.parentId,
        id,
        id,
      );
      this.db.run('DELETE FROM trade_links_folders WHERE parent_id = ?', id);
      this.db.run('DELETE FROM trade_links_folders WHERE id = ?', id);
    });
    return true;
  }

  /** Adds imported rows, creating folders by name; skips links that are already saved. */
  importRows(rows: ImportRow[]): ImportReport {
    const report: ImportReport = { added: [], skipped: [] };
    this.db.transaction(() => {
      for (const row of rows) {
        const dup = this.findByUrl(row.url);
        if (dup) {
          report.skipped.push({ name: row.name, reason: `Already saved as "${dup.name}".` });
          continue;
        }
        const top = row.folder ? this.ensureFolder(row.folder, null) : null;
        const folderId = top && row.subfolder ? this.ensureFolder(row.subfolder, top) : top;
        const added = this.add({
          name: row.name,
          url: row.url,
          folderId,
          favorite: row.favorite,
          spec: row.spec,
        });
        if (added.ok) report.added.push({ name: added.value.name, url: added.value.url });
        else report.skipped.push({ name: row.name, reason: added.error });
      }
    });
    return report;
  }

  /** All links in the export format, with folder names instead of ids. */
  exportFile(): ExportFile {
    const folders = new Map(this.folders().map((f) => [f.id, f]));
    const rows = this.links().map((l): ExportRow => {
      const row: ExportRow = { name: l.name, url: l.url };
      const f = l.folderId !== null ? folders.get(l.folderId) : undefined;
      const parent = f && f.parentId !== null ? folders.get(f.parentId) : undefined;
      if (f && parent) {
        row.folder = parent.name;
        row.subfolder = f.name;
      } else if (f) row.folder = f.name;
      if (l.favorite) row.favorite = true;
      if (l.spec) row.spec = l.spec;
      return row;
    });
    return toExport(rows, new Date(this.now()));
  }

  private siblings(parentId: number | null): Folder[] {
    return this.folders().filter((f) => f.parentId === parentId);
  }

  private ensureFolder(name: string, parentId: number | null): number | null {
    const clean = cleanName(name);
    if (!clean) return parentId;
    const hit = this.siblings(parentId).find((f) => sameName(f.name, clean));
    if (hit) return hit.id;
    const made = this.addFolder(clean, parentId);
    return made.ok ? made.value.id : parentId;
  }
}
