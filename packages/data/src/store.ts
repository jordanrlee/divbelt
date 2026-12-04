import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { HttpClient } from '@divbelt/net';
import { buildGameData, type GameData } from './game-data';
import { REPOE_PATHS, type RepoeFileName, type RepoeFiles } from './types';

export const REPOE_BASE_URL = 'https://repoe-fork.github.io/poe2/';
const DAY = 24 * 60 * 60 * 1000;

export interface RepoeMeta {
  version: string | null;
  files: Partial<Record<RepoeFileName, { etag: string | null; fetchedAt: number }>>;
}

export interface DataStatus {
  version: string | null;
  fetchedAt: number | null;
  source: 'network' | 'cache' | 'none';
  error: string | null;
}

export class DataUnavailableError extends Error {}

/** Downloads RePoE files into a cache folder, refreshes them by ETag, and falls back to the cache offline. */
export class RepoeStore {
  private meta: RepoeMeta = { version: null, files: {} };
  status: DataStatus = { version: null, fetchedAt: null, source: 'none', error: null };

  constructor(
    private readonly dir: string,
    private readonly http: HttpClient,
    private readonly baseUrl: string = REPOE_BASE_URL,
    private readonly now: () => number = Date.now,
  ) {}

  /** Loads every file: from cache when fresh, else from the network. `refresh` forces a check. */
  async load(opts: { refresh?: boolean } = {}): Promise<GameData> {
    await mkdir(this.dir, { recursive: true });
    this.meta = await this.readMeta();
    const files: Record<string, unknown> = {};
    let usedNetwork = false;
    let lastError: string | null = null;
    const stale = (name: RepoeFileName) => {
      const f = this.meta.files[name];
      return !f || this.now() - f.fetchedAt > DAY;
    };
    if (opts.refresh || (Object.keys(REPOE_PATHS) as RepoeFileName[]).some(stale)) {
      try {
        this.meta.version = (await this.fetchVersion()) ?? this.meta.version;
      } catch (err) {
        lastError = String(err);
      }
    }
    for (const name of Object.keys(REPOE_PATHS) as RepoeFileName[]) {
      const cached = await this.readCached(name);
      if (cached !== null && !opts.refresh && !stale(name)) {
        files[name] = cached;
        continue;
      }
      try {
        const res = await this.http.getJson<unknown>(this.baseUrl + REPOE_PATHS[name], {
          etag: cached !== null ? (this.meta.files[name]?.etag ?? null) : null,
          timeoutMs: 120_000,
        });
        if (res.notModified && cached !== null) {
          files[name] = cached;
        } else {
          files[name] = res.data;
          await this.writeAtomic(join(this.dir, `${name}.json`), JSON.stringify(res.data));
        }
        this.meta.files[name] = { etag: res.etag, fetchedAt: this.now() };
        usedNetwork = true;
      } catch (err) {
        lastError = String(err);
        if (cached === null) {
          this.status = { version: this.meta.version, fetchedAt: null, source: 'none', error: lastError };
          throw new DataUnavailableError(
            `Game data "${name}" is not cached and could not be downloaded: ${lastError}`,
          );
        }
        files[name] = cached;
      }
    }
    await this.writeAtomic(join(this.dir, 'meta.json'), JSON.stringify(this.meta));
    const fetchedAt = Math.min(...Object.values(this.meta.files).map((f) => f.fetchedAt));
    this.status = {
      version: this.meta.version,
      fetchedAt,
      source: usedNetwork ? 'network' : 'cache',
      error: lastError,
    };
    return buildGameData(files as unknown as RepoeFiles, this.meta.version);
  }

  private async fetchVersion(): Promise<string | null> {
    const res = await this.http.getText(this.baseUrl);
    return /PoE2 version ([\d.]+)/.exec(res.data ?? '')?.[1] ?? null;
  }

  private async readMeta(): Promise<RepoeMeta> {
    try {
      const m = JSON.parse(await readFile(join(this.dir, 'meta.json'), 'utf8')) as RepoeMeta;
      return { version: m.version ?? null, files: m.files ?? {} };
    } catch {
      return { version: null, files: {} };
    }
  }

  private async readCached(name: RepoeFileName): Promise<unknown | null> {
    try {
      return JSON.parse(await readFile(join(this.dir, `${name}.json`), 'utf8'));
    } catch {
      return null;
    }
  }

  private async writeAtomic(path: string, text: string): Promise<void> {
    const tmp = `${path}.tmp`;
    await writeFile(tmp, text);
    await rename(tmp, path);
  }
}
