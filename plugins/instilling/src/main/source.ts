import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { REPOE_BASE_URL } from '@divbelt/data/store';
import type { HttpClient } from '@divbelt/net';
import { buildSnapshot } from '../shared/repoe';
import type { GameSnapshot } from '../shared/types';

/** Where the instilling game facts come from; the seam for a future host data service. */
export interface InstillingSource {
  /** The snapshot for a game data version; `refresh` rebuilds it. */
  load(opts: { version: string | null; refresh?: boolean }): Promise<GameSnapshot>;
}

/** The RePoE files the snapshot is built from. */
export const REPOE_FILES = {
  bases: 'base_items.min.json',
  tree: 'passive_skill_trees/Default.min.json',
  passiveText: 'stat_translations/passive_skill_stat_descriptions.min.json',
  statText: 'stat_translations/stat_descriptions.min.json',
} as const;

export { buildSnapshot };

const DAY = 24 * 60 * 60 * 1000;

export interface SnapshotFile {
  read(): Promise<GameSnapshot | null>;
  write(s: GameSnapshot): Promise<void>;
}

/** Keeps the snapshot in one JSON file; a broken file reads as missing. */
export function snapshotFile(path: string): SnapshotFile {
  return {
    async read() {
      try {
        const s = JSON.parse(await readFile(path, 'utf8')) as GameSnapshot;
        return Array.isArray(s.emotions) && Array.isArray(s.notables) ? s : null;
      } catch {
        return null;
      }
    },
    async write(s) {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(`${path}.tmp`, JSON.stringify(s));
      await rename(`${path}.tmp`, path);
    },
  };
}

/** Downloads the RePoE files the host data service does not expose yet and caches the small result. */
export class RepoeSource implements InstillingSource {
  private inflight: Promise<GameSnapshot> | null = null;

  constructor(
    private readonly http: HttpClient,
    private readonly file: SnapshotFile,
    private readonly now: () => number = Date.now,
    private readonly baseUrl: string = REPOE_BASE_URL,
  ) {}

  async load(opts: { version: string | null; refresh?: boolean }): Promise<GameSnapshot> {
    const cached = await this.file.read();
    const fresh =
      cached && (opts.version ? cached.version === opts.version : this.now() - cached.builtAt < DAY);
    if (cached && fresh && !opts.refresh) return cached;
    try {
      return await this.build(opts.version);
    } catch (err) {
      if (cached) return cached;
      throw err;
    }
  }

  private build(version: string | null): Promise<GameSnapshot> {
    if (this.inflight) return this.inflight;
    this.inflight = (async () => {
      const get = async (path: string) =>
        (await this.http.getJson<unknown>(this.baseUrl + path, { timeoutMs: 120_000 })).data;
      const [bases, tree, passiveText, statText] = await Promise.all([
        get(REPOE_FILES.bases),
        get(REPOE_FILES.tree),
        get(REPOE_FILES.passiveText),
        get(REPOE_FILES.statText),
      ]);
      const snap = buildSnapshot({ bases, tree, passiveText, statText }, version, this.now());
      await this.file.write(snap);
      return snap;
    })().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }
}
