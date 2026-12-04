import type { Visibility } from '@divbelt/filter';
import { matchesSearch } from '@divbelt/core';
import { ToolError, z, type MainContext } from '@divbelt/plugin-api';
import type { BaseFilter, Layered } from '../shared/layers';
import { editCount, revertRule } from '../shared/profiles';
import { ICON_SHAPES, ICON_SIZES, NAMED_COLORS, soundPatch, VOLUME_MAX } from '../shared/style';
import { mergeMoves, tierFamilies } from '../shared/tiers';
import type { BaseOverride, Profile, RuleView, Status, StylePatch, TierPreview } from '../shared/types';
import { overview, ruleView } from '../shared/views';

const RULES_MAX = 60;
const OPERATORS = ['==', '=', '!=', '!', '<', '<=', '>', '>='] as const;
const VISIBILITIES = ['Show', 'Hide', 'Minimal'] as const;
const SIZES = ICON_SIZES.map((s) => s.label) as [string, ...string[]];
const PENDING =
  'Changes go into the active filter profile only. The filter file in the game folder changes only when the player opens the Loot filter page, reviews the changes and writes them.';

/** What the loot filter tools use from the wired plugin; every action is the one the page uses. */
export interface LootFilterToolDeps {
  status(): Promise<Status>;
  active(): Profile;
  save(p: Profile): void;
  layer(): Promise<{ base: BaseFilter; layered: Layered }>;
  /** Item base and currency names from game data; empty when game data did not load. */
  known(): Promise<Set<string>>;
  editRule(ref: unknown, change: { visibility?: unknown; style?: unknown; ranges?: unknown }): Promise<void>;
  setOverride(o: BaseOverride): void;
  proposeTiers(key: string): Promise<TierPreview>;
}

const rgba = z.array(z.number().int().min(0).max(255)).min(3).max(4);
const color = z.enum(NAMED_COLORS);

/** A style change in plain fields; null removes that part of the style. */
export const styleInput = z
  .object({
    text: rgba.nullable().optional().describe('Text color as [r, g, b] or [r, g, b, a]'),
    border: rgba.nullable().optional(),
    background: rgba.nullable().optional(),
    fontSize: z.number().int().min(1).max(45).nullable().optional(),
    sound: z
      .object({
        id: z.number().int().min(1).max(16),
        volume: z.number().int().min(0).max(VOLUME_MAX).default(VOLUME_MAX),
        positional: z.boolean().default(false),
      })
      .nullable()
      .optional()
      .describe('A built-in alert sound from 1 to 16; null removes every alert sound'),
    minimapIcon: z
      .object({ size: z.enum(SIZES), color, shape: z.enum(ICON_SHAPES) })
      .nullable()
      .optional(),
    beam: z
      .object({ color, temporary: z.boolean().default(false) })
      .nullable()
      .optional(),
  })
  .optional();

/** The filter keywords a style input sets or removes. */
export function stylePatch(s: z.infer<typeof styleInput>): StylePatch {
  const out: StylePatch = {};
  if (!s) return out;
  const nums = (v: number[] | null) => (v ? v.map(String) : null);
  if (s.text !== undefined) out.SetTextColor = nums(s.text);
  if (s.border !== undefined) out.SetBorderColor = nums(s.border);
  if (s.background !== undefined) out.SetBackgroundColor = nums(s.background);
  if (s.fontSize !== undefined) out.SetFontSize = s.fontSize === null ? null : [String(s.fontSize)];
  if (s.sound !== undefined)
    Object.assign(out, soundPatch(s.sound && { ...s.sound, kind: 'builtin', id: String(s.sound.id) }));
  if (s.minimapIcon !== undefined)
    out.MinimapIcon = s.minimapIcon && [
      ICON_SIZES.find((x) => x.label === s.minimapIcon!.size)!.value,
      s.minimapIcon.color,
      s.minimapIcon.shape,
    ];
  if (s.beam !== undefined) out.PlayEffect = s.beam && [s.beam.color, ...(s.beam.temporary ? ['Temp'] : [])];
  return out;
}

const rule = (v: RuleView) => ({
  index: v.ref.index,
  hash: v.ref.hash,
  line: v.line,
  category: v.category,
  label: v.label,
  visibility: v.visibility,
  commentedOut: v.disabled,
  continues: v.continues,
  conditions: v.conditions,
  numbers: v.ranges.map((r) => ({ at: r.at, keyword: r.keyword, operator: r.operator, value: r.value })),
  style: v.style,
  edited: v.edited,
});

