import { currency, omen, type CurrencyDef, type OmenDef, type OmenEffect, type Requirement } from './catalog';
import { BONE_PART, type CraftData } from './data';
import {
  AFFIXES,
  type ActionInput,
  type Affix,
  type CraftBase,
  type CraftMod,
  type CraftRarity,
  type HiddenMod,
  type ItemMod,
  type ItemState,
  type Lord,
} from './types';

/** The reason an essence action gives before an essence is picked. */
export const PICK_ESSENCE = 'Pick the essence.';

/** Most mods per side for each rarity. */
export const AFFIX_LIMIT: Readonly<Record<CraftRarity, number>> = { normal: 0, magic: 1, rare: 3, unique: 0 };

export interface RemoveRule {
  count: number;
  side: Affix | null;
  desecratedOnly: boolean;
  lowest: boolean;
  /** Takes only mods whose removal leaves room for at least one of these mods. */
  makeRoom?: CraftMod[];
}

/** What one action does once its omens are applied. */
export interface Effect {
  def: CurrencyDef;
  omens: OmenDef[];
  remove: RemoveRule | null;
  rarity: CraftRarity | null;
  /** The essence mods; the action adds one of those that fit, each with the same chance. */
  fixed: CraftMod[] | null;
  /** One entry per new mod: the side it must take, or null for either. */
  add: { sides: Array<Affix | null>; minLevel: number } | null;
  desecrate: { side: Affix | null; hidden: HiddenMod } | null;
  fracture: boolean;
  reroll: boolean;
  reveal: { lord: Lord | null; echo: boolean } | null;
  notes: string[];
}

export const sideCount = (mods: readonly ItemMod[], affix: Affix): number =>
  mods.filter((m) => m.affix === affix).length;

/** Mod groups the item has; an unrevealed mod has none yet. */
export function takenGroups(data: CraftData, mods: readonly ItemMod[]): Set<string> {
  const out = new Set<string>();
  for (const m of mods) for (const g of (m.modId && data.mod(m.modId)?.groups) || []) out.add(g);
  return out;
}

export const modLevel = (data: CraftData, m: ItemMod): number =>
  m.modId ? (data.mod(m.modId)?.level ?? 0) : Number.POSITIVE_INFINITY;

/** True when the mod has a free slot on its side and no group the mods already have. */
export function fits(data: CraftData, mods: readonly ItemMod[], mod: CraftMod, rarity: CraftRarity): boolean {
  const groups = takenGroups(data, mods);
  return sideCount(mods, mod.affix) < AFFIX_LIMIT[rarity] && !mod.groups.some((g) => groups.has(g));
}

/** Indices of the mods a removal may take. */
export function removable(data: CraftData, mods: readonly ItemMod[], rule: RemoveRule): number[] {
  let idx = mods
    .map((m, i) => ({ m, i }))
    .filter(({ m }) => !m.fractured)
    .filter(({ m }) => !rule.side || m.affix === rule.side)
    .filter(({ m }) => !rule.desecratedOnly || m.desecrated)
    .map(({ i }) => i);
  if (rule.makeRoom) {
    const room = rule.makeRoom;
    idx = idx.filter((i) => {
      const rest = mods.filter((_m, j) => j !== i);
      return room.some((mod) => fits(data, rest, mod, 'rare'));
    });
  }
  if (rule.lowest && idx.length) {
    const low = Math.min(...idx.map((i) => modLevel(data, mods[i]!)));
    idx = idx.filter((i) => modLevel(data, mods[i]!) === low);
  }
  return idx;
}

/** Indices of the mods a fracturing orb may fracture. */
export const fracturable = (mods: readonly ItemMod[]): number[] =>
  mods.map((m, i) => (!m.desecrated && !m.fractured && m.modId ? i : -1)).filter((i) => i >= 0);

const RARITY_WORD: Record<CraftRarity, string> = {
  normal: 'a normal',
  magic: 'a magic',
  rare: 'a rare',
  unique: 'a unique',
};

