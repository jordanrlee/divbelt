import type { PriceEntry } from '@divbelt/economy';
import { sizeOfClass, type CandidateSpec, type Category } from './candidates';
import { isItemSize } from './geometry';

/** A unique from the game data: class, footprint and art path. */
export interface UniqueInfo {
  name: string;
  itemClass: string;
  width: number;
  height: number;
  icon: string | null;
}

/** Rewards the ritual window never offers, which would only add look-alikes. */
const EXCLUDED = new Set(['against the darkness', 'from nothing']);

/** Uniques whose art does not show their footprint. */
const SIZE_OVERRIDES = new Map<string, [number, number]>([
  ['dunkelhalt', [2, 2]],
  ["brynhand's mark", [2, 3]],
]);

const RITUAL_GROUPS = new Set(['Ritual', 'Omens']);
const UNIQUE_GROUP = /^Unique/;

const key = (s: string) => s.trim().toLowerCase();

/** Picks the entry that best stands for a name: not corrupted, then the most listed. */
function representative(list: PriceEntry[]): PriceEntry {
  return [...list].sort(
    (a, b) => Number(a.corrupted) - Number(b.corrupted) || (b.listings ?? 0) - (a.listings ?? 0),
  )[0]!;
}

function uniqueSize(name: string, info: UniqueInfo | undefined, category: string | null): [number, number] {
  const o = SIZE_OVERRIDES.get(key(name));
  if (o) return o;
  if (info && isItemSize(info.width, info.height)) return [info.width, info.height];
  return sizeOfClass(info?.itemClass ?? null) ?? sizeOfClass(category) ?? [0, 0];
}

/**
 * Every reward the grid can hold: priced omens and ritual items, priced uniques, and the other
 * uniques of the game data, so an unpriced item is not mistaken for a priced look-alike.
 */
export function catalogueSpecs(
  entries: readonly PriceEntry[],
  uniques: Iterable<UniqueInfo>,
): CandidateSpec[] {
  const out = new Map<string, CandidateSpec>();
  const add = (s: CandidateSpec) => {
    if (!EXCLUDED.has(key(s.name)) && s.icon && !out.has(key(s.name))) out.set(key(s.name), s);
  };
  const byUnique = new Map<string, UniqueInfo>();
  for (const u of uniques) if (!byUnique.has(key(u.name))) byUnique.set(key(u.name), u);

  const grouped = new Map<string, PriceEntry[]>();
  for (const e of entries) {
    const ritual = RITUAL_GROUPS.has(e.group) || e.name.startsWith('Omen of ');
    if (!ritual && !UNIQUE_GROUP.test(e.group)) continue;
    const k = `${ritual ? 'r' : 'u'}:${key(e.name)}`;
    const list = grouped.get(k);
    if (list) list.push(e);
    else grouped.set(k, [e]);
  }
  for (const [k, list] of grouped) {
    const e = representative(list);
    if (k.startsWith('r:')) {
      const category: Category = e.name.startsWith('Omen of ') ? 'Omen' : 'Ritual';
      if (!e.icon) continue;
      add({
        id: `${key(e.name)}|${e.icon}`,
        name: e.name,
        category,
        width: 1,
        height: 1,
        icon: e.icon,
        value: e.value,
      });
      continue;
    }
    const info = byUnique.get(key(e.name));
    const icon = e.icon ?? info?.icon ?? null;
    if (!icon) continue;
    const [width, height] = uniqueSize(e.name, info, e.category);
    add({
      id: `${key(e.name)}|${icon}`,
      name: e.name,
      category: 'Unique',
      width,
      height,
      icon,
      value: e.value,
    });
  }
  for (const u of byUnique.values()) {
    if (!u.icon) continue;
    const [width, height] = uniqueSize(u.name, u, null);
    add({
      id: `${key(u.name)}|${u.icon}`,
      name: u.name,
      category: 'Unique',
      width,
      height,
      icon: u.icon,
      value: null,
    });
  }
  return [...out.values()];
}
