import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { REPOE_BASE_URL } from '@divbelt/data/store';
import type { HttpClient } from '@divbelt/net';
import { buildCatalog } from '../shared/catalog';
import { CATALOG_SCHEMA, type Catalog } from '../shared/types';

/** Where the augment facts come from; the seam for a future host data service. */
export interface AugmentSource {
  /** The catalog for a game data version; `refresh` rebuilds it. */
  load(opts: { version: string | null; refresh?: boolean }): Promise<Catalog>;
}

/** The RePoE files the catalog is built from; the augment file holds the socket effects. */
export const REPOE_FILES = {
  augments: 'augments.min.json',
  bases: 'base_items.min.json',
} as const;

const DAY = 24 * 60 * 60 * 1000;

export interface CatalogFile {
  read(): Promise<Catalog | null>;
  write(c: Catalog): Promise<void>;
}

/** Keeps the catalog in one JSON file; a broken or older file reads as missing. */
export function catalogFile(path: string): CatalogFile {
  return {
    async read() {
      try {
        const c = JSON.parse(await readFile(path, 'utf8')) as Catalog;
        return c.schema === CATALOG_SCHEMA && Array.isArray(c.augments) ? c : null;
      } catch {
        return null;
      }
    },
    async write(c) {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(`${path}.tmp`, JSON.stringify(c));
      await rename(`${path}.tmp`, path);
    },
  };
}

/** Downloads the RePoE files the host data service does not expose and caches the small result. */
export class RepoeAugmentSource implements AugmentSource {
  private inflight: Promise<Catalog> | null = null;

  constructor(
    private readonly http: HttpClient,
    private readonly file: CatalogFile,
    private readonly now: () => number = Date.now,
    private readonly baseUrl: string = REPOE_BASE_URL,
  ) {}

  async load(opts: { version: string | null; refresh?: boolean }): Promise<Catalog> {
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

  private build(version: string | null): Promise<Catalog> {
    if (this.inflight) return this.inflight;
    this.inflight = (async () => {
      const get = async (path: string) =>
        (await this.http.getJson<unknown>(this.baseUrl + path, { timeoutMs: 120_000 })).data;
      const [augments, bases] = await Promise.all([get(REPOE_FILES.augments), get(REPOE_FILES.bases)]);
      const catalog = buildCatalog({ augments, bases }, version, this.now());
      await this.file.write(catalog);
      return catalog;
    })().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }
}
