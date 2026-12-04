import type { BuildSnapshot, SlotId } from './types';

export type StatFormat = 'int' | 'dps' | 'pct' | 'mult' | 'rate';

export interface StatTile {
  key: string;
  label: string;
  format: StatFormat;
}

export interface StatGroup {
  label: string;
  tiles: StatTile[];
  /** Shown only for a build that has one of its stats, such as a minion build. */
  optional?: boolean;
}

/** The key stats: the same tiles in the same places for every build. */
export const STAT_GROUPS: StatGroup[] = [
  {
    label: 'Offence',
    tiles: [
      { key: 'TotalDPS', label: 'Total DPS', format: 'dps' },
      { key: 'CombinedDPS', label: 'Combined DPS', format: 'dps' },
      { key: 'FullDPS', label: 'Full DPS', format: 'dps' },
      { key: 'AverageHit', label: 'Average hit', format: 'dps' },
      { key: 'Speed', label: 'Uses per second', format: 'rate' },
      { key: 'CritChance', label: 'Critical hit chance', format: 'pct' },
      { key: 'CritMultiplier', label: 'Critical damage', format: 'mult' },
      { key: 'HitChance', label: 'Hit chance', format: 'pct' },
    ],
  },
  {
    label: 'Defence',
    tiles: [
      { key: 'Life', label: 'Life', format: 'int' },
      { key: 'EnergyShield', label: 'Energy shield', format: 'int' },
      { key: 'Mana', label: 'Mana', format: 'int' },
      { key: 'Spirit', label: 'Spirit', format: 'int' },
      { key: 'Evasion', label: 'Evasion', format: 'int' },
      { key: 'Armour', label: 'Armour', format: 'int' },
      { key: 'EffectiveBlockChance', label: 'Block chance', format: 'pct' },
      { key: 'TotalEHP', label: 'Effective life', format: 'int' },
    ],
  },
  {
    label: 'Attributes',
    tiles: [
      { key: 'Str', label: 'Strength', format: 'int' },
      { key: 'Dex', label: 'Dexterity', format: 'int' },
      { key: 'Int', label: 'Intelligence', format: 'int' },
    ],
  },
  {
    label: 'Minions',
    optional: true,
    tiles: [
      { key: 'Minion:CombinedDPS', label: 'Minion DPS', format: 'dps' },
      { key: 'Minion:AverageHit', label: 'Minion average hit', format: 'dps' },
      { key: 'Minion:Speed', label: 'Minion uses per second', format: 'rate' },
      { key: 'Minion:Life', label: 'Minion life', format: 'int' },
    ],
  },
];

/** Resistances, each with the stat that holds the part over the cap. */
export const RESISTS: ReadonlyArray<{ key: string; over: string; label: string }> = [
  { key: 'FireResist', over: 'FireResistOverCap', label: 'Fire' },
  { key: 'ColdResist', over: 'ColdResistOverCap', label: 'Cold' },
  { key: 'LightningResist', over: 'LightningResistOverCap', label: 'Lightning' },
  { key: 'ChaosResist', over: 'ChaosResistOverCap', label: 'Chaos' },
];

/** The usual resistance cap; a build with more over its cap has a higher one. */
export const RESIST_CAP = 75;

const nf = (digits: number) =>
  new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: digits });

/** A number grouped by thousands with at most `digits` decimals. */
export const formatNumber = (v: number, digits = 2): string => nf(digits).format(v);

/** A stat value the way the grid shows it; "-" when the build has no value. */
export function formatStat(v: number | undefined, format: StatFormat): string {
  if (v === undefined || !Number.isFinite(v)) return '-';
  switch (format) {
    case 'int':
      return formatNumber(Math.round(v), 0);
    case 'dps':
      return formatNumber(v, 1);
    case 'pct':
      return `${formatNumber(v, 2)}%`;
    case 'mult':
      return `${formatNumber(v * 100, 0)}%`;
    case 'rate':
      return `${formatNumber(v, 2)}/s`;
  }
}

/** How good a resistance is: capped, under the cap, or below zero. */
export function resistTone(value: number | undefined, over: number | undefined): 'good' | 'warn' | 'crit' {
  if (value === undefined) return 'warn';
  if ((over ?? 0) > 0 || value >= RESIST_CAP) return 'good';
  return value < 0 ? 'crit' : 'warn';
}

const ACRONYMS = new Set(['DPS', 'EHP', 'ES', 'AoE']);
const WORDS: Record<string, string> = {
  Str: 'Strength',
  Dex: 'Dexterity',
  Int: 'Intelligence',
  Req: 'Required',
  Inc: 'increase',
  Dot: 'damage over time',
  Crit: 'critical',
  Avg: 'average',
};

/** "Total DPS" reads "Minion total DPS"; a label that starts with an acronym keeps it. */
const minionLabel = (label: string): string =>
  `Minion ${/^[A-Z]{2}/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1)}`;

/** A readable label for any stat key, such as "Life regen recovery" for "LifeRegenRecovery". */
export function statLabel(key: string): string {
  for (const g of STAT_GROUPS) for (const t of g.tiles) if (t.key === key) return t.label;
  const res = RESISTS.find((r) => r.key === key);
  if (res) return `${res.label} resistance`;
  if (key.startsWith('Spec:')) return `${statLabel(key.slice(5))} on the tree`;
  if (key.startsWith('Minion:')) return minionLabel(statLabel(key.slice(7)));
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => WORDS[w] ?? (ACRONYMS.has(w) ? w : w.toLowerCase()));
  const text = words.join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const MAIN_SLOTS: SlotId[] = [
  'weapon1',
  'weapon2',
  'helmet',
  'bodyArmour',
  'gloves',
  'boots',
  'amulet',
  'ring1',
  'ring2',
  'belt',
];
const EXTRA_SLOTS: SlotId[] = ['ring3', 'weapon1Swap', 'weapon2Swap'];

/** The slots to list: the main ones always, others when filled, then flasks and charms by number. */
export function equipmentSlots(build: Pick<BuildSnapshot, 'equipment'>): SlotId[] {
  const eq = build.equipment;
  const rank = (s: string) => (s.startsWith('flask') ? 0 : 1000) + Number(/\d+$/.exec(s)?.[0] ?? 0);
  const numbered = (Object.keys(eq) as SlotId[])
    .filter((s) => /^(flask|charm)\d+$/.test(s))
    .sort((a, b) => rank(a) - rank(b));
  return [...MAIN_SLOTS, ...EXTRA_SLOTS.filter((s) => eq[s]), ...numbered];
}

/** True for flask and charm slots. */
export const isFlaskSlot = (slot: SlotId): boolean => /^(flask|charm)\d+$/.test(slot);

/** The passives the build's items allocate, such as an amulet's anointment, in slot order. */
export function anointments(build: Pick<BuildSnapshot, 'equipment'>): Array<{ slot: SlotId; name: string }> {
  const out: Array<{ slot: SlotId; name: string }> = [];
  for (const slot of equipmentSlots(build))
    for (const line of build.equipment[slot]?.enchants ?? []) {
      const m = /^Allocates (.+)$/i.exec(line.trim());
      if (m) out.push({ slot, name: m[1]!.trim() });
    }
  return out;
}