const list = (words: string[]): string =>
  words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} or ${words.at(-1)}`;

function checkRequirement(
  r: Requirement,
  state: ItemState,
  base: CraftBase,
  def: CurrencyDef,
  data: CraftData,
): string | null {
  switch (r.rule) {
    case 'rarity':
      return r.is.includes(state.rarity)
        ? null
        : `${def.name} needs ${list(r.is.map((x) => RARITY_WORD[x]))} item.`;
    case 'min-mods':
      return state.mods.length >= r.count ? null : `${def.name} needs an item with at least ${r.count} mods.`;
    case 'no-fractured':
      return state.mods.some((m) => m.fractured) ? 'The item already has a fractured mod.' : null;
    case 'bone-part':
      return BONE_PART[base.itemClass] === r.part ? null : `${def.name} does not fit this item class.`;
    case 'max-item-level':
      return state.itemLevel <= r.level ? null : `${def.name} needs item level ${r.level} or less.`;
    case 'no-desecrated':
      return state.mods.some((m) => m.desecrated) ? 'The item already has a desecrated mod.' : null;
    case 'has-hidden':
      return state.mods.some((m) => m.hidden) ? null : 'The item has no unrevealed desecrated mod.';
    case 'has-rolls':
      return state.mods.some(
        (m) =>
          !m.fractured &&
          m.modId &&
          data.mod(m.modId)?.lines.some((l) => l.slots.some((s) => s.min !== s.max)),
      )
        ? null
        : 'No mod on the item has a value that can change.';
  }
}

/** Free slots per side for a rarity. */
export function freeSlots(mods: readonly ItemMod[], rarity: CraftRarity): Record<Affix, number> {
  const limit = AFFIX_LIMIT[rarity];
  return {
    prefix: Math.max(0, limit - sideCount(mods, 'prefix')),
    suffix: Math.max(0, limit - sideCount(mods, 'suffix')),
  };
}

/** Turns an action and its omens into an effect, or the reasons it cannot be used. */
export function resolveEffect(
  data: CraftData,
  state: ItemState,
  input: ActionInput,
): { effect: Effect | null; reasons: string[] } {
  const fail = (...reasons: string[]) => ({ effect: null, reasons });
  const def = currency(input.action);
  if (!def) return fail('Unknown action.');
  const base = data.base(state.base);
  if (!base) return fail('The base item is not in the game data.');
  if (state.corrupted) return fail('The item is corrupted and cannot be changed.');
  if (state.rarity === 'unique') return fail('Unique items are not modelled.');

  const omens: OmenDef[] = [];
  for (const id of input.omens ?? []) {
    const o = omen(id);
    if (!o) return fail('Unknown omen.');
    if (!o.for.includes(def.kind)) return fail(`${o.name} does not change ${def.name}.`);
    if (!omens.includes(o)) omens.push(o);
  }
  const effects = omens.map((o) => o.effect);
  const one = <K extends OmenEffect['kind']>(kind: K): Array<Extract<OmenEffect, { kind: K }>> =>
    effects.filter((e): e is Extract<OmenEffect, { kind: K }> => e.kind === kind);
  for (const k of ['add-side', 'remove-side', 'alchemy-side', 'lord'] as const)
    if (one(k).length > 1) return fail('Use only one omen of each kind.');

  const reasons = def.requires
    .map((r) => checkRequirement(r, state, base, def, data))
    .filter((r): r is string => r !== null);
  if (reasons.length) return fail(...reasons);

  const addSide = one('add-side')[0]?.affix ?? null;
  const removeSide = one('remove-side')[0]?.affix ?? null;
  const minLevel = def.minModLevel ?? 0;
  const notes: string[] = [];
  if (def.uncertain) notes.push(def.uncertain);
  for (const o of omens) if (o.uncertain) notes.push(o.uncertain);

  const effect: Effect = {
    def,
    omens,
    remove: null,
    rarity: null,
    fixed: null,
    add: null,
    desecrate: null,
    fracture: false,
    reroll: false,
    reveal: null,
    notes,
  };
  const single = (side: Affix | null) => ({ sides: [side], minLevel });

  switch (def.kind) {
    case 'transmute':
      effect.rarity = 'magic';
      effect.add = single(null);
      break;
    case 'augment':
      effect.add = single(null);
      break;
    case 'regal':
      effect.rarity = 'rare';
      effect.add = single(addSide);
      break;
    case 'alchemy': {
      effect.rarity = 'rare';
      const side = one('alchemy-side')[0]?.affix ?? null;
      const other: Affix | null = side ? (side === 'prefix' ? 'suffix' : 'prefix') : null;
      effect.add = { sides: side ? [side, side, side, other] : [null, null, null, null], minLevel };
      break;
    }
    case 'exalt': {
      const count = one('add-count')[0]?.count ?? 1;
      effect.add = { sides: Array.from({ length: count }, () => addSide), minLevel };
      break;
    }
    case 'chaos':
      effect.remove = {
        count: 1,
        side: removeSide,
        desecratedOnly: false,
        lowest: one('remove-lowest').length > 0,
      };
      effect.add = single(null);
      break;
    case 'annul':
      effect.remove = {
        count: one('remove-count')[0]?.count ?? 1,
        side: removeSide,
        desecratedOnly: one('remove-desecrated').length > 0,
        lowest: false,
      };
      break;
    case 'divine':
      effect.reroll = true;
      break;
    case 'fracture':
      effect.fracture = true;
      break;
    case 'essence':
    case 'perfect-essence': {
      if (!input.essence) return fail(PICK_ESSENCE);
      const essence = data.essence(input.essence, base);
      if (!essence) return fail(`${input.essence} does not apply to this item class.`);
      if (essence.removes !== (def.kind === 'perfect-essence'))
        return fail(
          essence.removes
            ? `${essence.name} is used on a rare item and removes a mod.`
            : `${essence.name} upgrades a magic item to rare.`,
        );
      effect.fixed = essence.mods;
      if (essence.mods.length > 1)
        notes.push('The essence gives one of its mods that fit; each is assumed to have the same chance.');
      if (def.kind === 'essence') effect.rarity = 'rare';
      else
        effect.remove = {
          count: 1,
          side: removeSide,
          desecratedOnly: false,
          lowest: false,
          makeRoom: essence.mods,
        };
      break;
    }
    case 'desecrate':
      effect.desecrate = {
        side: addSide,
        hidden: { bone: def.bone!.tier, minLevel },
      };
      break;
    case 'reveal':
      effect.reveal = {
        lord: one('lord')[0]?.lord ?? null,
        echo: one('echo').length > 0,
      };
      break;
  }

  const more = dynamicChecks(data, state, effect);
  if (more.length) return fail(...more);
  if (
    effect.remove &&
    !effect.remove.desecratedOnly &&
    removable(data, state.mods, effect.remove).some((i) => state.mods[i]!.desecrated)
  )
    notes.push('This removal is assumed to be able to take a desecrated mod.');
  return { effect, reasons: [] };
}

function dynamicChecks(data: CraftData, state: ItemState, e: Effect): string[] {
  const out: string[] = [];
  if (e.remove) {
    const n = removable(data, state.mods, e.remove).length;
    if (n === 0 && e.remove.makeRoom) out.push('No mod this can remove leaves room for the essence mod.');
    else if (n < e.remove.count)
      out.push(
        n === 0 ? 'The item has no mod this can remove.' : 'The item has too few mods this can remove.',
      );
  }
  const rarity = e.rarity ?? state.rarity;
  if (e.fixed && !e.remove && !e.fixed.some((m) => fits(data, state.mods, m, rarity)))
    out.push('The item has no free slot or free mod group for the essence mod.');
  if (e.add && !e.remove) {
    const free = freeSlots(state.mods, rarity);
    const wanted = e.add.sides;
    const fixedSides = wanted.filter((s): s is Affix => s !== null);
    const ok = AFFIXES.every((a) => fixedSides.filter((s) => s === a).length <= free[a]);
    const total = free.prefix + free.suffix;
    if (!ok || (wanted.length <= 1 && total < 1)) {
      const side = fixedSides[0];
      out.push(side ? `The item has no free ${side} slot.` : 'The item has no free slot.');
    } else if (e.def.kind !== 'alchemy' && wanted.length > total)
      out.push(`The item needs ${wanted.length} free slots.`);
  }
  if (e.desecrate) {
    const free = freeSlots(state.mods, rarity);
    const side = e.desecrate.side;
    if (side ? free[side] <= 0 : free.prefix + free.suffix <= 0)
      out.push(side ? `The item has no free ${side} slot.` : 'The item has no free slot.');
  }
  if (e.fracture && fracturable(state.mods).length === 0) out.push('No mod on the item can be fractured.');
  return out;
}
