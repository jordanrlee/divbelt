import { allMods, type BuildItem, type SlotId } from '@divbelt/build';
import type { BaseInfo, GameData } from '@divbelt/data';
import { statKey } from '@divbelt/data';
import {
  parseModLine,
  toKind,
  type DamageRange,
  type Item,
  type ItemKind,
  type ModKind,
  type Rarity,
  type Requirements,
} from '@divbelt/item-parser';
import type { ItemLabel, Section, StatRow } from '../shared/types';

export interface SideMod {
  template: string;
  values: number[];
  kind: ModKind;
}

export interface WeaponStats {
  physical: DamageRange | null;
  elemental: DamageRange[];
  chaos: DamageRange | null;
  attacksPerSecond: number;
  critChance: number | null;
}

export type DefenceKey = 'armour' | 'evasion' | 'energyShield' | 'blockChance' | 'spirit';

/** One side of a comparison: the hovered item or the worn item, in one shape for every source. */
export interface Side {
  label: ItemLabel;
  kind: ItemKind;
  mods: SideMod[];
  defences: Partial<Record<DefenceKey, number>>;
  weapon: WeaponStats | null;
  requirements: Requirements;
}

const BUILD_RARITY: Record<BuildItem['rarity'], Rarity> = {
  Normal: 'normal',
  Magic: 'magic',
  Rare: 'rare',
  Unique: 'unique',
  Relic: 'unique',
  Unknown: 'normal',
};

/** The side of an item the game copied. */
export function sideFromItem(item: Item): Side {
  const p = item.properties;
  const defences: Side['defences'] = {};
  for (const k of ['armour', 'evasion', 'energyShield', 'blockChance', 'spirit'] as const)
    if (p[k] !== undefined) defences[k] = p[k];
  const weapon: WeaponStats | null =
    p.attacksPerSecond !== undefined
      ? {
          physical: p.physicalDamage ?? null,
          elemental: p.elementalDamage ?? [],
          chaos: p.chaosDamage ?? null,
          attacksPerSecond: p.attacksPerSecond,
          critChance: p.critChance ?? null,
        }
      : null;
  return {
    label: { name: item.name, baseType: item.baseType, rarity: item.rarity },
    kind: item.kind,
    mods: item.mods.map((m) => ({ template: m.template, values: m.values, kind: m.kind })),
    defences,
    weapon,
    requirements: { ...item.requirements },
  };
}

const PROPERTY: Array<[RegExp, DefenceKey]> = [
  [/^Armour:\s*([\d.]+)/i, 'armour'],
  [/^Evasion(?: Rating)?:\s*([\d.]+)/i, 'evasion'],
  [/^Energy Shield:\s*([\d.]+)/i, 'energyShield'],
  [/^Block(?: chance)?:\s*([\d.]+)/i, 'blockChance'],
  [/^Spirit:\s*([\d.]+)/i, 'spirit'],
];

const findBase = (name: string, data: GameData | null): BaseInfo | null =>
  data ? (data.bases.get(name) ?? data.bases.fromMagicName(name) ?? null) : null;

/** The side of an item from a build; game data fills in what the build text leaves out. */
export function sideFromBuild(item: BuildItem, slot: SlotId, data: GameData | null): Side {
  const base = findBase(item.base, data);
  const rarity = BUILD_RARITY[item.rarity];
  const kind = base ? toKind({ itemClass: base.itemClass, rarity, baseType: base.name }) : kindOfSlot(slot);
  const defences: Side['defences'] = {};
  for (const line of item.properties)
    for (const [re, key] of PROPERTY) {
      const m = re.exec(line);
      if (m) defences[key] = Number(m[1]);
    }
  const line = (kind: ModKind) => (text: string) => {
    const m = parseModLine(text, kind);
    return { template: m.template, values: m.values, kind };
  };
  const requirements: Requirements = {};
  if (item.levelReq !== null) requirements.level = item.levelReq;
  else if (base?.requirements?.level) requirements.level = base.requirements.level;
  if (base?.requirements?.str) requirements.str = base.requirements.str;
  if (base?.requirements?.dex) requirements.dex = base.requirements.dex;
  if (base?.requirements?.int) requirements.int = base.requirements.int;
  return {
    label: { name: item.name || null, baseType: item.base, rarity },
    kind,
    mods: [
      ...item.enchants.map(line('enchant')),
      ...item.runes.map(line('rune')),
      ...item.implicits.map(line('implicit')),
      ...item.explicits.map(line(rarity === 'unique' ? 'unique' : 'explicit')),
    ],
    defences,
    weapon:
      kind !== 'weapon' ? null : ((base ? weaponFromBase(base, item) : null) ?? weaponFromProperties(item)),
    requirements,
  };
}

