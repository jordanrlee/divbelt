import { app, dialog } from 'electron';
import { existsSync, mkdirSync, readdirSync, renameSync, rmdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

export interface AppPaths {
  userData: string;
  cache: string;
  logs: string;
  db: string;
  /** The user's Documents folder; DIVBELT_DOCUMENTS moves it in tests. */
  documents: string;
}

/** The app's folder name in AppData and Documents. */
export const APP_FOLDER = 'DivBelt';

/** The data folder of the app under its old name, ExileKit. */
export const legacyDataDir = (appData: string): string => join(appData, '@exilekit', 'desktop');

/** Files in the data folder that carry the old name, and their new names. */
const LEGACY_FILES: ReadonlyArray<[string, string]> = [
  ['exilekit.db', 'divbelt.db'],
  ['exilekit.db-wal', 'divbelt.db-wal'],
  ['exilekit.db-shm', 'divbelt.db-shm'],
  [join('logs', 'exilekit.log'), join('logs', 'divbelt.log')],
  [join('logs', 'exilekit.log.1'), join('logs', 'divbelt.log.1')],
];

/** Moves the ExileKit data folder to `to` when `to` does not exist yet, then renames its old files; true when the folder moved. */
export function moveLegacyData(appData: string, to: string): boolean {
  const from = legacyDataDir(appData);
  const moved = !existsSync(to) && existsSync(from);
  if (moved) {
    mkdirSync(dirname(to), { recursive: true });
    renameSync(from, to);
    const parent = dirname(from);
    if (readdirSync(parent).length === 0) rmdirSync(parent);
  }
  for (const [a, b] of LEGACY_FILES) {
    if (existsSync(join(to, a)) && !existsSync(join(to, b))) renameSync(join(to, a), join(to, b));
  }
  return moved;
}

/** Moves Documents/exilekit to Documents/DivBelt when only the old one exists; returns true when it moved. */
export function moveLegacyDocuments(documents: string): boolean {
  const from = join(documents, 'exilekit');
  const to = join(documents, APP_FOLDER);
  if (existsSync(to) || !existsSync(from)) return false;
  renameSync(from, to);
  return true;
}

/** Moves the ExileKit data folder; when that fails (ExileKit still runs), says so and quits before anything opens the data. */
function moveLegacyDataOrQuit(appData: string): void {
  try {
    moveLegacyData(appData, join(appData, APP_FOLDER));
  } catch (err) {
    dialog.showErrorBox(
      'DivBelt cannot start yet',
      `DivBelt is the new name of ExileKit and moves its data on the first start, but the move failed. Close ExileKit, then start DivBelt again.\n\n${err instanceof Error ? err.message : String(err)}`,
    );
    process.exit(1);
  }
}

/** App folders; DIVBELT_USER_DATA moves them, which tests use to start from a clean profile. */
export function resolvePaths(): AppPaths {
  const override = process.env.DIVBELT_USER_DATA;
  // DIVBELT_APP_DATA stands in for AppData in tests of the move from ExileKit
  const appData = process.env.DIVBELT_APP_DATA || app.getPath('appData');
  if (!override) moveLegacyDataOrQuit(appData);
  app.setPath('userData', override || join(appData, APP_FOLDER));
  const userData = app.getPath('userData');
  const paths = {
    userData,
    cache: join(userData, 'cache'),
    logs: join(userData, 'logs'),
    db: join(userData, 'divbelt.db'),
    documents: process.env.DIVBELT_DOCUMENTS || app.getPath('documents'),
  };
  mkdirSync(paths.cache, { recursive: true });
  mkdirSync(paths.logs, { recursive: true });
  return paths;
}
