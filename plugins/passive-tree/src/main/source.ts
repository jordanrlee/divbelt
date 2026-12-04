import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { HttpClient } from '@divbelt/net';
import type { PassiveTreeApi } from '@divbelt/plugin-api';
import { compactTree } from '../shared/compact';
import type { CompactTree, StaleReason, TreeSprites } from '../shared/types';

export interface LoadResult {
  tree: CompactTree;
  stale: StaleReason | null;
}

/** The shared tree in the compact shape, compacted once per data version. */
export function compactSource(api: PassiveTreeApi): {
  load(opts?: { refresh?: boolean }): Promise<LoadResult>;
} {
  let memo: CompactTree | null = null;
  return {
    load: async (opts) => {
      const r = await api.load(opts);
      if (memo?.version !== r.version || memo.fetchedAt !== r.fetchedAt)
        memo = compactTree(r.data, r.version, r.fetchedAt);
      return { tree: memo, stale: r.stale };
    },
  };
}

async function writeAtomic(path: string, data: string | Uint8Array): Promise<void> {
  await writeFile(`${path}.tmp`, data);
  await rename(`${path}.tmp`, path);
}

export const SPRITE_URLS = {
  frames: 'https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/main/assets/skills.json',
  image: 'https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/main/assets/skills.webp',
} as const;

export type FetchBytes = (url: string) => Promise<Uint8Array>;

/** Fetches a binary file through the shared HTTP client, which keeps its limits and timeouts. */
export const httpBytes =
  (http: HttpClient): FetchBytes =>
  async (url) => {
    const res = await http.getBytes(url);
    if (!res.data) throw new Error(`No data from ${url}`);
    return res.data;
  };

interface RawFrames {
  frames?: Record<string, { frame?: { x?: number; y?: number; w?: number; h?: number } }>;
}

/** Reads the frame table of GGG's skill sprite sheet. */
export function parseFrames(json: unknown): TreeSprites['frames'] {
  const out: TreeSprites['frames'] = {};
  for (const [key, v] of Object.entries((json as RawFrames)?.frames ?? {})) {
    const f = v?.frame;
    if (f && [f.x, f.y, f.w, f.h].every((n) => typeof n === 'number')) out[key] = [f.x!, f.y!, f.w!, f.h!];
  }
  return out;
}

/** The node icon sprite sheet from GGG's export repo, cached per tree version; null when unavailable. */
export class SpriteSource {
  private memory: TreeSprites | null = null;

  constructor(
    private readonly http: HttpClient,
    private readonly dir: string,
    private readonly bytes: FetchBytes = httpBytes(http),
  ) {}

  async load(version: string): Promise<TreeSprites | null> {
    if (this.memory?.version === version) return this.memory;
    const framesPath = join(this.dir, 'skills.json');
    const imagePath = join(this.dir, 'skills.webp');
    let saved: TreeSprites | null = null;
    try {
      const file = JSON.parse(await readFile(framesPath, 'utf8')) as { version?: string; frames?: unknown };
      if (typeof file.version === 'string' && file.frames && typeof file.frames === 'object') {
        const image = await readFile(imagePath);
        saved = {
          version: file.version,
          frames: file.frames as TreeSprites['frames'],
          image: `data:image/webp;base64,${image.toString('base64')}`,
        };
      }
    } catch {
      // nothing cached yet
    }
    if (saved?.version === version) return (this.memory = saved);
    try {
      const frames = parseFrames((await this.http.getJson<unknown>(SPRITE_URLS.frames)).data);
      if (!Object.keys(frames).length) throw new Error('no frames');
      const image = await this.bytes(SPRITE_URLS.image);
      await mkdir(this.dir, { recursive: true });
      await writeAtomic(imagePath, image);
      await writeAtomic(framesPath, JSON.stringify({ version, frames }));
      return (this.memory = {
        version,
        frames,
        image: `data:image/webp;base64,${Buffer.from(image).toString('base64')}`,
      });
    } catch {
      return (this.memory = saved ?? this.memory);
    }
  }
}
