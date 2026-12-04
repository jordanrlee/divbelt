import { RESISTS, STAT_GROUPS, statLabel, type BuildItem, type BuildSnapshot } from '@divbelt/build';
import { matchesSearch } from '@divbelt/core';
import { quoted, ToolError, z, type MainContext } from '@divbelt/plugin-api';
import type { EditPatch } from '../shared/edits';
import { cleanNotes } from '../shared/stats';
import type { ActionResult, LiveView, PobState, SavedBuild } from '../shared/types';

/** What the tools need from the wired plugin; every action is the one the page uses. */
export interface PobToolDeps {
  state(): PobState;
  get(id: string): SavedBuild | null;
  /** The view after every waiting run of the build ended; throws a ToolError when there is none. */
  liveView(id: string): Promise<LiveView>;
  edit(id: string, patch: EditPatch): ActionResult;
  resetEdits(id: string): ActionResult;
  activate(id: string): ActionResult;
  importText(text: string): Promise<ActionResult>;
}

/** The stats every answer shows: the page's tiles and the resistances. */
export const KEY_STATS: string[] = [
  ...STAT_GROUPS.flatMap((g) => g.tiles.map((t) => t.key)),
  ...RESISTS.map((r) => r.key),
];

const round = (n: number) => (Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 100) / 100);

/** Stats with their value as imported and the change, for the keys given. */
export function statTable(
  view: Pick<LiveView, 'stats' | 'base'>,
  keys: string[],
): Array<{ stat: string; label: string; now: number; imported: number | null; change: number | null }> {
  return keys
    .filter((k) => view.stats[k] !== undefined)
    .map((k) => {
      const now = view.stats[k]!;
      const base = view.base[k];
      return {
        stat: k,
        label: statLabel(k),
        now: round(now),
        imported: base === undefined ? null : round(base),
        change: base === undefined ? null : round(now - base),
      };
    });
}

/** Only the stats that moved, for the answer of an edit. */
export function statChanges(before: Record<string, number>, after: Record<string, number>, keys: string[]) {
  return keys
    .filter(
      (k) => after[k] !== undefined && before[k] !== undefined && Math.abs(after[k]! - before[k]!) > 1e-9,
    )
    .map((k) => ({
      stat: k,
      label: statLabel(k),
      before: round(before[k]!),
      after: round(after[k]!),
      change: round(after[k]! - before[k]!),
    }));
}

const item = (slot: string, i: BuildItem) => ({
  slot,
  name: i.name,
  base: i.base,
  rarity: i.rarity,
  quality: i.quality,
  properties: i.properties,
  enchants: i.enchants,
  runes: i.runes,
  implicits: i.implicits,
  explicits: i.explicits,
  corrupted: i.corrupted,
});

const describeBuild = (b: BuildSnapshot) => ({
  character: b.character,
  className: b.className,
  ascendancy: b.ascendancy,
  level: b.level,
  league: b.league ?? null,
  storedStats: statTable({ stats: b.stats, base: {} }, KEY_STATS).map((s) => ({
    stat: s.stat,
    label: s.label,
    value: s.now,
  })),
  equipment: Object.entries(b.equipment).flatMap(([slot, i]) => (i ? [item(slot, i)] : [])),
  skills: b.skills.map((s, n) => ({
    group: n + 1,
    label: s.label,
    enabled: s.enabled,
    gems: s.gems.map((g) => ({
      name: g.name,
      level: g.level,
      quality: g.quality,
      support: g.support,
      enabled: g.enabled,
    })),
  })),
  passives: b.tree?.nodes.length ?? 0,
  notes: b.notes ? quoted('build notes from the build author', cleanNotes(b.notes)) : null,
});

const idInput = z
  .string()
  .max(80)
  .optional()
  .describe('A saved build id from pob_list_builds; leave out for the active build');

/** The saved build by id, or the active build; a ToolError says what to pass instead. */
export const picker =
  (d: Pick<PobToolDeps, 'state' | 'get'>) =>
  (id: string | undefined): SavedBuild => {
    const st = d.state();
    const key = id ?? st.activeId;
    if (!key)
      throw new ToolError('No saved build is the active build. Pass a build id from pob_list_builds.');
    const b = d.get(key);
    if (!b) throw new ToolError(`There is no saved build "${key}". pob_list_builds lists them.`);
    return b;
  };

