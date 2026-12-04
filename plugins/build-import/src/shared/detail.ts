import {
  anointments,
  formatNumber,
  formatStat,
  isFlaskSlot,
  RESISTS,
  resistTone,
  STAT_GROUPS,
  type BuildItem,
  type BuildSnapshot,
} from '@divbelt/build';
import type { AllocationSummary } from '@divbelt/tree';
import { itemsOf, toView } from './history';
import type { BuildDetail, ItemView, PassiveView, SkillView, StatView } from './types';

const itemView = (label: string, it: BuildItem): Omit<ItemView, 'slot'> => ({
  label,
  rarity: it.rarity,
  name: it.name,
  base: it.base,
  socketed: it.socketed,
  corrupted: it.corrupted,
});

/** Skill groups with an active gem, each with its supports; disabled groups last. */
export function skillsOf(b: BuildSnapshot): SkillView[] {
  const out: SkillView[] = [];
  for (const s of b.skills) {
    const actives = s.gems.filter((g) => !g.support && g.name);
    const supports = s.gems.filter((g) => g.support && g.name).map((g) => g.name);
    if (!actives.length) continue;
    const main = actives[0]!;
    out.push({
      name: [...new Set(actives.map((g) => g.name))].join(', '),
      level: main.level,
      quality: main.quality,
      supports,
      enabled: s.enabled && main.enabled,
      granted: /^Tree:/i.test(s.source) ? 'passive' : /^Item:/i.test(s.source) ? 'item' : null,
    });
  }
  return out.sort((x, y) => Number(y.enabled) - Number(x.enabled));
}

/** The key stats the source stored, in the fixed order of the stat grid; empty without any. */
export function statsOf(b: BuildSnapshot): StatView[] {
  const out: StatView[] = [];
  for (const g of STAT_GROUPS.slice(0, 2))
    for (const t of g.tiles) {
      const v = b.stats[t.key];
      if (v !== undefined && Number.isFinite(v) && v !== 0)
        out.push({ key: t.key, label: t.label, value: formatStat(v, t.format), tone: null });
    }
  for (const r of RESISTS) {
    const v = b.stats[r.key];
    if (v === undefined || !Number.isFinite(v)) continue;
    const over = b.stats[r.over] ?? 0;
    out.push({
      key: r.key,
      label: `${r.label} resistance`,
      value: `${formatNumber(v, 0)}%`,
      tone: resistTone(v, over),
    });
  }
  return out;
}

/** Everything the build holds, as the summary shows it. */
export function detailOf(b: BuildSnapshot): BuildDetail {
  const all = itemsOf(b);
  return {
    ...toView(b),
    league: b.league ?? null,
    items: all.filter((i) => !isFlaskSlot(i.slot)),
    flasks: all.filter((i) => isFlaskSlot(i.slot)),
    jewels: (b.jewels ?? []).map((j, i) => ({
      slot: `jewel${i + 1}`,
      ...itemView(`Jewel ${i + 1}`, j.item),
    })),
    skills: skillsOf(b),
    anointments: anointments(b).map((a) => a.name),
    stats: statsOf(b),
    allocated: b.tree?.nodes.length ?? 0,
  };
}

/** The passives in the shape the page shows. */
export const passiveView = (s: AllocationSummary): PassiveView => ({
  points: s.points,
  ascendancyPoints: s.ascendancyPoints,
  keystones: s.keystones,
  notables: s.notables,
  ascendancyNotables: s.ascendancyNotables,
  jewelSockets: s.jewelSockets,
  unknown: s.unknown,
});
