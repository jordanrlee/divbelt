import { ToolError, z, type MainContext } from '@divbelt/plugin-api';
import type { BuildChange, ChangeOp, SavedBuild } from '../shared/types';
import { KEY_STATS, statChanges } from './tools';

/** What the build-changing tools need from the wired plugin. */
export interface BuildToolDeps {
  /** The saved build by id, or the active build; throws a ToolError when there is none. */
  pick(id: string | undefined): SavedBuild;
  /** One Path of Building request on a saved build with its edits; throws a ToolError when live calculation is off. */
  run<T>(id: string, op: string, args?: Record<string, unknown>): Promise<T>;
  /** Adds changes after the build's own ones and recalculates; answers the new change ids. */
  keep(id: string, changes: Array<Omit<BuildChange, 'id'>>): number[];
  /** Removes one change; false when the build has no such change. */
  removeChange(id: string, changeId: number): boolean;
  /** The build's change list. */
  changes(id: string): BuildChange[];
}

interface TryAnswer {
  ok: boolean;
  results: Array<{ ok: boolean; result?: Record<string, unknown>; error?: string }>;
  before: Record<string, number>;
  after: Record<string, number>;
}

const idInput = z
  .string()
  .max(80)
  .optional()
  .describe('A saved build id from pob_list_builds; leave out for the active build');

const group = z.number().int().min(1).max(999).describe('1-based skill group from pob_list_skills');
const nodes = z
  .array(z.union([z.number().int(), z.string().min(1).max(80)]))
  .min(1)
  .max(60)
  .describe('Passive ids or exact names from pob_search_passives');
const itemText = z
  .string()
  .min(10)
  .max(20_000)
  .describe('Item text as the game or Path of Building copies it');

/** One change, as Claude passes it. */
export const changeInput = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('set_gem'),
    group,
    gem: z
      .number()
      .int()
      .min(1)
      .max(30)
      .optional()
      .describe('1-based gem in the group; leave out to add a gem'),
    name: z.string().min(1).max(80).optional().describe('Gem name; with gem, replaces that gem'),
    level: z.number().int().min(1).max(40).optional(),
    quality: z.number().int().min(0).max(50).optional(),
    enabled: z.boolean().optional(),
  }),
  z.object({ op: z.literal('remove_gem'), group, gem: z.number().int().min(1).max(30) }),
  z.object({
    op: z.literal('add_group'),
    gems: z.array(z.string().min(1).max(80)).min(1).max(12),
    label: z.string().max(80).optional(),
  }),
  z.object({ op: z.literal('remove_group'), group }),
  z.object({
    op: z.literal('set_group'),
    group,
    enabled: z.boolean().optional(),
    includeInFullDps: z.boolean().optional(),
    label: z.string().max(80).optional(),
  }),
  z.object({ op: z.literal('allocate'), nodes }),
  z.object({ op: z.literal('deallocate'), nodes }),
  z.object({
    op: z.literal('equip'),
    raw: itemText,
    slot: z
      .string()
      .max(40)
      .optional()
      .describe('Such as "Body Armour" or "Ring 2"; pob_list_items lists them'),
    normaliseQuality: z
      .boolean()
      .optional()
      .describe('Gear quality as a Path of Building paste sets it (20%)'),
  }),
  z.object({ op: z.literal('unequip'), slot: z.string().min(1).max(40) }),
]);

export type ChangeInput = z.infer<typeof changeInput>;

const CHANGES_HELP =
  'Each change has an "op": set_gem (add a gem by name, or change gem N: name, level, quality, on or off), remove_gem, add_group (gems by name), remove_group, set_group (on or off, in full DPS, label), allocate and deallocate (passives by id or exact name), equip (item text, optional slot), unequip (slot). Changes apply in order.';

const names = (list: unknown): string =>
  Array.isArray(list)
    ? list
        .map((x) => String((x as { node?: unknown }).node ?? ''))
        .filter(Boolean)
        .join(', ')
    : '';

const ids = (list: unknown): number[] =>
  Array.isArray(list) ? list.map((x) => Number((x as { id?: unknown }).id)).filter(Number.isInteger) : [];

