import { enabledSkills, type BuildSkill, type BuildSnapshot } from '@divbelt/build';
import type { Item } from '@divbelt/item-parser';
import { slotAllows } from '../shared/category';
import type { Profile } from '../shared/types';

/** The skill group the build invests in most: the enabled one with the most enabled supports. */
export function mainSkill(build: BuildSnapshot): BuildSkill | null {
  let best: BuildSkill | null = null;
  let most = -1;
  for (const s of enabledSkills(build)) {
    const supports = s.gems.filter((g) => g.enabled && g.support).length;
    if (supports > most) {
      best = s;
      most = supports;
    }
  }
  return best;
}

/** The group's active gem, preferring a real skill over a meta gem such as "Cast on Critical". */
const activeGem = (s: BuildSkill) => {
  const active = s.gems.filter((g) => g.enabled && !g.support);
  return active.find((g) => !g.skillId.startsWith('Meta')) ?? active[0] ?? null;
};

const MINION = /minion|summon|raise|skeleton|zombie|golem|spectre|companion/i;
const ELEMENT = /fire|cold|lightning|elemental|frost|ice|storm|flame|shock|thunder|ignit|freez|spark|arc\b/i;

/** The profile the build plays best with, and the reason in a short sentence. */
export function buildPick(build: BuildSnapshot): { id: string; reason: string } {
  const st = build.stats;
  const skill = mainSkill(build);
  const gem = skill ? activeGem(skill) : null;
  const name = gem?.name || skill?.label || 'your main skill';
  const dot = st.TotalDotDPS ?? 0;
  if (dot > 0 && dot > (st.TotalDPS ?? 0))
    return { id: 'dot_ailment', reason: 'Most of your damage is damage over time' };
  if (gem && (MINION.test(gem.name) || MINION.test(gem.skillId)))
    return { id: 'minion_spirit', reason: `${name} is a minion skill` };
  if (st.AverageHit !== undefined && st.AverageDamage === undefined)
    return { id: 'caster', reason: `${name} is a spell` };
  if (gem && ELEMENT.test(gem.name))
    return { id: 'elemental_attack', reason: `${name} is an elemental attack` };
  if ((st.CritChance ?? 0) >= 80)
    return { id: 'speed_crit', reason: `${name} crits ${Math.round(st.CritChance ?? 0)}% of the time` };
  return { id: 'physical_attack', reason: `${name} is a physical attack` };
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[_.-]/g, ' ')
    .replace(/[^a-z0-9+#% ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Scores profiles by the item's category (4 points) and the profile's words in the item text (1 each). */
export function itemPick(item: Item, category: string, profiles: readonly Profile[]): Profile | null {
  const text = norm(
    [item.itemClass, item.baseType, item.name ?? '', ...item.mods.map((m) => m.text)].join(' '),
  );
  let best: Profile | null = null;
  let top = 0;
  for (const p of profiles) {
    const slots = p.autoSlots.filter((s) => slotAllows([s], category)).length;
    const words = p.autoKeywords.filter((k) => norm(k) && text.includes(norm(k))).length;
    const score = slots * 4 + words;
    if (score > top) {
      best = p;
      top = score;
    }
  }
  return best;
}

/** The profile auto uses: from the build when one is active, else from the item, else balanced. */
export function autoPick(
  build: BuildSnapshot | null,
  item: Item,
  category: string,
  profiles: readonly Profile[],
): { profile: Profile; reason: string } | null {
  if (build) {
    const pick = buildPick(build);
    const p = profiles.find((x) => x.id === pick.id);
    if (p) return { profile: p, reason: pick.reason };
  }
  const byItem = itemPick(item, category, profiles);
  if (byItem) return { profile: byItem, reason: 'Picked from the item type and its mods' };
  const fallback = profiles.find((p) => p.id === 'balanced') ?? profiles[0];
  return fallback
    ? { profile: fallback, reason: 'No build is active; balanced weights fit most items' }
    : null;
}
