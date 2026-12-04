import type { KvStore } from '@divbelt/storage';
import type { CustomIcon, IconUpload, IconUploadResult } from '@divbelt/plugin-api/ui';

export const MAX_ICON_BYTES = 64 * 1024;
export const MAX_ICONS = 300;
const NAME_MAX = 40;

const DATA_URL = /^data:(image\/svg\+xml|image\/png|image\/webp);base64,([A-Za-z0-9+/]+={0,2})$/;

type Stored = { src: string; addedAt: number };

/** "Boss Skull (2).svg" as "boss_skull_2"; names start with a letter and use a-z, 0-9 and "_". */
export function iconName(fileName: string): string {
  const base = fileName
    .replace(/\.[^.]*$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const named = /^[a-z]/.test(base) ? base : `icon_${base}`.replace(/_+$/, '');
  return named.slice(0, NAME_MAX).replace(/_+$/, '');
}

/** Why the file cannot be an icon, or null when it can; the bytes must match the declared type. */
export function checkImage(mime: string, bytes: Buffer): string | null {
  if (bytes.length === 0) return 'The file is empty.';
  if (bytes.length > MAX_ICON_BYTES) return `The file is larger than ${MAX_ICON_BYTES / 1024} KB.`;
  if (mime === 'image/png' && bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a')
    return 'The file is not a PNG image.';
  if (
    mime === 'image/webp' &&
    (bytes.subarray(0, 4).toString('latin1') !== 'RIFF' ||
      bytes.subarray(8, 12).toString('latin1') !== 'WEBP')
  )
    return 'The file is not a WebP image.';
  if (mime === 'image/svg+xml' && !/<svg[\s>]/i.test(bytes.toString('utf8')))
    return 'The file is not an SVG image.';
  return null;
}

/** Icons the user uploaded, one kv row each; images show through <img>, so SVG files cannot run script. */
export class CustomIcons {
  constructor(
    private readonly kv: KvStore,
    private readonly now: () => number = Date.now,
  ) {}

  list(): CustomIcon[] {
    return this.kv
      .entries()
      .flatMap(([name, v]): CustomIcon[] => {
        const r = v as Partial<Stored> | null;
        if (!r || typeof r.src !== 'string' || !DATA_URL.test(r.src)) return [];
        return [{ name, src: r.src, addedAt: typeof r.addedAt === 'number' ? r.addedAt : 0 }];
      })
      .sort((a, b) => a.addedAt - b.addedAt || a.name.localeCompare(b.name));
  }

  add(files: readonly IconUpload[]): IconUploadResult {
    const result: IconUploadResult = { added: [], rejected: [] };
    const taken = new Set(this.kv.keys());
    for (const f of Array.isArray(files) ? files : []) {
      const fileName = typeof f?.fileName === 'string' ? f.fileName.slice(0, 200) : 'file';
      const reject = (reason: string) => result.rejected.push({ fileName, reason });
      const m = typeof f?.dataUrl === 'string' ? DATA_URL.exec(f.dataUrl) : null;
      if (!m) {
        reject('Use an SVG, PNG or WebP image.');
        continue;
      }
      const problem = checkImage(m[1]!, Buffer.from(m[2]!, 'base64'));
      if (problem) {
        reject(problem);
        continue;
      }
      if (taken.size >= MAX_ICONS) {
        reject(`You can keep up to ${MAX_ICONS} icons.`);
        continue;
      }
      const base = iconName(fileName) || 'icon';
      let name = base;
      for (let i = 2; taken.has(name); i++) name = `${base.slice(0, NAME_MAX - String(i).length - 1)}_${i}`;
      taken.add(name);
      this.kv.set(name, { src: f.dataUrl, addedAt: this.now() } satisfies Stored);
      result.added.push(name);
    }
    return result;
  }

  remove(name: string): boolean {
    if (typeof name !== 'string' || !this.kv.keys().includes(name)) return false;
    this.kv.delete(name);
    return true;
  }
}
