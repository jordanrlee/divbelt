import type { RouteFile, RouteFileAct, RouteFileZone, RouteLabels } from './types';

const LABEL_KEYS: Array<keyof RouteLabels> = ['town', 'waypoint', 'boss', 'actLevels'];
const AREA_ID = /^[A-Za-z0-9_]+$/;
const ACT_ID = /^[a-z0-9-]+$/;
const TEXT_MAX = 200;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= TEXT_MAX;

/** Checks a route file against the schema; keeps what is usable and lists every problem found. */
export function validateRoute(raw: unknown): { file: RouteFile | null; problems: string[] } {
  const problems: string[] = [];
  if (!isObject(raw)) return { file: null, problems: ['route file is not an object'] };
  if (raw.schema !== 1) problems.push(`unknown schema ${JSON.stringify(raw.schema)}`);
  if (typeof raw.language !== 'string' || !/^[a-z]{2}(-[A-Z]{2})?$/.test(raw.language))
    problems.push('language must be a code such as "en"');

  const labels = isObject(raw.labels) ? raw.labels : {};
  if (!isObject(raw.labels)) problems.push('labels missing');
  for (const k of LABEL_KEYS) if (!isText(labels[k])) problems.push(`label "${k}" missing or too long`);
  if (isText(labels.actLevels) && !(labels.actLevels.includes('{min}') && labels.actLevels.includes('{max}')))
    problems.push('label "actLevels" needs {min} and {max}');

  if (!Array.isArray(raw.acts) || raw.acts.length === 0) {
    problems.push('acts missing or empty');
    return { file: null, problems };
  }
  const seenActs = new Set<string>();
  const seenAreas = new Set<string>();
  const acts: RouteFileAct[] = [];
  raw.acts.forEach((a: unknown, i) => {
    const where = `act ${i + 1}`;
    if (!isObject(a)) return void problems.push(`${where} is not an object`);
    if (typeof a.id !== 'string' || !ACT_ID.test(a.id)) return void problems.push(`${where} has a bad id`);
    if (seenActs.has(a.id)) return void problems.push(`${where} repeats id "${a.id}"`);
    seenActs.add(a.id);
    if (!isText(a.title)) problems.push(`${where} has no title`);
    if (!Array.isArray(a.zones)) return void problems.push(`${where} has no zone list`);
    const zones: RouteFileZone[] = [];
    a.zones.forEach((z: unknown, j) => {
      const zw = `${where} zone ${j + 1}`;
      if (!isObject(z)) return void problems.push(`${zw} is not an object`);
      const ids = [z.area, ...(Array.isArray(z.also) ? z.also : [])];
      if (z.also !== undefined && !Array.isArray(z.also)) problems.push(`${zw} "also" is not a list`);
      if (!ids.every((id) => typeof id === 'string' && AREA_ID.test(id)))
        return void problems.push(`${zw} has a bad area id`);
      const dup = (ids as string[]).find((id) => seenAreas.has(id));
      if (dup) return void problems.push(`${zw} repeats area "${dup}"`);
      for (const id of ids as string[]) seenAreas.add(id);
      const steps = Array.isArray(z.steps) ? z.steps : [];
      if (z.steps !== undefined && !Array.isArray(z.steps)) problems.push(`${zw} steps is not a list`);
      const good = steps.filter(isText);
      if (good.length !== steps.length) problems.push(`${zw} has an empty or too long step`);
      const zone: RouteFileZone = { area: z.area as string, steps: good };
      if (ids.length > 1) zone.also = ids.slice(1) as string[];
      zones.push(zone);
    });
    acts.push({ id: a.id, title: isText(a.title) ? a.title : a.id, zones });
  });

  const usable =
    LABEL_KEYS.every((k) => isText(labels[k])) && acts.length > 0 && typeof raw.language === 'string';
  if (!usable) return { file: null, problems };
  return {
    file: { schema: 1, language: raw.language as string, labels: labels as unknown as RouteLabels, acts },
    problems,
  };
}
