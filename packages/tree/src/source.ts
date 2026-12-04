import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { HttpClient } from '@divbelt/net';
import { parseTree, TREE_URL, TreeDataError, type PassiveTree } from './tree';

export const DAY = 24 * 60 * 60 * 1000;

export const OFFLINE_MESSAGE =
  'The passive tree could not be downloaded and no saved copy exists. Check the connection, then press refresh.';
export const FORMAT_MESSAGE =
  'The passive tree data from GGG is not in a format this version reads, and no saved copy exists.';

/** Why the tree may be old: the download failed, or the new data was unreadable. */
export type TreeStale = 'offline' | 'format';

/** GGG's tree export as downloaded, its parsed form and where it came from. */
export interface TreeData {
  /** The export as parsed JSON. */
  data: unknown;
  tree: PassiveTree;
  /** Short hash of the downloaded file. */
  version: string;
  fetchedAt: number;
  stale: TreeStale | null;
}

interface Meta {
  version: string;
  fetchedAt: number;
  checkedAt: number;
  etag: string | null;
}

const versionOf = (text: string) => createHash('sha1').update(text).digest('hex').slice(0, 12);

async function writeAtomic(path: string, data: string | Uint8Array): Promise<void> {
  await writeFile(`${path}.tmp`, data);
  await rename(`${path}.tmp`, path);
}

/** Parses the export; throws TreeDataError when it is not one or has no nodes. */
function read(data: unknown): PassiveTree {
  const tree = parseTree(data);
  if (tree.nodes.size === 0) throw new TreeDataError('The passive tree data has no nodes.');
  return tree;
}

/** Downloads GGG's tree export, keeps it in the cache folder and checks for a new one at most once a day. */
export class TreeSource {
  private inflight: Promise<TreeData> | null = null;
  private memory: TreeData | null = null;

  constructor(
    private readonly http: HttpClient,
    private readonly dir: string,
    private readonly now: () => number = Date.now,
  ) {}

  private get dataPath() {
    return join(this.dir, 'data.json');
  }
  private get metaPath() {
    return join(this.dir, 'meta.json');
  }

  private result(
    parsed: { data: unknown; tree: PassiveTree },
    meta: Pick<Meta, 'version' | 'fetchedAt'>,
    stale: TreeStale | null,
  ): TreeData {
    const { data, tree } = parsed;
    this.memory = { data, tree, version: meta.version, fetchedAt: meta.fetchedAt, stale };
    return this.memory;
  }

  /** The cached tree, parsed once per version; null when there is none or it is unreadable. */
  private async readCache(): Promise<{ meta: Meta; data: unknown; tree: PassiveTree } | null> {
    try {
      const meta = JSON.parse(await readFile(this.metaPath, 'utf8')) as Meta;
      if (typeof meta.version !== 'string' || typeof meta.fetchedAt !== 'number') return null;
      const m = this.memory;
      if (m && m.version === meta.version && m.fetchedAt === meta.fetchedAt)
        return { meta, data: m.data, tree: m.tree };
      const data = JSON.parse(await readFile(this.dataPath, 'utf8')) as unknown;
      return { meta, data, tree: read(data) };
    } catch {
      return null;
    }
  }

  private async writeMeta(meta: Meta): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    await writeAtomic(this.metaPath, JSON.stringify(meta));
  }

  /** The tree, from the cache when it was checked within a day, else from GGG; `refresh` always asks GGG. */
  load(opts: { refresh?: boolean } = {}): Promise<TreeData> {
    if (!this.inflight)
      this.inflight = this.run(!!opts.refresh).finally(() => {
        this.inflight = null;
      });
    return this.inflight;
  }

  private async run(refresh: boolean): Promise<TreeData> {
    const cached = await this.readCache();
    if (cached && !refresh && this.now() - (cached.meta.checkedAt ?? 0) < DAY)
      return this.result(cached, cached.meta, null);
    let text: string | null;
    let etag: string | null;
    try {
      const res = await this.http.getText(TREE_URL, {
        timeoutMs: 120_000,
        etag: cached?.meta.etag ?? null,
        headers: { Accept: 'application/json,*/*' },
      });
      if (res.notModified && cached) {
        await this.writeMeta({ ...cached.meta, checkedAt: this.now() });
        return this.result(cached, cached.meta, null);
      }
      text = res.data;
      etag = res.etag;
    } catch {
      if (cached) return this.result(cached, cached.meta, 'offline');
      throw new Error(OFFLINE_MESSAGE);
    }
    const version = versionOf(text ?? '');
    const at = this.now();
    let parsed: { data: unknown; tree: PassiveTree };
    try {
      const data = JSON.parse(text ?? '') as unknown;
      parsed = { data, tree: read(data) };
    } catch {
      if (cached) return this.result(cached, cached.meta, 'format');
      throw new Error(FORMAT_MESSAGE);
    }
    await mkdir(this.dir, { recursive: true });
    await writeAtomic(this.dataPath, text ?? '');
    await this.writeMeta({ version, fetchedAt: at, checkedAt: at, etag });
    return this.result(parsed, { version, fetchedAt: at }, null);
  }
}
