import { MATERIAL } from './material';
import type { IconPack } from './types';

/** The pack whose icon keys have no pack prefix. */
export const DEFAULT_PACK = MATERIAL.id;
/** The pack of icons the user uploads. */
export const CUSTOM_PACK = 'custom';

/** Packs that ship with the app, in tab order; add a new pack here. */
export const BUILTIN_PACKS: readonly IconPack[] = [MATERIAL];

/** The key that names an icon everywhere: "star" in the default pack, "custom/boss" in another. */
export const iconKey = (pack: string, name: string): string =>
  pack === DEFAULT_PACK ? name : `${pack}/${name}`;

/** The pack and name of a key; a key without a pack is in the default pack. */
export function splitKey(key: string): { pack: string; name: string } {
  const i = key.indexOf('/');
  return i < 0 ? { pack: DEFAULT_PACK, name: key } : { pack: key.slice(0, i), name: key.slice(i + 1) };
}

/** Icon keys as they may appear in text: "star", "custom/boss_skull". */
export const ICON_KEY = /[a-z][a-z0-9_]*(?:\/[a-z][a-z0-9_]*)?/;
