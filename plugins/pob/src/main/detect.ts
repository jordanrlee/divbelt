import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** The folder name the Path of Building PoE2 installer uses under AppData\Roaming. */
export const INSTALL_NAME = 'Path of Building Community (PoE2)';

export interface PobInstall {
  path: string;
  /** Such as "0.23.1"; empty when the folder has no readable manifest. */
  version: string;
}

export type DetectResult = { ok: true; install: PobInstall } | { ok: false; message: string };

const isDir = (p: string) => {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
};

const readText = (p: string): string => {
  try {
    return readFileSync(p, 'utf8');
  } catch {
    return '';
  }
};

/** The installed version from manifest.xml, without the build hash; empty when unknown. */
export function installedVersion(dir: string): string {
  const m = /<Version\b[^>]*\bnumber="([^"]+)"/.exec(readText(join(dir, 'manifest.xml')));
  return m ? m[1]!.replace(/-[0-9a-f]{6,}$/i, '') : '';
}

/** The full version stamp, build hash included, so any update is seen. */
export function versionStamp(dir: string): string {
  const m = /<Version\b[^>]*\bnumber="([^"]+)"/.exec(readText(join(dir, 'manifest.xml')));
  return m?.[1] ?? '';
}

/** True when the folder holds a Windows Path of Building with its own Lua runtime. */
export const isPobFolder = (dir: string): boolean =>
  existsSync(join(dir, 'Launch.lua')) &&
  existsSync(join(dir, 'lua51.dll')) &&
  existsSync(join(dir, 'Modules', 'Main.lua'));

/** False for a Path of Building for the first game, which the manifest names. */
const isPoe2 = (dir: string): boolean => {
  const manifest = readText(join(dir, 'manifest.xml'));
  return !manifest || /PoE2/i.test(manifest);
};

/** Folders where the installer puts Path of Building PoE2, most likely first. */
export function installCandidates(env: NodeJS.ProcessEnv): string[] {
  // tests point the search at one folder so they never read the real install
  if (env.DIVBELT_POB_DIR) return [env.DIVBELT_POB_DIR];
  const out: string[] = [];
  if (env.APPDATA) out.push(join(env.APPDATA, INSTALL_NAME));
  if (env.USERPROFILE) out.push(join(env.USERPROFILE, 'AppData', 'Roaming', INSTALL_NAME));
  if (env.LOCALAPPDATA) out.push(join(env.LOCALAPPDATA, 'Programs', INSTALL_NAME));
  return [...new Set(out)];
}

/** Finds Path of Building PoE2: the folder from Settings when set, else the usual install folders. */
export function detectInstall(override: string, env: NodeJS.ProcessEnv): DetectResult {
  const dir = override.trim();
  if (dir) {
    if (!isDir(dir)) return { ok: false, message: 'The Path of Building folder in Settings does not exist.' };
    if (!isPobFolder(dir))
      return {
        ok: false,
        message:
          'The folder in Settings is not an installed Path of Building PoE2. Pick the folder with Launch.lua.',
      };
    if (!isPoe2(dir))
      return { ok: false, message: 'The folder in Settings holds Path of Building for Path of Exile 1.' };
    return { ok: true, install: { path: dir, version: installedVersion(dir) } };
  }
  for (const c of installCandidates(env))
    if (isPobFolder(c) && isPoe2(c)) return { ok: true, install: { path: c, version: installedVersion(c) } };
  return {
    ok: false,
    message: 'Path of Building PoE2 is not installed. Install it, or set its folder in Settings.',
  };
}