/** Turns the page's messages, such as "Pick a base filter first.", into answers Claude sees. */
async function plain<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof Error && !(err instanceof ToolError)) throw new ToolError(err.message);
    throw err;
  }
}

/** Registers the Loot filter tools. */
export function addLootFilterTools(ctx: MainContext, d: LootFilterToolDeps): void {
  const ruleAt = async (index: number, hash: string) => {
    const { base, layered } = await plain(d.layer);
    if (base.refs[index]?.hash !== hash)
      throw new ToolError(
        `Rule ${index} is not the rule Claude read; the base filter changed. Call loot_filter_rules again.`,
      );
    return ruleView(base, layered, index);
  };

  ctx.tool(
    {
      name: 'status',
      title: 'Loot filter status',
      description: `The player's loot filter setup: the filter folder, the base filter, the active profile with its edits and per-base overrides, the file the profile writes, and the filter's categories with their rule counts. ${PENDING}`,
      input: z.object({}),
      access: 'read',
    },
    async () => {
      const st = await d.status();
      const p = d.active();
      const out = {
        folder: st.folder,
        problem: st.error,
        baseFilter: st.source,
        filters: st.files.map((f) => f.name),
        profile: { id: p.id, name: p.name, edits: editCount(p) },
        writesTo: st.target,
        overrides: p.overrides,
        tierMoves: p.moves.length,
      };
      if (!st.source || st.error) return out;
      const { base, layered } = await plain(d.layer);
      const o = overview(base, layered, p);
      return {
        ...out,
        rules: o.blocks,
        staleEdits: o.stale,
        categories: o.categories.map((c) => ({
          key: c.key,
          label: c.label,
          rules: c.count,
          edited: c.edited,
        })),
      };
    },
  );

  ctx.tool(
    {
      name: 'rules',
      title: 'Read loot filter rules',
      description:
        'Rules of the active profile\'s filter as the profile changes them: visibility, conditions, numbers that can change, and style. Give a category key from loot_filter_status, or words to search the rule labels and conditions, such as "Divine Orb" or "waystones". Each rule has an index and hash that the edit tools need.',
      input: z.object({
        category: z.string().max(200).optional(),
        search: z.string().max(80).optional(),
      }),
      access: 'read',
    },
    async ({ category, search }) => {
      if (!category && !search) throw new ToolError('Give a category or search words.');
      const { base, layered } = await plain(d.layer);
      const hits: RuleView[] = [];
      base.categories.forEach((c, i) => {
        if (category && c !== category) return;
        const v = ruleView(base, layered, i);
        if (!search || matchesSearch(search, v.label, v.category, ...v.conditions)) hits.push(v);
      });
      return { count: hits.length, rules: hits.slice(0, RULES_MAX).map(rule) };
    },
  );

  ctx.tool(
    {
      name: 'edit_rule',
      title: 'Change a loot filter rule',
      description: `Changes one rule: Show, Hide or Minimal, its style, or a number in a condition such as AreaLevel or WaystoneTier ("at" from loot_filter_rules). ${PENDING}`,
      input: z.object({
        index: z.number().int().min(0),
        hash: z.string().min(1).max(80),
        visibility: z.enum(VISIBILITIES).optional(),
        style: styleInput,
        numbers: z
          .array(
            z.object({
              at: z.number().int().min(0),
              operator: z.enum(OPERATORS),
              value: z.number().int().min(0).max(10_000),
            }),
          )
          .max(10)
          .optional(),
      }),
      access: 'change',
    },
    async ({ index, hash, visibility, style, numbers }) => {
      const before = await ruleAt(index, hash);
      for (const n of numbers ?? [])
        if (!before.ranges.some((r) => r.at === n.at))
          throw new ToolError(`Rule ${index} has no number at ${n.at}. loot_filter_rules lists them.`);
      await plain(() =>
        d.editRule(
          { index, hash },
          {
            visibility,
            style: style ? stylePatch(style) : undefined,
            ranges: numbers && Object.fromEntries(numbers.map((n) => [String(n.at), n])),
          },
        ),
      );
      return { rule: rule(await ruleAt(index, hash)) };
    },
  );

  ctx.tool(
    {
      name: 'revert_rule',
      title: 'Put a loot filter rule back',
      description: 'Removes every profile change to one rule, so it is as the base filter has it.',
      input: z.object({ index: z.number().int().min(0), hash: z.string().min(1).max(80) }),
      access: 'change',
      idempotent: true,
    },
    async ({ index, hash }) => {
      await ruleAt(index, hash);
      d.save(revertRule(d.active(), { index, hash }));
      return { rule: rule(await ruleAt(index, hash)) };
    },
  );

  ctx.tool(
    {
      name: 'set_base',
      title: 'Show or hide one item base',
      description: `Gives one item base, such as "Gold Ring" or "Exalted Orb", its own visibility (Show, Hide or Minimal; null keeps what the filter decides) and an optional style. The profile puts a copy for that base in front of every rule that could match it, so other bases keep the filter's rules. It replaces an earlier override of the same base. ${PENDING}`,
      input: z.object({
        baseType: z.string().min(1).max(80),
        visibility: z.enum(VISIBILITIES).nullable(),
        style: styleInput,
      }),
      access: 'change',
    },
    async ({ baseType, visibility, style }) => {
      const name = baseType.trim();
      if (/["\r\n]/.test(name)) throw new ToolError('A base name has no quotes or line breaks.');
      const known = await d.known();
      if (known.size && !known.has(name))
        throw new ToolError(`"${name}" is not an item base in the game data. Use the exact base name.`);
      const patch = stylePatch(style);
      if (!visibility && !Object.keys(patch).length) throw new ToolError('Give a visibility or a style.');
      d.setOverride({ baseType: name, visibility: visibility as Visibility | null, style: patch });
      return { override: d.active().overrides.find((o) => o.baseType === name) };
    },
  );

  ctx.tool(
    {
      name: 'remove_base',
      title: 'Remove an item base override',
      description: 'Removes the override of one item base, so the filter decides again.',
      input: z.object({ baseType: z.string().min(1).max(80) }),
      access: 'change',
      idempotent: true,
    },
    ({ baseType }) => {
      const p = d.active();
      if (!p.overrides.some((o) => o.baseType === baseType))
        throw new ToolError(`There is no override for "${baseType}".`);
      d.save({ ...p, overrides: p.overrides.filter((o) => o.baseType !== baseType) });
      return `Removed the override for "${baseType}".`;
    },
  );

  ctx.tool(
    {
      name: 'tier_prices',
      title: 'Price-based tier moves',
      description:
        "Without a category: the filter's tiered categories (such as currency and uniques) with their tiers. With a category: the bases whose poe.ninja price fits another tier, using the player's thresholds for that category on the Loot filter page.",
      input: z.object({ category: z.string().max(200).optional() }),
      access: 'read',
    },
    async ({ category }) => {
      if (!category) {
        const { base, layered } = await plain(d.layer);
        return tierFamilies(base, layered).map((f) => ({
          category: f.key,
          label: f.label,
          tiers: f.tiers.map((t) => ({ label: t.label, visibility: t.visibility, bases: t.bases.length })),
        }));
      }
      const p = await plain(() => d.proposeTiers(category));
      return {
        league: p.league,
        pricesFrom: new Date(p.fetchedAt).toISOString(),
        moves: p.proposals.map((m) => ({
          baseType: m.baseType,
          priceDivine: m.price,
          from: m.from.label,
          to: m.to.label,
        })),
        unpriced: p.unpriced.length,
        inSeveralTiers: p.ambiguous,
      };
    },
  );

  ctx.tool(
    {
      name: 'apply_tier_moves',
      title: 'Move bases to their price tier',
      description: `Moves the named bases to the tier loot_filter_tier_prices proposes for them now. ${PENDING}`,
      input: z.object({
        category: z.string().min(1).max(200),
        baseTypes: z.array(z.string().min(1).max(80)).min(1).max(200),
      }),
      access: 'change',
    },
    async ({ category, baseTypes }) => {
      const p = await plain(() => d.proposeTiers(category));
      const want = new Set(baseTypes);
      const chosen = p.proposals.filter((m) => want.has(m.baseType));
      const missing = baseTypes.filter((b) => !chosen.some((m) => m.baseType === b));
      if (!chosen.length) throw new ToolError('None of those bases has a proposed move now.');
      const prof = d.active();
      d.save({
        ...prof,
        moves: mergeMoves(
          prof.moves,
          chosen.map((m) => ({ baseType: m.baseType, from: m.from.ref, to: m.to.ref })),
        ),
      });
      return {
        moved: chosen.map((m) => ({ baseType: m.baseType, from: m.from.label, to: m.to.label })),
        notMoved: missing,
      };
    },
  );
}
