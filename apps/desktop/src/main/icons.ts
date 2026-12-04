import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FetchLike } from '@divbelt/net';
import { USER_AGENT } from '@divbelt/net';

const ART_BASE = 'https://repoe-fork.github.io/poe2/';

/** Turns a game art path such as "Art/2DItems/x.dds" into its RePoE webp URL; null for anything else. */
export function artUrl(path: string): string | null {
  if (/^https:\/\/(web\.poecdn\.com|repoe-fork\.github\.io)\//.test(path)) return path;
  const clean = path.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!/^Art\/[\w/ .'-]+\.(dds|png|webp)$/i.test(clean)) return null;
  return ART_BASE + encodeURI(clean.replace(/\.(dds|png)$/i, '.webp'));
}

/** Downloads item art once, keeps it on disk, and hands it out as data URLs. */
export class IconCache {
  private readonly memory = new Map<string, Promise<string | null>>();

  constructor(
    private readonly dir: string,
    private readonly fetchImpl: FetchLike = (u, i) => fetch(u, i),
  ) {}

  get(path: string): Promise<string | null> {
    const url = artUrl(path);
    if (!url) return Promise.resolve(null);
    let p = this.memory.get(url);
    if (!p) {
      p = this.load(url);
      this.memory.set(url, p);
      void p.then((v) => v === null && this.memory.delete(url));
    }
    return p;
  }

  private async load(url: string): Promise<string | null> {
    const ext = url.endsWith('.png') ? 'png' : 'webp';
    const file = join(this.dir, `${createHash('sha1').update(url).digest('hex')}.${ext}`);
    const mime = ext === 'png' ? 'image/png' : 'image/webp';
    try {
      return `data:${mime};base64,${(await readFile(file)).toString('base64')}`;
    } catch {
      // not cached yet
    }
    try {
      const res = await this.fetchImpl(url, { headers: { 'User-Agent': USER_AGENT } });
      if (!res.ok) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      await mkdir(this.dir, { recursive: true });
      await writeFile(file, buf);
      return `data:${mime};base64,${buf.toString('base64')}`;
    } catch {
      return null;
    }
  }
}
