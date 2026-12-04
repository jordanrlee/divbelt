import type { RawWorldArea } from '@divbelt/data';
import type { Route, RouteAct, RouteFile, RouteZone, ZoneExtra } from './types';

/** Joins the route file with game data and extras; zones missing from the data are left out and reported. */
export function buildRoute(
  file: RouteFile,
  areas: ReadonlyMap<string, RawWorldArea>,
  extras: ReadonlyMap<string, ZoneExtra[]> = new Map(),
): { route: Route; problems: string[] } {
  const problems: string[] = [];
  const acts: RouteAct[] = [];
  for (const a of file.acts) {
    const zones: RouteZone[] = [];
    for (const z of a.zones) {
      const area = areas.get(z.area);
      if (!area) {
        problems.push(`area "${z.area}" in ${a.id} is not in the game data`);
        continue;
      }
      const areaIds = [z.area, ...(z.also ?? []).filter((id) => areas.has(id))];
      const boss = (area.bosses?.length ?? 0) > 0;
      const facts = [
        area.is_town ? file.labels.town : null,
        area.has_waypoint ? file.labels.waypoint : null,
        boss ? file.labels.boss : null,
      ].filter((f): f is string => f !== null);
      zones.push({
        key: z.area,
        areaIds,
        name: area.name.trim(),
        actId: a.id,
        areaLevel: area.area_level,
        waypoint: area.has_waypoint,
        town: area.is_town,
        boss,
        facts,
        steps: z.steps ?? [],
        extras: extras.get(z.area) ?? [],
      });
    }
    if (zones.length === 0) continue;
    const field = zones.filter((z) => !z.town).map((z) => z.areaLevel);
    const levels = field.length ? { min: Math.min(...field), max: Math.max(...field) } : null;
    acts.push({
      id: a.id,
      title: a.title,
      zones,
      levels,
      levelText: levels
        ? file.labels.actLevels.replace('{min}', String(levels.min)).replace('{max}', String(levels.max))
        : null,
    });
  }
  const keys = new Set(acts.flatMap((a) => a.zones.map((z) => z.key)));
  for (const [zone, list] of extras)
    if (!keys.has(zone))
      problems.push(
        `extras ${list.map((e) => e.id).join(', ')} name zone "${zone}", which is not in the route`,
      );
  return { route: { language: file.language, acts }, problems };
}

/** Finds route zones by area id, or by name when the log gave no area id. */
export class ZoneIndex {
  private readonly byId = new Map<string, RouteZone>();
  private readonly byName = new Map<string, RouteZone>();
  private readonly order = new Map<string, number>();
  readonly zones: RouteZone[];

  constructor(readonly route: Route) {
    this.zones = route.acts.flatMap((a) => a.zones);
    this.zones.forEach((z, i) => {
      this.order.set(z.key, i);
      for (const id of z.areaIds) this.byId.set(id, z);
      const name = z.name.toLowerCase();
      if (!this.byName.has(name)) this.byName.set(name, z);
    });
  }

  find(areaId: string | null | undefined, name: string): RouteZone | null {
    if (areaId) return this.byId.get(areaId) ?? null;
    return this.byName.get(name.trim().toLowerCase()) ?? null;
  }

  get(key: string | null): RouteZone | null {
    if (key === null) return null;
    const i = this.order.get(key);
    return i === undefined ? null : this.zones[i]!;
  }

  act(actId: string): RouteAct | null {
    return this.route.acts.find((a) => a.id === actId) ?? null;
  }

  /**
   * The zone to go to next: the first unvisited zone after this one in its act, else an earlier
   * unvisited zone of the act, else the first zone of the next act. Towns are never the target.
   */
  next(fromKey: string | null, visited: readonly string[]): RouteZone | null {
    const from = this.get(fromKey);
    if (!from) return this.zones.find((z) => !z.town && !visited.includes(z.key)) ?? null;
    const act = this.act(from.actId)!;
    const at = act.zones.findIndex((z) => z.key === from.key);
    const open = (z: RouteZone) => !z.town && z.key !== from.key && !visited.includes(z.key);
    const ahead = act.zones.slice(at + 1).find(open) ?? act.zones.slice(0, at).find(open);
    if (ahead) return ahead;
    const nextAct = this.route.acts[this.route.acts.indexOf(act) + 1];
    return nextAct?.zones.find((z) => !z.town) ?? null;
  }

  /** Zones visited out of all zones of the act, towns not counted. */
  progress(actId: string, visited: readonly string[]): { visited: number; total: number } {
    const zones = (this.act(actId)?.zones ?? []).filter((z) => !z.town);
    return { visited: zones.filter((z) => visited.includes(z.key)).length, total: zones.length };
  }
}
