import { SLOT_ORDER, slotLabel, type BuildItem, type BuildSnapshot, type SlotId } from '@divbelt/build';
import type { BuildView, ItemView } from './types';

export const MAX_HISTORY = 10;

/** A stable key for one import of a build. */
export const buildKey = (b: BuildSnapshot): string =>
  [b.source, b.origin, b.character, b.importedAt].join('|');

const sameCharacter = (a: BuildSnapshot, b: BuildSnapshot): boolean =>
  a.source === b.source && a.origin === b.origin && a.character === b.character;

/** Puts the build first; an older import of the same character from the same place is replaced. */
export function addImport(list: readonly BuildSnapshot[], build: BuildSnapshot): BuildSnapshot[] {
  return [build, ...list.filter((b) => !sameCharacter(b, build))].slice(0, MAX_HISTORY);
}

/** The list without the import with this key. */
export const removeImport = (list: readonly BuildSnapshot[], key: string): BuildSnapshot[] =>
  list.filter((b) => buildKey(b) !== key);

/** True when the value has the fields every build has. */
export function isBuild(v: unknown): v is BuildSnapshot {
  const b = v as BuildSnapshot | null;
  return (
    !!b &&
    typeof b === 'object' &&
    (b.source === 'pob' || b.source === 'ggg') &&
    typeof b.character === 'string' &&
    typeof b.level === 'number' &&
    typeof b.importedAt === 'number' &&
    !!b.equipment &&
    typeof b.equipment === 'object'
  );
}

const slotRank = (slot: string): number => {
  const i = SLOT_ORDER.indexOf(slot as SlotId);
  if (i >= 0) return i;
  const m = /^(flask|charm)(\d+)$/.exec(slot);
  return m ? SLOT_ORDER.length + (m[1] === 'flask' ? 0 : 100) + Number(m[2]) : 1000;
};

/** The worn items in character sheet order: weapons, armour, jewellery, swap weapons, flasks, charms. */
export function itemsOf(b: BuildSnapshot): Array<ItemView & { slot: SlotId }> {
  return (Object.entries(b.equipment) as Array<[SlotId, BuildItem | undefined]>)
    .filter((e): e is [SlotId, BuildItem] => !!e[1])
    .sort((x, y) => slotRank(x[0]) - slotRank(y[0]))
    .map(([slot, it]) => ({
      slot,
      label: slotLabel(slot),
      rarity: it.rarity,
      name: it.name,
      base: it.base,
      socketed: Array.isArray(it.socketed) ? it.socketed : [],
      corrupted: !!it.corrupted,
    }));
}

/** The build as the page shows it. */
export const toView = (b: BuildSnapshot): BuildView => ({
  key: buildKey(b),
  character: b.character,
  className: b.className,
  ascendancy: b.ascendancy,
  level: b.level,
  source: b.source,
  origin: b.origin,
  importedAt: b.importedAt,
  items: itemsOf(b),
});