/** The change to keep, with the passive ids Path of Building used and a label for the page. */
export function toChange(c: ChangeInput, result: Record<string, unknown> = {}): Omit<BuildChange, 'id'> {
  const { op, ...args } = c;
  const keep = (label: string, a: Record<string, unknown> = args) => ({ op: op as ChangeOp, args: a, label });
  switch (c.op) {
    case 'set_gem': {
      const gemName = String(result.name ?? c.name ?? `gem ${c.gem}`);
      const parts = [
        c.level !== undefined && `level ${c.level}`,
        c.quality !== undefined && `quality ${c.quality}`,
        c.enabled !== undefined && (c.enabled ? 'on' : 'off'),
      ].filter(Boolean);
      const what = c.gem === undefined ? `Add ${gemName}` : c.name ? `Gem ${c.gem}: ${gemName}` : gemName;
      return keep(`${what} in skill group ${c.group}${parts.length ? `, ${parts.join(', ')}` : ''}`);
    }
    case 'remove_gem': {
      const removed = (result.removed as { name?: string } | undefined)?.name ?? `gem ${c.gem}`;
      return keep(`Remove ${removed} from skill group ${c.group}`);
    }
    case 'add_group':
      return keep(`Add a skill group: ${c.gems.join(', ')}`);
    case 'remove_group':
      return keep(`Remove skill group ${c.group}${result.label ? ` (${String(result.label)})` : ''}`);
    case 'set_group': {
      const parts = [
        c.enabled !== undefined && (c.enabled ? 'on' : 'off'),
        c.includeInFullDps !== undefined && (c.includeInFullDps ? 'in full DPS' : 'not in full DPS'),
        c.label !== undefined && `label "${c.label}"`,
      ].filter(Boolean);
      return keep(`Skill group ${c.group}: ${parts.join(', ') || 'no change'}`);
    }
    case 'allocate': {
      const done = ids(result.allocated);
      return keep(
        `Allocate ${names(result.allocated) || c.nodes.join(', ')}`,
        done.length ? { nodes: done } : args,
      );
    }
    case 'deallocate': {
      const done = ids(result.deallocated);
      return keep(
        `Free ${names(result.deallocated) || c.nodes.join(', ')}`,
        done.length ? { nodes: done } : args,
      );
    }
    case 'equip':
      return keep(
        `Equip ${String(result.name ?? 'an item')} in ${String(result.slot ?? c.slot ?? 'a slot')}`,
        {
          ...args,
          slot: result.slot ?? c.slot,
        },
      );
    case 'unequip':
      return keep(`Remove the item in ${String(result.slot ?? c.slot)}`);
  }
}

const toLua = (c: ChangeInput) => {
  const { op, ...args } = c;
  return { op, args };
};

