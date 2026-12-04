import type { ZoneIndex } from './route';
import type { PanelView, ProgressRecord, UserSteps } from './types';

/** Builds what the overlay shows from the route, the active record and the user steps. */
export function panelView(
  index: ZoneIndex | null,
  rec: ProgressRecord | null,
  userSteps: UserSteps,
  warnGap: number,
  problem: string | null = null,
): PanelView {
  const character = {
    name: rec?.character ?? null,
    className: rec?.characterClass ?? null,
    level: rec?.level ?? null,
  };
  if (!index) return { problem, character, zone: null, levelsBelow: null, next: null, act: null };

  const cur = rec?.current ?? null;
  const here = index.get(cur?.zoneKey ?? null);
  const anchor = here ?? index.get(rec?.lastZoneKey ?? null);
  const visited = rec?.visited ?? [];

  const zone = cur
    ? {
        name: cur.name,
        inRoute: here !== null,
        areaLevel: cur.areaLevel,
        facts: here?.facts ?? [],
        steps: here?.steps ?? [],
        userSteps: here ? (userSteps[here.key] ?? []) : [],
        extras: (here?.extras ?? []).map((e) => ({ ...e, done: rec?.extrasDone.includes(e.id) ?? false })),
      }
    : null;

  const gap =
    cur?.areaLevel !== null && cur?.areaLevel !== undefined && character.level !== null
      ? cur.areaLevel - character.level
      : null;
  const levelsBelow = here && !here.town && gap !== null && gap >= warnGap ? gap : null;

  const target = index.next(anchor?.key ?? null, visited);
  const next = target
    ? { name: target.name, waypoint: target.waypoint, actTitle: index.act(target.actId)?.title ?? '' }
    : null;

  const actRoute = anchor ? index.act(anchor.actId) : null;
  const act = actRoute
    ? { title: actRoute.title, levelText: actRoute.levelText, ...index.progress(actRoute.id, visited) }
    : null;

  return { problem, character, zone, levelsBelow, next, act };
}
