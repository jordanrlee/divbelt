import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { cp, copyFile, mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import HOST_SCRIPT from '../../assets/host.cjs?raw';
import HEADLESS_DEF from '../../assets/vendor/_SimpleGraphic.def.lua?raw';
import HEADLESS_WRAPPER from '../../assets/vendor/HeadlessWrapper.lua?raw';
import HEADLESS_LICENSE from '../../assets/vendor/LICENSE.md?raw';
import WORKER_SCRIPT from '../../assets/worker.lua?raw';

/** Folders of the install that the calculation reads. */
export const COPY_DIRS = ['Classes', 'Data', 'Modules', 'TreeData', 'lua'] as const;
/** Path of Building's Lua runtime, its UTF-8 module and the C runtime they link against. */
export const COPY_DLLS = /^(lua51|lua-utf8|vcruntime140|vcruntime140_1|msvcp140)\.dll$/i;
/** Images the window draws; a run without the window never opens them. */
const ART = /\.(png|jpe?g|webp|dds|zst)$/i;
const STAMP = '.divbelt-engine';
export const HOST_FILE = 'divbelt_host.cjs';
export const WORKER_FILE = 'divbelt_worker.lua';

/** Files the app adds to the copy, by name. */
export const ADDED_FILES: Record<string, string> = {
  'HeadlessWrapper.lua': HEADLESS_WRAPPER,
  '_SimpleGraphic.def.lua': HEADLESS_DEF,
  'LICENSE-headless.md': HEADLESS_LICENSE,
  [WORKER_FILE]: WORKER_SCRIPT,
  [HOST_FILE]: HOST_SCRIPT,
};

/** Changes whenever the files the app adds change, so a new app version makes a fresh copy. */
export const ENGINE_SCHEMA = createHash('sha256')
  .update(Object.entries(ADDED_FILES).flat().join('\0'))
  .digest('hex')
  .slice(0, 12);

/** The stamp of a copy: the installed version and the app's added files. */
export const engineStamp = (installVersion: string): string =>
  `${installVersion || 'unknown'}|${ENGINE_SCHEMA}`;

/** The folder of the copy for one stamp; a new stamp gets a new folder, so a running copy is never touched. */
export const engineDir = (root: string, stamp: string): string =>
  join(root, `engine-${createHash('sha256').update(stamp).digest('hex').slice(0, 12)}`);

/** True when the folder holds a finished copy with this stamp. */
export function isPrepared(dir: string, stamp: string): boolean {
  try {
    return existsSync(join(dir, 'Launch.lua')) && readFileSync(join(dir, STAMP), 'utf8') === stamp;
  } catch {
    return false;
  }
}

/** Copies the install into the engine folder, adds the headless entry files and stamps it; atomic by rename. */
export async function prepareEngine(install: string, dir: string, stamp: string): Promise<void> {
  const tmp = `${dir}.tmp`;
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });
  for (const d of COPY_DIRS) {
    const src = join(install, d);
    if (!existsSync(src)) continue;
    await cp(src, join(tmp, d), { recursive: true, filter: (p) => !ART.test(p) });
  }
  for (const f of await readdir(install)) {
    if (/\.lua$/i.test(f) || COPY_DLLS.test(f)) await copyFile(join(install, f), join(tmp, f));
  }
  for (const [name, text] of Object.entries(ADDED_FILES)) await writeFile(join(tmp, name), text, 'utf8');
  await writeFile(join(tmp, STAMP), stamp, 'utf8');
  await rm(dir, { recursive: true, force: true });
  await rename(tmp, dir);
}

/** Deletes older copies; a copy still in use stays until the next start. */
export async function removeOldEngines(root: string, keep: string): Promise<void> {
  const names = await readdir(root).catch(() => [] as string[]);
  for (const n of names)
    if (n.startsWith('engine-') && n !== basename(keep))
      await rm(join(root, n), { recursive: true, force: true }).catch(() => undefined);
}
