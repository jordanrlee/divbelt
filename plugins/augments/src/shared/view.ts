import type { AugmentView, Family, SortKey, StatLine } from './types';

export type FamilyTab = 'all' | Family;

export const FAMILY_TABS: ReadonlyArray<{ id: FamilyTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'rune', label: 'Runes' },
  { id: 'soul-core', label: 'Soul cores' },
  { id: 'idol', label: 'Idols' },
  { id: 'other', label: 'Other' },
];

export const SORT_OPTIONS: ReadonlyArray<{ value: SortKey; label: string }> = [
  { value: 'level', label: 'Level' },
  { value: 'name', label: 'Name' },
  { value: 'price', label: 'Price' },
];

export interface ListFilter {
  query: string;
  family: FamilyTab;
  /** Stat shape, or "" for every stat. */
  stat: string;
  showBonded: boolean;
  sort: SortKey;
}

const linesOf = (a: AugmentView, bonded: boolean): StatLine[] =>
  bonded ? [...a.lines, ...a.bonded] : a.lines;

/** Distinct stats of the augments, for the stat filter, by label. */
export function statOptions(
  augments: readonly AugmentView[],
  showBonded: boolean,
): Array<{ shape: string; label: string; count: number }> {
  const out = new Map<string, { shape: string; label: string; count: number }>();
  for (const a of augments) {
    const seen = new Set<string>();
    for (const l of linesOf(a, showBonded)) {
      if (seen.has(l.shape)) continue;
      seen.add(l.shape);
      const o = out.get(l.shape);
      if (o) o.count += 1;
      else out.set(l.shape, { shape: l.shape, label: l.label, count: 1 });
    }
  }
  return [...out.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/** The augment's value for a stat; bonded lines count only when shown. */
export function statValue(a: AugmentView, shape: string, showBonded: boolean): number | null {
  const l = linesOf(a, showBonded).find((x) => x.shape === shape);
  return l ? (l.value ?? 0) : null;
}

/** Augments of one family tab, then those matching the search and the stat, in list order. */
export function filterAugments(augments: readonly AugmentView[], f: ListFilter): AugmentView[] {
  const q = f.query.trim().toLowerCase();
  const out = augments.filter((a) => {
    if (f.family !== 'all' && a.family !== f.family) return false;
    if (f.stat && statValue(a, f.stat, f.showBonded) === null) return false;
    if (!q) return true;
    return (
      a.name.toLowerCase().includes(q) ||
      a.kind.toLowerCase().includes(q) ||
      linesOf(a, f.showBonded).some((l) => l.text.toLowerCase().includes(q))
    );
  });
  const price = (a: AugmentView) => a.price?.value ?? Number.POSITIVE_INFINITY;
  const byName = (a: AugmentView, b: AugmentView) => a.name.localeCompare(b.name);
  const bySort = (a: AugmentView, b: AugmentView) => {
    if (f.sort === 'name') return byName(a, b);
    if (f.sort === 'price') return price(a) - price(b) || byName(a, b);
    return (a.level ?? 0) - (b.level ?? 0) || byName(a, b);
  };
  if (!f.stat) return out.sort(bySort);
  // with a stat picked, the biggest value of that stat comes first
  return out.sort(
    (a, b) =>
      Math.abs(statValue(b, f.stat, f.showBonded) ?? 0) - Math.abs(statValue(a, f.stat, f.showBonded) ?? 0) ||
      bySort(a, b),
  );
}

/** Count per family tab, for the tab labels. */
export function familyCounts(augments: readonly AugmentView[]): Record<FamilyTab, number> {
  const out: Record<FamilyTab, number> = { all: augments.length, rune: 0, 'soul-core': 0, idol: 0, other: 0 };
  for (const a of augments) out[a.family] += 1;
  return out;
}

/** "Level 30" style caption, or an empty string when the augment has no level. */
export const levelText = (a: Pick<AugmentView, 'level'>): string => (a.level ? `Level ${a.level}` : '');
