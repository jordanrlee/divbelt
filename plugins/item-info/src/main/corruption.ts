import { ModIndex, type BaseInfo, type GameData, type ModInfo } from '@divbelt/data';
import { stripMarkup } from '@divbelt/item-parser';
import type { CorruptionFacts, CorruptionSource } from '../shared/types';

type Data = Pick<GameData, 'mods' | 'currencies'>;

/** What the rules know about the item: its base and whether it is a unique. */
interface Target {
  base: BaseInfo;
  unique: boolean;
}

const has = (b: BaseInfo, ...tags: string[]) => tags.some((t) => b.tags.includes(t));
const equipment = (b: BaseInfo) => b.domain === 'item';
const jewel = (b: BaseInfo) => b.itemClass === 'Jewel';
const caster = (b: BaseInfo) => has(b, 'wand', 'staff', 'sceptre');

/** Each corruption currency and the items its game description names; rare-only ones skip uniques. */
const RULES: Array<{ name: string; applies: (t: Target) => boolean }> = [
  { name: 'Vaal Orb', applies: ({ base }) => equipment(base) || jewel(base) },
  { name: 'Ancient Infuser', applies: ({ base }) => base.domain === 'tablet' },
  { name: "Architect's Orb", applies: ({ base }) => equipment(base) || jewel(base) },
  { name: 'Vaal Cultivation Orb', applies: ({ base, unique }) => unique && (equipment(base) || jewel(base)) },
  { name: "Vaal Armourer's Infuser", applies: ({ base }) => has(base, 'armour') },
  { name: "Vaal Blacksmith's Infuser", applies: ({ base }) => has(base, 'weapon') },
  { name: "Vaal Arcanist's Infuser", applies: ({ base }) => caster(base) },
  { name: 'Vaal Catalysing Infuser', applies: ({ base }) => has(base, 'ring', 'amulet') },
  {
    name: "Yaomac's Orb of Sacrifice",
    applies: ({ base, unique }) => !unique && (has(base, 'weapon', 'quiver') || caster(base)),
  },
  { name: "Kopec's Orb of Sacrifice", applies: ({ base, unique }) => !unique && has(base, 'armour') },
  {
    name: "Kamasa's Orb of Sacrifice",
    applies: ({ base, unique }) => !unique && has(base, 'ring', 'amulet', 'belt'),
  },
  { name: "Yugul's Orb of Sacrifice", applies: ({ base, unique }) => !unique && jewel(base) },
  { name: 'Vaal Siphoner', applies: ({ base, unique }) => !unique && has(base, 'ring', 'amulet', 'belt') },
];

/** Game text without markup, one entry per printed line. */
export const plainLines = (text: string): string[] =>
  stripMarkup(text)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

/** Puts the low end first in each "(a-b)" range; the game data lists some reduced ranges high first. */
export const lowFirst = (text: string): string =>
  text.replace(/\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g, (all, a: string, b: string) =>
    Number(a) > Number(b) ? `(${b}-${a})` : all,
  );

/** Corruption enchantments a Vaal Orb can add to the base, in the order the game data lists them. */
export function corruptionEnchants(base: BaseInfo, mods: ModIndex): ModInfo[] {
  return mods
    .all()
    .filter(
      (m) => m.generation === 'corrupted' && m.domain === base.domain && ModIndex.weightFor(m, base.tags) > 0,
    );
}

/** The corruption currencies that fit the item and the enchantments a Vaal Orb can add. */
export function corruptionFacts(base: BaseInfo, unique: boolean, data: Data): CorruptionFacts {
  const sources: CorruptionSource[] = [];
  for (const r of RULES) {
    const c = data.currencies.get(r.name);
    if (!c || !r.applies({ base, unique })) continue;
    sources.push({ name: c.name, text: plainLines(c.description).join('\n') });
  }
  const enchants = corruptionEnchants(base, data.mods)
    .map((m) => lowFirst(plainLines(m.text).join(', ')))
    .filter(Boolean);
  return { sources, enchants: [...new Set(enchants)] };
}
