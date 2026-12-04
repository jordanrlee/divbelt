import { access, readdir, readFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

const GAME_DIR = 'Path of Exile 2';
const LOG = join('logs', 'Client.txt');

/** Steam library roots listed in libraryfolders.vdf. */
export function parseSteamLibraries(vdf: string): string[] {
  const out: string[] = [];
  for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g)) out.push(m[1]!.replace(/\\\\/g, '\\'));
  return out;
}

/** Candidate game install folders in the order to try them. */
export async function gameFolderCandidates(env: NodeJS.ProcessEnv = process.env): Promise<string[]> {
  const pf86 = env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)';
  const pf = env.ProgramFiles ?? 'C:\\Program Files';
  const steamRoots = [join(pf86, 'Steam')];
  try {
    const vdf = await readFile(join(pf86, 'Steam', 'steamapps', 'libraryfolders.vdf'), 'utf8');
    for (const lib of parseSteamLibraries(vdf)) if (!steamRoots.includes(lib)) steamRoots.push(lib);
  } catch {
    // no Steam install: the standalone paths still apply
  }
  return [
    ...steamRoots.map((root) => join(root, 'steamapps', 'common', GAME_DIR)),
    join(pf86, 'Grinding Gear Games', GAME_DIR),
    join(pf, 'Grinding Gear Games', GAME_DIR),
  ];
}

/** Candidate Client.txt paths in the order to try them. */
export async function clientLogCandidates(env: NodeJS.ProcessEnv = process.env): Promise<string[]> {
  return (await gameFolderCandidates(env)).map((dir) => join(dir, LOG));
}

/** The first candidate that exists, or null. */
export async function detectClientLog(env: NodeJS.ProcessEnv = process.env): Promise<string | null> {
  for (const p of await clientLogCandidates(env)) {
    try {
      await access(p);
      return p;
    } catch {
      // try the next one
    }
  }
  return null;
}

/** True when the folder holds a game executable. */
export async function isGameFolder(dir: string): Promise<boolean> {
  try {
    return (await readdir(dir)).some((f) => /^PathOfExile.*\.exe$/i.test(f));
  } catch {
    return false;
  }
}

/** The game install folder: the one that holds the given Client.txt, else the first candidate with the game. */
export async function detectGameFolder(
  clientLog: string | null,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string | null> {
  const fromLog =
    clientLog && basename(dirname(clientLog)).toLowerCase() === 'logs' ? dirname(dirname(clientLog)) : null;
  for (const dir of [...(fromLog ? [fromLog] : []), ...(await gameFolderCandidates(env))])
    if (await isGameFolder(dir)) return dir;
  return null;
}
