import { EXTRA_KINDS, type ExtraKind, type ExtrasFile, type ExtrasFileEntry, type ZoneExtra } from './types';

/** Short names of the extra kinds, as the UI shows them. */
export const EXTRA_KIND_LABELS: Record<ExtraKind, string> = {
  spirit: 'Spirit',
  points: 'Passive points',
  resistance: 'Resistance',
  life: 'Life or mana',
  buff: 'Lasting bonus',
  gem: 'Gem',
  ascendancy: 'Ascendancy',
  secret: 'Secret',
  loot: 'Loot',
  unlock: 'Unlock',
};

const ID = /^[a-z0-9-]+$/;
const AREA_ID = /^[A-Za-z0-9_]+$/;
const REWARD_MAX = 100;
const HOW_MAX = 160;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const isKind = (v: unknown): v is ExtraKind => EXTRA_KINDS.includes(v as ExtraKind);
const isSource = (v: unknown): v is string => typeof v === 'string' && /^https:\/\/\S+$/.test(v);

/** Checks an extras file against the schema; keeps the good entries and lists every problem. */
export function validateExtras(raw: unknown): { file: ExtrasFile | null; problems: string[] } {
  const problems: string[] = [];
  if (!isObject(raw)) return { file: null, problems: ['extras file is not an object'] };
  if (raw.schema !== 1) problems.push(`unknown schema ${JSON.stringify(raw.schema)}`);
  if (typeof raw.language !== 'string' || !/^[a-z]{2}(-[A-Z]{2})?$/.test(raw.language))
    problems.push('language must be a code such as "en"');
  if (!isText(raw.gameVersion, 20)) problems.push('gameVersion missing');
  if (!Array.isArray(raw.extras)) {
    problems.push('extras missing');
    return { file: null, problems };
  }
  const seen = new Set<string>();
  const extras: ExtrasFileEntry[] = [];
  raw.extras.forEach((e: unknown, i) => {
    const where = `extra ${i + 1}`;
    if (!isObject(e)) return void problems.push(`${where} is not an object`);
    if (typeof e.id !== 'string' || !ID.test(e.id)) return void problems.push(`${where} has a bad id`);
    if (seen.has(e.id)) return void problems.push(`${where} repeats id "${e.id}"`);
    seen.add(e.id);
    const bad = [
      typeof e.zone === 'string' && AREA_ID.test(e.zone) ? null : 'zone',
      isKind(e.kind) ? null : 'kind',
      isText(e.reward, REWARD_MAX) ? null : 'reward',
      isText(e.how, HOW_MAX) ? null : 'how',
      typeof e.optional === 'boolean' ? null : 'optional',
      Array.isArray(e.sources) && e.sources.length > 0 && e.sources.every(isSource) ? null : 'sources',
    ].filter((f): f is string => f !== null);
    if (bad.length) return void problems.push(`${where} "${e.id}" has a bad ${bad.join(', ')}`);
    extras.push({
      id: e.id,
      zone: e.zone as string,
      kind: e.kind as ExtraKind,
      reward: e.reward as string,
      how: e.how as string,
      optional: e.optional as boolean,
      sources: e.sources as string[],
    });
  });
  if (typeof raw.language !== 'string') return { file: null, problems };
  return {
    file: {
      schema: 1,
      language: raw.language,
      gameVersion: isText(raw.gameVersion, 20) ? raw.gameVersion : '',
      extras,
    },
    problems,
  };
}

/** Groups the extras by zone key, without the sources the UI does not show. */
export function extrasByZone(file: ExtrasFile | null): Map<string, ZoneExtra[]> {
  const out = new Map<string, ZoneExtra[]>();
  for (const e of file?.extras ?? []) {
    const list = out.get(e.zone) ?? [];
    list.push({ id: e.id, kind: e.kind, reward: e.reward, how: e.how, optional: e.optional });
    out.set(e.zone, list);
  }
  return out;
}
