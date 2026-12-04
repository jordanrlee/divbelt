import { statLabel, type BuildItem, type BuildSnapshot } from '@divbelt/build';

export {
  equipmentSlots,
  formatNumber,
  formatStat,
  RESIST_CAP,
  RESISTS,
  resistTone,
  STAT_GROUPS,
  statLabel,
  type StatFormat,
  type StatGroup,
  type StatTile,
} from '@divbelt/build';

/** Every stat of a build and of its recalculation, ordered by label. */
export function statRows(
  stored: Record<string, number>,
  calc: Record<string, number> | null,
): Array<{ key: string; label: string; stored: number | undefined; calc: number | undefined }> {
  const keys = new Set([...Object.keys(stored), ...Object.keys(calc ?? {})]);
  return [...keys]
    .map((key) => ({ key, label: statLabel(key), stored: stored[key], calc: calc?.[key] }))
    .sort((a, b) => a.label.localeCompare(b.label, 'en'));
}

/** The text of the notes without Path of Building's color codes. */
export const cleanNotes = (notes: string): string =>
  notes
    .replace(/\^x[0-9a-fA-F]{6}|\^\d/g, '')
    .replace(/\r/g, '')
    .trim();

/** The game rarity of an item, for its name color. */
export function itemRarity(item: BuildItem): 'normal' | 'magic' | 'rare' | 'unique' {
  switch (item.rarity) {
    case 'Magic':
      return 'magic';
    case 'Rare':
      return 'rare';
    case 'Unique':
    case 'Relic':
      return 'unique';
    default:
      return 'normal';
  }
}

/** A short line for a build, such as "Blood Mage, level 95". */
export const buildTitle = (b: Pick<BuildSnapshot, 'ascendancy' | 'className' | 'level'>): string =>
  `${b.ascendancy || b.className || 'Build'}, level ${b.level}`;

/** The class line, such as "Blood Mage (Witch), level 95". */
export const classLine = (b: Pick<BuildSnapshot, 'ascendancy' | 'className' | 'level'>): string => {
  const cls = b.ascendancy && b.className ? `${b.ascendancy} (${b.className})` : b.ascendancy || b.className;
  return `${cls || 'No class'}, level ${b.level}`;
};

/** A date and time for lists, such as "3 Dec 2026, 14:05". */
export const dateTime = (ms: number): string =>
  new Date(ms).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