/** Registers the Path of Building tools. */
export function addPobTools(ctx: MainContext, d: PobToolDeps): void {
  const pick = picker(d);
  const done = (r: ActionResult) => {
    if (!r.ok) throw new ToolError(r.message);
    return r;
  };

  ctx.tool(
    {
      name: 'list_builds',
      title: 'List saved builds',
      description:
        'The Path of Building builds saved in DivBelt (Path of Exile 2), which one is the active build of every tool, and whether live calculation with the installed Path of Building PoE2 is set up.',
      input: z.object({}),
      access: 'read',
    },
    () => {
      const st = d.state();
      return {
        activeId: st.activeId,
        liveCalculation: {
          setUp: st.enabled,
          phase: st.engine.phase,
          pobVersion: st.engine.version,
          message: st.engine.message,
        },
        builds: st.builds.map((b) => ({
          id: b.id,
          name: b.name,
          className: b.className,
          ascendancy: b.ascendancy,
          level: b.level,
          origin: b.origin,
          importedAt: new Date(b.importedAt).toISOString(),
        })),
      };
    },
  );

  ctx.tool(
    {
      name: 'get_build',
      title: 'Read a build',
      description:
        'One saved build in full: class, level, the stats Path of Building stored, every worn item with its mods, the skill groups with their gems, and the notes.',
      input: z.object({ id: idInput }),
      access: 'read',
    },
    ({ id }) => {
      const b = pick(id);
      return { id: b.id, name: b.name, ...describeBuild(b.build) };
    },
  );

  ctx.tool(
    {
      name: 'live_stats',
      title: 'Live stats',
      description:
        'Path of Building PoE2\'s own live numbers for a build with its edits: key stats with the value as imported and the change, the best DPS of each skill group, the main skill and the level. Pass `search` to find any other stat by words, such as "fire damage".',
      input: z.object({
        id: idInput,
        search: z.string().max(80).optional().describe('Words a stat name must have; answers up to 60 stats'),
      }),
      access: 'read',
    },
    async ({ id, search }) => {
      const b = pick(id);
      const v = await d.liveView(b.id);
      const keys = search
        ? Object.keys(v.stats)
            .filter((k) => matchesSearch(search, k, statLabel(k)))
            .sort()
            .slice(0, 60)
        : KEY_STATS;
      return {
        id: b.id,
        name: b.name,
        engine: v.engine,
        level: v.level,
        mainGroup: v.mainGroup,
        mainSkill: v.mainSkill,
        groups: v.groups,
        stats: statTable(v, keys),
        skillDps: search ? undefined : v.skillDps,
        edits: v.edits,
        changeErrors: v.changeErrors,
      };
    },
  );

  ctx.tool(
    {
      name: 'config_options',
      title: 'Configuration options',
      description:
        'The configuration options Path of Building shows for the build (such as enemy conditions and buffs), with their kind, value and choices. Use a var name with pob_edit to change one.',
      input: z.object({ id: idInput, search: z.string().max(80).optional() }),
      access: 'read',
    },
    async ({ id, search }) => {
      const b = pick(id);
      const v = await d.liveView(b.id);
      const hits = v.config.filter((c) => !search || matchesSearch(search, c.var, c.label, c.section));
      return { id: b.id, count: hits.length, options: hits.slice(0, 120) };
    },
  );

  ctx.tool(
    {
      name: 'edit',
      title: 'Edit a build',
      description:
        'Changes the level, the main skill group and active skill, or configuration options of a saved build, like the Path of Building page does. Path of Building recalculates; the answer lists every key stat that changed. null puts a value back as imported. The page shows the change, and "Put back as imported" undoes it.',
      input: z.object({
        id: idInput,
        level: z.number().int().min(1).max(100).nullable().optional(),
        mainGroup: z.number().int().min(1).max(999).nullable().optional().describe('1-based skill group'),
        mainSkill: z
          .number()
          .int()
          .min(1)
          .max(99)
          .nullable()
          .optional()
          .describe('1-based active skill inside the group'),
        config: z
          .record(z.string().max(80), z.union([z.boolean(), z.number(), z.string().max(80), z.null()]))
          .optional()
          .describe('Option var names from pob_config_options, with their new value'),
      }),
      access: 'change',
    },
    async ({ id, ...patch }) => {
      const b = pick(id);
      const before = await d.liveView(b.id);
      done(d.edit(b.id, patch));
      const after = await d.liveView(b.id);
      return { id: b.id, edits: after.edits, changed: statChanges(before.stats, after.stats, KEY_STATS) };
    },
  );

  ctx.tool(
    {
      name: 'reset_edits',
      title: 'Put a build back as imported',
      description: 'Removes every edit of a saved build, as "Put back as imported" on the page does.',
      input: z.object({ id: idInput }),
      access: 'change',
      idempotent: true,
    },
    ({ id }) => done(d.resetEdits(pick(id).id)).message,
  );

  ctx.tool(
    {
      name: 'set_active',
      title: 'Set the active build',
      description:
        'Makes a saved build the active build of every DivBelt tool, such as item compare and upgrades.',
      input: z.object({ id: z.string().min(1).max(80) }),
      access: 'change',
      idempotent: true,
    },
    ({ id }) => done(d.activate(id)).message,
  );

  ctx.tool(
    {
      name: 'import',
      title: 'Import a build',
      description:
        'Imports a Path of Building PoE2 code or a build link (pobb.in, maxroll.gg/poe2/pob, poe.ninja/poe2/pob, poe2db.tw/pob, Pastebin, Rentry), saves it and makes it the active build.',
      input: z.object({ text: z.string().min(1).max(200_000) }),
      access: 'change',
    },
    async ({ text }) => {
      const r = done(await d.importText(text));
      return { id: r.id, message: r.message };
    },
  );
}