/** Registers the tools that read and change gems, skill groups, passives and items. */
export function addBuildTools(ctx: MainContext, d: BuildToolDeps): void {
  const tryChanges = async (id: string, list: ChangeInput[]) => {
    const r = await d.run<TryAnswer>(id, 'try_changes', { changes: list.map(toLua) });
    return {
      ...r,
      changed: statChanges(r.before, r.after, KEY_STATS),
      results: r.results.map((x, i) => ({ op: list[i]!.op, ...x })),
    };
  };

  ctx.tool(
    {
      name: 'list_skills',
      title: 'List skill groups',
      description:
        "The skill groups of a build with their gems (name, level, quality, support or not, on or off), which group is the main skill, and the build's changes.",
      input: z.object({ id: idInput }),
      access: 'read',
    },
    async ({ id }) => {
      const b = d.pick(id);
      return { id: b.id, groups: await d.run(b.id, 'list_skills'), changes: d.changes(b.id) };
    },
  );

  ctx.tool(
    {
      name: 'search_passives',
      title: 'Search passives',
      description:
        'Passive tree nodes whose name or text has the words given, with id, type, whether allocated, and the points to reach them. Allocated ones come first, then the nearest.',
      input: z.object({
        id: idInput,
        query: z.string().max(80).default(''),
        type: z.enum(['Normal', 'Notable', 'Keystone', 'Socket']).optional(),
        allocated: z.boolean().optional(),
        maxDistance: z
          .number()
          .int()
          .min(1)
          .max(60)
          .optional()
          .describe('Most points to reach an unallocated passive'),
        limit: z.number().int().min(1).max(100).default(40),
      }),
      access: 'read',
    },
    async ({ id, ...args }) => d.run(d.pick(id).id, 'search_nodes', args),
  );

  const statInput = z
    .string()
    .max(60)
    .optional()
    .describe(
      `A stat name such as "Life", "TotalEHP", "CombinedDPS" or "Minion:CombinedDPS" (a minion skill's numbers start with "Minion:"). Leave out for damage: Full DPS, else the main skill's DPS, else its minions' DPS; the answer names the stat used.`,
    );

  ctx.tool(
    {
      name: 'rank_passives',
      title: 'Rank passives',
      description:
        'Ranks passives by the change of one stat, with Path of Building\'s fast calculator; the build does not change. Mode "add": unallocated passives within reach, counting their path. Mode "remove": allocated passives with what depends on them, the weakest first.',
      input: z.object({
        id: idInput,
        stat: statInput,
        mode: z.enum(['add', 'remove']).default('add'),
        maxDistance: z.number().int().min(1).max(20).default(6),
        type: z.enum(['Normal', 'Notable', 'Keystone']).optional(),
        perPoint: z.boolean().default(true).describe('Sort by change per point, or by the whole change'),
        top: z.number().int().min(1).max(50).default(20),
      }),
      access: 'read',
    },
    async ({ id, ...args }) => d.run(d.pick(id).id, 'rank_nodes', args),
  );

  ctx.tool(
    {
      name: 'rank_supports',
      title: 'Rank support gems',
      description:
        'Ranks support gems by the change of one stat when added to a skill group, or when replacing one gem; the build does not change. It does not check socket limits or gem requirements.',
      input: z.object({
        id: idInput,
        group: group.optional().describe('Leave out for the main skill group'),
        stat: statInput,
        replaceGem: z
          .number()
          .int()
          .min(1)
          .max(30)
          .optional()
          .describe('Gem index to replace instead of adding'),
        candidates: z.array(z.string().min(1).max(80)).max(60).optional().describe('Only these gems'),
        top: z.number().int().min(1).max(40).default(15),
      }),
      access: 'read',
    },
    async ({ id, ...args }) => d.run(d.pick(id).id, 'rank_supports', args),
  );

  ctx.tool(
    {
      name: 'list_items',
      title: 'List worn items',
      description:
        'The item in each slot of the build, with name, rarity and base, and the empty slots. Pass raw for the item text.',
      input: z.object({ id: idInput, raw: z.boolean().default(false) }),
      access: 'read',
    },
    async ({ id, raw }) => d.run(d.pick(id).id, 'list_items', { raw }),
  );

  ctx.tool(
    {
      name: 'compare_item',
      title: 'Compare an item in the build',
      description:
        "Puts item text into each slot it fits, with Path of Building's fast calculator, and answers the key stats that change; the build does not change.",
      input: z.object({
        id: idInput,
        text: itemText,
        slot: z.string().max(40).optional(),
        normaliseQuality: z.boolean().default(false),
      }),
      access: 'read',
    },
    async ({ id, text, slot, normaliseQuality }) => {
      const r = await d.run<{
        name: string;
        slots: Array<{
          slot: string;
          replacing?: string;
          before: Record<string, number>;
          after: Record<string, number>;
        }>;
      }>(d.pick(id).id, 'compare_item', { raw: text, slot, normaliseQuality });
      return {
        name: r.name,
        slots: r.slots.map((s) => ({
          slot: s.slot,
          replacing: s.replacing ?? null,
          changed: statChanges(s.before, s.after, KEY_STATS),
        })),
      };
    },
  );

  ctx.tool(
    {
      name: 'what_if',
      title: 'Try changes',
      description: `Tries changes on a build and answers each result and every key stat that changed; nothing is kept. ${CHANGES_HELP}`,
      input: z.object({ id: idInput, changes: z.array(changeInput).min(1).max(20) }),
      access: 'read',
    },
    async ({ id, changes }) => {
      const r = await tryChanges(d.pick(id).id, changes);
      return { ok: r.ok, results: r.results, changed: r.changed };
    },
  );

  ctx.tool(
    {
      name: 'change_build',
      title: 'Change a build',
      description: `Makes changes to a saved build and keeps them, after Path of Building checked each one. The page shows them; the player can remove each one or put the build back as imported. When one change fails, nothing is kept. ${CHANGES_HELP}`,
      input: z.object({ id: idInput, changes: z.array(changeInput).min(1).max(20) }),
      access: 'change',
    },
    async ({ id, changes }) => {
      const b = d.pick(id);
      const r = await tryChanges(b.id, changes);
      if (!r.ok) {
        const failed = r.results
          .map((x, i) => (x.ok ? null : `change ${i + 1} (${x.op}): ${x.error}`))
          .filter(Boolean)
          .join('; ');
        throw new ToolError(`Nothing was kept. ${failed}`);
      }
      const kept = d.keep(
        b.id,
        changes.map((c, i) => toChange(c, r.results[i]!.result)),
      );
      return {
        id: b.id,
        kept: kept.map((cid, i) => ({ changeId: cid, ...r.results[i] })),
        changed: r.changed,
      };
    },
  );

  ctx.tool(
    {
      name: 'remove_change',
      title: 'Remove a change',
      description:
        'Removes one kept change from a build by its change id (pob_list_skills lists them); the later changes stay. A later change that needed it shows as failed.',
      input: z.object({ id: idInput, changeId: z.number().int().min(1) }),
      access: 'change',
    },
    ({ id, changeId }) => {
      const b = d.pick(id);
      if (!d.removeChange(b.id, changeId)) throw new ToolError(`The build has no change ${changeId}.`);
      return `Removed change ${changeId}.`;
    },
  );
}
