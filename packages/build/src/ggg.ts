import { gggSlot } from './slots';
import type { BuildGem, BuildItem, BuildSkill, BuildSnapshot, SlotId } from './types';
import { BuildParseError } from './pob';

interface GggProperty {
  name?: string;
  values?: Array<[string, number]>;
}

interface GggItem {
  inventoryId?: string;
  x?: number;
  frameType?: number;
  rarity?: string;
  name?: string;
  typeLine?: string;
  baseType?: string;
  ilvl?: number;
  properties?: GggProperty[];
  requirements?: GggProperty[];
  implicitMods?: string[];
  explicitMods?: string[];
  craftedMods?: string[];
  fracturedMods?: string[];
  desecratedMods?: string[];
  enchantMods?: string[];
  runeMods?: string[];
  corrupted?: boolean;
  support?: boolean;
  socketedItems?: GggItem[];
}

interface GggCharacter {
  name?: string;
  class?: string;
  league?: string;
  level?: number;
  equipment?: GggItem[];
  jewels?: GggItem[];
  skills?: GggItem[];
  passives?: { hashes?: number[] };
}

const FRAMES: BuildItem['rarity'][] = ['Normal', 'Magic', 'Rare', 'Unique'];

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

/** "Name: value" for a GGG property, with its values filled into "{0}" places when present. */
function propertyLine(p: GggProperty): string | null {
  if (!p.name) return null;
  const values = (p.values ?? []).map((v) => v[0]);
  if (/\{\d\}/.test(p.name)) return p.name.replace(/\{(\d)\}/g, (_m, i: string) => values[Number(i)] ?? '');
  return values.length ? `${p.name}: ${values.join(', ')}` : p.name;
}

/** Reads one item of the GGG character API. */
export function parseGggItem(it: GggItem): BuildItem {
  const named = it.rarity ? FRAMES.find((r) => r.toLowerCase() === it.rarity!.toLowerCase()) : undefined;
  const rarity = named ?? FRAMES[it.frameType ?? -1] ?? 'Unknown';
  const props = (it.properties ?? []).map(propertyLine).filter((l): l is string => !!l);
  const quality = props.map((l) => /^Quality:\s*\+?(\d+)/.exec(l)).find(Boolean);
  const level = (it.requirements ?? []).find((r) => r.name === 'Level')?.values?.[0]?.[0];
  return {
    rarity,
    name: it.name ?? '',
    base: it.baseType ?? it.typeLine ?? '',
    itemLevel: typeof it.ilvl === 'number' ? it.ilvl : null,
    quality: quality ? Number(quality[1]) : null,
    levelReq: level ? Number(level) : null,
    properties: props.filter((l) => /:/.test(l) && !/^Quality:/.test(l)),
    implicits: strings(it.implicitMods),
    explicits: [
      ...strings(it.fracturedMods),
      ...strings(it.explicitMods),
      ...strings(it.desecratedMods),
      ...strings(it.craftedMods),
    ],
    enchants: strings(it.enchantMods),
    runes: strings(it.runeMods),
    socketed: (it.socketedItems ?? [])
      .filter((s) => !s.support)
      .map((s) => s.baseType ?? s.typeLine ?? '')
      .filter(Boolean),
    corrupted: !!it.corrupted,
    raw: JSON.stringify(it),
  };
}

const propertyValue = (it: GggItem, name: string): string | undefined =>
  it.properties?.find((p) => p.name === name)?.values?.[0]?.[0];

/** One gem of the GGG character API; supports are the gems socketed in a skill gem. */
function gggGem(it: GggItem, support: boolean): BuildGem {
  return {
    name: it.baseType ?? it.typeLine ?? '',
    skillId: '',
    level: Number(/\d+/.exec(propertyValue(it, 'Level') ?? '')?.[0] ?? 1),
    quality: Number(/\d+/.exec(propertyValue(it, 'Quality') ?? '')?.[0] ?? 0),
    enabled: true,
    support: support || !!it.support,
  };
}

/** Skill gems of a PoE2 character, each with the supports socketed in it. */
const gggSkills = (list: GggItem[] | undefined): BuildSkill[] =>
  (Array.isArray(list) ? list : [])
    .filter((it) => it && (it.baseType || it.typeLine))
    .map((it) => ({
      label: '',
      enabled: true,
      source: '',
      gems: [gggGem(it, false), ...(it.socketedItems ?? []).map((s) => gggGem(s, true))],
    }));

/** Reads a character from the GGG character API JSON, with or without its "character" wrapper. */
export function parseGggCharacter(json: string, origin = 'Path of Exile character'): BuildSnapshot {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new BuildParseError('This is not character JSON.');
  }
  const wrapped = (data as { character?: GggCharacter })?.character;
  const c = (wrapped ?? data) as GggCharacter;
  if (!c || typeof c !== 'object' || typeof c.name !== 'string')
    throw new BuildParseError('The JSON has no character in it.');
  const equipment: Partial<Record<SlotId, BuildItem>> = {};
  for (const it of c.equipment ?? []) {
    const slot = gggSlot(it.inventoryId ?? '', it.x ?? 0);
    if (slot) equipment[slot] = parseGggItem(it);
  }
  const hashes = (c.passives?.hashes ?? []).filter((n) => Number.isInteger(n));
  const jewels = (Array.isArray(c.jewels) ? c.jewels : []).map((it) => ({
    nodeId: null,
    item: parseGggItem(it),
  }));
  return {
    source: 'ggg',
    origin,
    character: c.name,
    ...(typeof c.league === 'string' && c.league ? { league: c.league } : {}),
    className: c.class ?? '',
    ascendancy: '',
    level: Number(c.level) || 1,
    stats: {},
    equipment,
    jewels,
    tree: hashes.length ? { version: '', classId: 0, ascendancyId: 0, nodes: hashes } : null,
    skills: gggSkills(c.skills),
    notes: '',
    importedAt: Date.now(),
  };
}
