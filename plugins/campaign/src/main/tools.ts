import { z, type MainContext } from '@divbelt/plugin-api';
import type { ZoneIndex } from '../shared/route';
import type { PanelView, ProgressRecord } from '../shared/types';

const OPEN_MAX = 80;

/** What the campaign tool reads from the wired plugin. */
export interface CampaignToolDeps {
  /** Resolves when the route finished loading. */
  ready(): Promise<void>;
  view(): PanelView;
  index(): ZoneIndex | null;
  record(): ProgressRecord | null;
}

/** Registers the Campaign tool. */
export function addCampaignTools(ctx: MainContext, d: CampaignToolDeps): void {
  ctx.tool(
    {
      name: 'progress',
      title: 'Campaign progress',
      description:
        "The player's campaign progress from the game log: character and level, the current zone with its route steps, the next zone, zones visited per act, and the permanent rewards and side content in visited zones the player has not marked done (such as spirit, passive points and resistances).",
      input: z.object({}),
      access: 'read',
    },
    async () => {
      await d.ready();
      const v = d.view();
      const index = d.index();
      const rec = d.record();
      if (!index) return { problem: v.problem, character: v.character };
      const visited = rec?.visited ?? [];
      const done = new Set(rec?.extrasDone ?? []);
      const open = index.zones
        .filter((z) => visited.includes(z.key))
        .flatMap((z) =>
          z.extras
            .filter((e) => !done.has(e.id))
            .map((e) => ({
              zone: z.name,
              act: index.act(z.actId)?.title ?? '',
              kind: e.kind,
              reward: e.reward,
              how: e.how,
              optional: e.optional,
            })),
        );
      return {
        character: v.character,
        zone: v.zone && {
          name: v.zone.name,
          inRoute: v.zone.inRoute,
          areaLevel: v.zone.areaLevel,
          facts: v.zone.facts,
          steps: v.zone.steps,
          playerSteps: v.zone.userSteps,
          extras: v.zone.extras,
        },
        levelsBelowArea: v.levelsBelow,
        next: v.next,
        acts: index.route.acts.map((a) => ({
          title: a.title,
          levels: a.levelText,
          ...index.progress(a.id, visited),
        })),
        notDone: open.slice(0, OPEN_MAX),
        notDoneCount: open.length,
      };
    },
  );
}