function kindOfSlot(slot: SlotId): ItemKind {
  if (slot.startsWith('weapon')) return 'weapon';
  if (slot.startsWith('flask')) return 'flask';
  if (slot.startsWith('charm')) return 'charm';
  if (/^(ring|amulet|belt)/.test(slot)) return 'jewellery';
  return 'armour';
}

const range = (text: string): DamageRange | null => {
  const m = /(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/.exec(text);
  return m ? { min: Number(m[1]), max: Number(m[2]) } : null;
};

/** Weapon damage from the property lines a build item carries; null without an attack speed line. */
export function weaponFromProperties(item: BuildItem): WeaponStats | null {
  let physical: DamageRange | null = null;
  let chaos: DamageRange | null = null;
  let attacksPerSecond: number | null = null;
  let critChance: number | null = null;
  const elemental: DamageRange[] = [];
  for (const line of item.properties) {
    const m = /^([^:]+):\s*(.+)$/.exec(line);
    if (!m) continue;
    const label = m[1]!.trim().toLowerCase();
    const value = m[2]!;
    if (label === 'physical damage') physical = range(value);
    else if (label === 'chaos damage') chaos = range(value);
    else if (/^(elemental|fire|cold|lightning) damage$/.test(label))
      for (const part of value.split(',')) {
        const r = range(part);
        if (r) elemental.push(r);
      }
    else if (label === 'attacks per second') attacksPerSecond = Number.parseFloat(value);
    else if (label === 'critical hit chance') critChance = Number.parseFloat(value);
  }
  if (attacksPerSecond === null || !Number.isFinite(attacksPerSecond)) return null;
  return { physical, elemental, chaos, attacksPerSecond, critChance };
}

interface WeaponBaseProps {
  attack_time?: number;
  critical_strike_chance?: number;
  physical_damage_min?: number;
  physical_damage_max?: number;
}

/** Weapon damage from the base and the item's local mods; quality adds to increased physical damage. */
export function weaponFromBase(base: BaseInfo, item: BuildItem): WeaponStats | null {
  const p = base.properties as WeaponBaseProps;
  if (!p.attack_time || p.physical_damage_max === undefined) return null;
  let incPhys = item.quality ?? 0;
  let incSpeed = 0;
  let addCrit = 0;
  let incCrit = 0;
  const addPhys = { min: 0, max: 0 };
  const elemental: DamageRange[] = [];
  const addChaos = { min: 0, max: 0 };
  for (const line of allMods(item)) {
    let m: RegExpExecArray | null;
    if ((m = /^(\d+(?:\.\d+)?)% increased Physical Damage$/i.exec(line))) incPhys += Number(m[1]);
    else if ((m = /^Adds (\d+) to (\d+) Physical Damage$/i.exec(line))) {
      addPhys.min += Number(m[1]);
      addPhys.max += Number(m[2]);
    } else if ((m = /^Adds (\d+) to (\d+) (?:Fire|Cold|Lightning) Damage$/i.exec(line)))
      elemental.push({ min: Number(m[1]), max: Number(m[2]) });
    else if ((m = /^Adds (\d+) to (\d+) Chaos Damage$/i.exec(line))) {
      addChaos.min += Number(m[1]);
      addChaos.max += Number(m[2]);
    } else if ((m = /^(\d+(?:\.\d+)?)% increased Attack Speed$/i.exec(line))) incSpeed += Number(m[1]);
    else if ((m = /^\+(\d+(?:\.\d+)?)% to Critical Hit Chance$/i.exec(line))) addCrit += Number(m[1]);
    else if ((m = /^(\d+(?:\.\d+)?)% increased Critical Hit Chance$/i.exec(line))) incCrit += Number(m[1]);
  }
  const mult = 1 + incPhys / 100;
  const physical = {
    min: Math.round(((p.physical_damage_min ?? 0) + addPhys.min) * mult),
    max: Math.round((p.physical_damage_max + addPhys.max) * mult),
  };
  const baseCrit = p.critical_strike_chance !== undefined ? p.critical_strike_chance / 100 : null;
  return {
    physical: physical.max > 0 ? physical : null,
    elemental,
    chaos: addChaos.max > 0 ? addChaos : null,
    attacksPerSecond: Math.round((1000 / p.attack_time) * (1 + incSpeed / 100) * 100) / 100,
    critChance: baseCrit === null ? null : Math.round((baseCrit + addCrit) * (1 + incCrit / 100) * 100) / 100,
  };
}

// stats where less is better; matched against the "increased" wording
const LOWER_IS_BETTER =
  /\b(cost|costs|reservation|attribute requirements|charges used|bypasses energy shield|duration on you|effect on you|damage taken(?! as| recouped| reflected))\b/i;

/** True when a smaller value of the stat is better for the wearer. */
export const lowerIsBetter = (text: string): boolean => LOWER_IS_BETTER.test(text);

const FLIP: Array<[RegExp, string]> = [
  [/\breduced\b/i, 'increased'],
  [/\bless\b/i, 'more'],
];

/** The "increased" wording of a "reduced" line; null when the line is not a reduced one. */
export function flipWording(template: string): string | null {
  for (const [re, to] of FLIP) if (re.test(template)) return template.replace(re, to);
  return null;
}

const unsign = (template: string): string => template.replace(/[+-]#/g, '#');

interface Keyed {
  key: string;
  text: string;
  values: number[];
  signed: boolean;
  /** The text is the item's own wording rather than a flipped one. */
  natural: boolean;
}

/** The stat a mod line feeds: the game stat ids when they resolve, else its template with numbers as "#". */
export function keyMod(
  mod: Pick<SideMod, 'template' | 'values'>,
  kind: ItemKind,
  data: GameData | null,
): Keyed {
  const signed = /[+-]#/.test(mod.template);
  const candidates = data?.stats.candidates(mod.template) ?? [];
  if (candidates.length) {
    const wantLocal = kind === 'weapon' || kind === 'armour';
    const c = [...candidates].sort(
      (a, b) => Number(b.local === wantLocal) - Number(a.local === wantLocal),
    )[0]!;
    const negated = c.negate.some(Boolean);
    const flipped = negated ? flipWording(mod.template) : null;
    return {
      key: `stat:${c.statIds.join('|')}`,
      text: unsign(flipped ?? mod.template),
      values: mod.values.map((v, i) => (c.negate[i] ? -v : v)),
      signed,
      natural: !negated,
    };
  }
  const flipped = flipWording(mod.template);
  const text = unsign(flipped ?? mod.template);
  return {
    key: `text:${statKey(text)}`,
    text,
    values: flipped ? mod.values.map((v, i) => (i === 0 ? -v : v)) : mod.values,
    signed,
    natural: !flipped,
  };
}

interface Acc {
  key: string;
  text: string;
  natural: boolean;
  signed: boolean;
  hovered: number[] | null;
  worn: number[] | null;
}

const addInto = (into: number[] | null, values: number[]): number[] => {
  if (!into) return [...values];
  const out = into.length >= values.length ? [...into] : [...values];
  const other = into.length >= values.length ? values : into;
  other.forEach((v, i) => (out[i] = out[i]! + v));
  return out;
};

/** Sums the mod lines of both sides per stat, so a stat from an implicit, a rune and an explicit counts once. */
export function aggregateMods(h: Side, w: Side | null, data: GameData | null): Acc[] {
  const rows = new Map<string, Acc>();
  const feed = (side: Side, which: 'hovered' | 'worn') => {
    for (const mod of side.mods) {
      const k = keyMod(mod, h.kind, data);
      let acc = rows.get(k.key);
      if (!acc) {
        acc = { key: k.key, text: k.text, natural: k.natural, signed: k.signed, hovered: null, worn: null };
        rows.set(k.key, acc);
      } else if (k.natural && !acc.natural) {
        acc.text = k.text;
        acc.natural = true;
      }
      acc.signed ||= k.signed;
      acc[which] = addInto(acc[which], k.values);
    }
  };
  feed(h, 'hovered');
  if (w) feed(w, 'worn');
  return [...rows.values()];
}

const mean = (v: number[] | null): number => (v && v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const decimalsOf = (v: number[] | null): number =>
  Math.min(2, Math.max(0, ...(v ?? []).map((n) => String(n).split('.')[1]?.length ?? 0)));
const EPS = 1e-6;

function row(
  section: Section,
  key: string,
  text: string,
  hovered: number[] | null,
  worn: number[] | null,
  opts: { signed?: boolean; lower?: boolean; decimals?: number; unit?: string } = {},
): StatRow {
  const numeric = (hovered?.length ?? 0) > 0 || (worn?.length ?? 0) > 0;
  const diff = numeric ? mean(hovered) - mean(worn) : null;
  const lower = opts.lower ?? lowerIsBetter(text);
  const better = diff === null || Math.abs(diff) < EPS ? null : diff > 0 !== lower;
  return {
    key,
    section,
    text,
    hovered,
    worn,
    diff,
    better,
    signed: opts.signed ?? false,
    decimals: opts.decimals ?? Math.max(decimalsOf(hovered), decimalsOf(worn)),
    unit: opts.unit ?? '',
  };
}

const DEFENCES: Array<[DefenceKey, string, string]> = [
  ['armour', 'Armour', ''],
  ['evasion', 'Evasion rating', ''],
  ['energyShield', 'Energy shield', ''],
  ['blockChance', 'Block chance', '%'],
  ['spirit', 'Spirit', ''],
];

const REQUIREMENTS: Array<[keyof Requirements, string]> = [
  ['level', 'Level'],
  ['str', 'Strength'],
  ['dex', 'Dexterity'],
  ['int', 'Intelligence'],
];

const avg = (r: DamageRange | null | undefined): number => (r ? (r.min + r.max) / 2 : 0);
const round1 = (n: number): number => Math.round(n * 10) / 10;

/** Damage per second by type, from damage ranges and attack speed. */
export function weaponDps(w: WeaponStats): {
  physical: number;
  elemental: number;
  chaos: number;
  total: number;
} {
  const physical = round1(avg(w.physical) * w.attacksPerSecond);
  const elemental = round1(w.elemental.reduce((s, r) => s + avg(r), 0) * w.attacksPerSecond);
  const chaos = round1(avg(w.chaos) * w.attacksPerSecond);
  return { physical, elemental, chaos, total: round1(physical + elemental + chaos) };
}

function weaponRows(h: WeaponStats, w: WeaponStats): StatRow[] {
  const a = weaponDps(h);
  const b = weaponDps(w);
  const rows: StatRow[] = [
    row('weapon', 'dps', 'Total damage per second', [a.total], [b.total], { decimals: 1 }),
  ];
  for (const [k, text] of [
    ['physical', 'Physical damage per second'],
    ['elemental', 'Elemental damage per second'],
    ['chaos', 'Chaos damage per second'],
  ] as const)
    if (a[k] || b[k]) rows.push(row('weapon', `dps-${k}`, text, [a[k]], [b[k]], { decimals: 1 }));
  rows.push(
    row('weapon', 'aps', 'Attacks per second', [h.attacksPerSecond], [w.attacksPerSecond], { decimals: 2 }),
  );
  if (h.critChance !== null || w.critChance !== null)
    rows.push(
      row(
        'weapon',
        'crit',
        'Critical hit chance',
        h.critChance === null ? null : [h.critChance],
        w.critChance === null ? null : [w.critChance],
        { decimals: 2, unit: '%' },
      ),
    );
  return rows;
}

/** Every compared row of the hovered item against the worn one, by section. */
export function compareSides(h: Side, w: Side | null, data: GameData | null): StatRow[] {
  const rows: StatRow[] = [];
  for (const [k, text, unit] of DEFENCES) {
    const a = h.defences[k];
    const b = w?.defences[k];
    if (a === undefined && b === undefined) continue;
    rows.push(row('defences', k, text, a === undefined ? null : [a], b === undefined ? null : [b], { unit }));
  }
  if (h.weapon && w?.weapon) rows.push(...weaponRows(h.weapon, w.weapon));
  for (const [k, text] of REQUIREMENTS) {
    const a = h.requirements[k];
    const b = w?.requirements[k];
    if (!a && !b) continue;
    rows.push(row('requirements', `req-${k}`, text, a ? [a] : null, b ? [b] : null, { lower: true }));
  }
  for (const acc of aggregateMods(h, w, data))
    rows.push(row('mods', acc.key, acc.text, acc.hovered, acc.worn, { signed: acc.signed }));
  return rows;
}
