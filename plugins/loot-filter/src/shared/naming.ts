/** Names the managed file ends with, so it is never mistaken for a user's filter; the old name exilekit counts too. */
const MANAGED = /\s\((?:DivBelt|exilekit)(?:, [^()]*)?\)\.filter$/i;

const clean = (s: string) =>
  [...s]
    .filter((c) => c.charCodeAt(0) >= 32)
    .join('')
    .replace(/[<>:"/\\|?*()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);

export const isManagedName = (name: string): boolean => MANAGED.test(name);

/** The managed file for a base filter and profile, such as "Strict (DivBelt).filter". */
export function managedName(baseFile: string, profileName: string, isDefault: boolean): string {
  const stem = clean(baseFile.replace(/\.filter$/i, '')) || 'Filter';
  const profile = clean(profileName);
  return isDefault || !profile ? `${stem} (DivBelt).filter` : `${stem} (DivBelt, ${profile}).filter`;
}

/** True when a name is a plain file name in the folder, with no path parts. */
export const isPlainName = (name: string): boolean =>
  typeof name === 'string' &&
  name.length > 0 &&
  name.length < 240 &&
  !/[\\/:]/.test(name) &&
  name !== '.' &&
  name !== '..' &&
  name.toLowerCase().endsWith('.filter');
