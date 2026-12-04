import type { Affix, BonePart, BoneTier, CraftRarity, Lord } from './types';

/** What an action does; omens name the kinds they change. */
export type ActionKind =
  | 'transmute'
  | 'augment'
  | 'regal'
  | 'exalt'
  | 'chaos'
  | 'annul'
  | 'alchemy'
  | 'divine'
  | 'fracture'
  | 'essence'
  | 'perfect-essence'
  | 'desecrate'
  | 'reveal';

/** A requirement the item must meet; the engine words the reason when it fails. */
export type Requirement =
  | { rule: 'rarity'; is: CraftRarity[] }
  | { rule: 'min-mods'; count: number }
  | { rule: 'no-fractured' }
  | { rule: 'bone-part'; part: BonePart }
  | { rule: 'max-item-level'; level: number }
  | { rule: 'no-desecrated' }
  | { rule: 'has-hidden' }
  | { rule: 'has-rolls' };

export interface CurrencyDef {
  id: string;
  /** The game name, also used to find the price. */
  name: string;
  kind: ActionKind;
  group: 'orb' | 'essence' | 'bone' | 'reveal';
  requires: Requirement[];
  /** Mods this action adds have at least this mod level. */
  minModLevel?: number;
  bone?: { part: BonePart; tier: BoneTier };
  /** What the action does, in one sentence. */
  summary: string;
  /** Set when a rule of this action is not certain game data. */
  uncertain?: string;
}

export type OmenEffect =
  | { kind: 'add-side'; affix: Affix }
  | { kind: 'remove-side'; affix: Affix }
  | { kind: 'add-count'; count: number }
  | { kind: 'remove-count'; count: number }
  | { kind: 'remove-lowest' }
  | { kind: 'remove-desecrated' }
  | { kind: 'alchemy-side'; affix: Affix }
  | { kind: 'lord'; lord: Lord }
  | { kind: 'echo' };

export interface OmenDef {
  id: string;
  name: string;
  /** The action kinds the omen changes. */
  for: ActionKind[];
  effect: OmenEffect;
  summary: string;
  uncertain?: string;
}

const RARE: Requirement = { rule: 'rarity', is: ['rare'] };
const GREATER_LEVEL =
  'A mod with no tier at the minimum mod level rolls its best tier that the item level allows.';

/** Every currency action the engine knows. */
export const CURRENCIES: readonly CurrencyDef[] = [
  {
    id: 'transmute',
    name: 'Orb of Transmutation',
    kind: 'transmute',
    group: 'orb',
    requires: [{ rule: 'rarity', is: ['normal'] }],
    summary: 'Upgrades a normal item to magic with one new mod.',
  },
  {
    id: 'augment',
    name: 'Orb of Augmentation',
    kind: 'augment',
    group: 'orb',
    requires: [{ rule: 'rarity', is: ['magic'] }],
    summary: 'Adds one new mod to a magic item.',
  },
  ...(['transmute', 'augment'] as const).flatMap((kind) =>
    (
      [
        ['greater', 'Greater', 44],
        ['perfect', 'Perfect', 70],
      ] as const
    ).map(([id, word, level]): CurrencyDef => ({
      id: `${kind}-${id}`,
      name: `${word} Orb of ${kind === 'transmute' ? 'Transmutation' : 'Augmentation'}`,
      kind,
      group: 'orb',
      requires: [{ rule: 'rarity', is: [kind === 'transmute' ? 'normal' : 'magic'] }],
      minModLevel: level,
      summary: `${kind === 'transmute' ? 'An orb of transmutation' : 'An orb of augmentation'} whose new mod has mod level ${level} or more.`,
      uncertain: GREATER_LEVEL,
    })),
  ),
  {
    id: 'regal',
    name: 'Regal Orb',
    kind: 'regal',
    group: 'orb',
    requires: [{ rule: 'rarity', is: ['magic'] }],
    summary: 'Upgrades a magic item to rare with one new mod.',
  },
  {
    id: 'regal-greater',
    name: 'Greater Regal Orb',
    kind: 'regal',
    group: 'orb',
    requires: [{ rule: 'rarity', is: ['magic'] }],
    minModLevel: 35,
    summary: 'A regal orb whose new mod has mod level 35 or more.',
    uncertain: GREATER_LEVEL,
  },
  {
    id: 'regal-perfect',
    name: 'Perfect Regal Orb',
    kind: 'regal',
    group: 'orb',
    requires: [{ rule: 'rarity', is: ['magic'] }],
    minModLevel: 50,
    summary: 'A regal orb whose new mod has mod level 50 or more.',
    uncertain: GREATER_LEVEL,
  },
  {
    id: 'alchemy',
    name: 'Orb of Alchemy',
    kind: 'alchemy',
    group: 'orb',
    requires: [{ rule: 'rarity', is: ['normal'] }],
    summary: 'Upgrades a normal item to rare with four new mods.',
  },
  {
    id: 'exalt',
    name: 'Exalted Orb',
    kind: 'exalt',
    group: 'orb',
    requires: [RARE],
    summary: 'Adds one new mod to a rare item.',
  },
  {
    id: 'exalt-greater',
    name: 'Greater Exalted Orb',
    kind: 'exalt',
    group: 'orb',
    requires: [RARE],
    minModLevel: 35,
    summary: 'An exalted orb whose new mod has mod level 35 or more.',
    uncertain: GREATER_LEVEL,
  },
  {
    id: 'exalt-perfect',
    name: 'Perfect Exalted Orb',
    kind: 'exalt',
    group: 'orb',
    requires: [RARE],
    minModLevel: 50,
    summary: 'An exalted orb whose new mod has mod level 50 or more.',
    uncertain: GREATER_LEVEL,
  },
  {
    id: 'chaos',
    name: 'Chaos Orb',
    kind: 'chaos',
    group: 'orb',
    requires: [RARE],
    summary: 'Removes one random mod from a rare item and adds one new mod.',
  },
  {
    id: 'chaos-greater',
    name: 'Greater Chaos Orb',
    kind: 'chaos',
    group: 'orb',
    requires: [RARE],
    minModLevel: 35,
    summary: 'A chaos orb whose new mod has mod level 35 or more.',
    uncertain: GREATER_LEVEL,
  },
  {
    id: 'chaos-perfect',
    name: 'Perfect Chaos Orb',
    kind: 'chaos',
    group: 'orb',
    requires: [RARE],
    minModLevel: 50,
    summary: 'A chaos orb whose new mod has mod level 50 or more.',
    uncertain: GREATER_LEVEL,
  },
  {
    id: 'annul',
    name: 'Orb of Annulment',
    kind: 'annul',
    group: 'orb',
    requires: [{ rule: 'rarity', is: ['magic', 'rare'] }],
    summary: 'Removes one random mod.',
  },
  {
    id: 'divine',
    name: 'Divine Orb',
    kind: 'divine',
    group: 'orb',
    requires: [{ rule: 'rarity', is: ['magic', 'rare'] }, { rule: 'has-rolls' }],
    summary: 'Rerolls the values of every mod within its ranges. Fractured mods keep their values.',
  },
  {
    id: 'fracture',
    name: 'Fracturing Orb',
    kind: 'fracture',
    group: 'orb',
    requires: [RARE, { rule: 'min-mods', count: 4 }, { rule: 'no-fractured' }],
    summary:
      'Fractures one random mod of a rare item with at least four mods. Desecrated mods count but cannot be fractured.',
    uncertain: 'Each mod that can be fractured is assumed to have the same chance.',
  },
  {
    id: 'essence',
    name: 'Essence',
    kind: 'essence',
    group: 'essence',
    requires: [{ rule: 'rarity', is: ['magic'] }],
    summary: 'Upgrades a magic item to rare with the mod the essence guarantees for this item class.',
    uncertain: 'Which mod each essence gives comes from a community table.',
  },
  {
    id: 'essence-perfect',
    name: 'Perfect Essence',
    kind: 'perfect-essence',
    group: 'essence',
    requires: [RARE],
    summary:
      'Perfect and corrupted essences: removes one random mod from a rare item and adds the essence mod.',
    uncertain:
      'Which mod each essence gives comes from a community table. The removal is assumed to take only mods whose removal leaves room for the essence mod.',
  },
  ...(['jawbone', 'rib', 'collarbone'] as const).flatMap((part) =>
    (['gnawed', 'preserved', 'ancient'] as const).map((tier): CurrencyDef => ({
      id: `bone-${tier}-${part}`,
      name: `${tier[0]!.toUpperCase()}${tier.slice(1)} ${part[0]!.toUpperCase()}${part.slice(1)}`,
      kind: 'desecrate',
      group: 'bone',
      requires: [
        RARE,
        { rule: 'bone-part', part },
        { rule: 'no-desecrated' },
        ...(tier === 'gnawed' ? [{ rule: 'max-item-level' as const, level: 64 }] : []),
      ],
      ...(tier === 'ancient' ? { minModLevel: 40 } : {}),
      bone: { part, tier },
      summary:
        tier === 'ancient'
          ? 'Adds an unrevealed desecrated mod; the reveal only offers mods of mod level 40 or more.'
          : tier === 'gnawed'
            ? 'Adds an unrevealed desecrated mod to an item of item level 64 or less.'
            : 'Adds an unrevealed desecrated mod.',
      uncertain:
        'The side of the unrevealed mod is assumed to follow the weight of each side of the reveal pool. One desecrated mod per item is assumed.' +
        (tier === 'gnawed' ? ' The item level limit of gnawed bones is a community rule.' : ''),
    })),
  ),
  {
    id: 'reveal',
    name: 'Well of Souls',
    kind: 'reveal',
    group: 'reveal',
    requires: [{ rule: 'has-hidden' }],
    summary: 'Reveals the desecrated mod: you pick one of three offered mods.',
    uncertain:
      'The mix of the three options is a community model: the first comes from the desecrated pool, each other one from the desecrated pool with a chance of 1 in 6, else from the base pool. Each pool draws by spawn weight; desecrated mods all have the same weight.',
  },
];

/** Every omen the engine knows, with the actions it changes. */
export const OMENS: readonly OmenDef[] = [
  {
    id: 'sinistral-exaltation',
    name: 'Omen of Sinistral Exaltation',
    for: ['exalt'],
    effect: { kind: 'add-side', affix: 'prefix' },
    summary: 'The exalted orb adds only prefixes.',
  },
  {
    id: 'dextral-exaltation',
    name: 'Omen of Dextral Exaltation',
    for: ['exalt'],
    effect: { kind: 'add-side', affix: 'suffix' },
    summary: 'The exalted orb adds only suffixes.',
  },
  {
    id: 'greater-exaltation',
    name: 'Omen of Greater Exaltation',
    for: ['exalt'],
    effect: { kind: 'add-count', count: 2 },
    summary: 'The exalted orb adds two mods.',
  },
  {
    id: 'sinistral-coronation',
    name: 'Omen of Sinistral Coronation',
    for: ['regal'],
    effect: { kind: 'add-side', affix: 'prefix' },
    summary: 'The regal orb adds a prefix.',
  },
  {
    id: 'dextral-coronation',
    name: 'Omen of Dextral Coronation',
    for: ['regal'],
    effect: { kind: 'add-side', affix: 'suffix' },
    summary: 'The regal orb adds a suffix.',
  },
  {
    id: 'sinistral-alchemy',
    name: 'Omen of Sinistral Alchemy',
    for: ['alchemy'],
    effect: { kind: 'alchemy-side', affix: 'prefix' },
    summary: 'The orb of alchemy gives the most prefixes it can: three prefixes and one suffix.',
  },
  {
    id: 'dextral-alchemy',
    name: 'Omen of Dextral Alchemy',
    for: ['alchemy'],
    effect: { kind: 'alchemy-side', affix: 'suffix' },
    summary: 'The orb of alchemy gives the most suffixes it can: three suffixes and one prefix.',
  },
  {
    id: 'sinistral-annulment',
    name: 'Omen of Sinistral Annulment',
    for: ['annul'],
    effect: { kind: 'remove-side', affix: 'prefix' },
    summary: 'The orb of annulment removes only prefixes.',
  },
  {
    id: 'dextral-annulment',
    name: 'Omen of Dextral Annulment',
    for: ['annul'],
    effect: { kind: 'remove-side', affix: 'suffix' },
    summary: 'The orb of annulment removes only suffixes.',
  },
  {
    id: 'greater-annulment',
    name: 'Omen of Greater Annulment',
    for: ['annul'],
    effect: { kind: 'remove-count', count: 2 },
    summary: 'The orb of annulment removes two mods.',
    uncertain: 'The two removed mods are assumed to be picked like two single annulments.',
  },
  {
    id: 'light',
    name: 'Omen of Light',
    for: ['annul'],
    effect: { kind: 'remove-desecrated' },
    summary: 'The orb of annulment removes only desecrated mods.',
  },
  {
    id: 'whittling',
    name: 'Omen of Whittling',
    for: ['chaos'],
    effect: { kind: 'remove-lowest' },
    summary: 'The chaos orb removes the mod with the lowest mod level.',
    uncertain: 'Mods that tie on the lowest mod level are assumed to have the same chance.',
  },
  {
    id: 'sinistral-erasure',
    name: 'Omen of Sinistral Erasure',
    for: ['chaos'],
    effect: { kind: 'remove-side', affix: 'prefix' },
    summary: 'The chaos orb removes only prefixes.',
  },
  {
    id: 'dextral-erasure',
    name: 'Omen of Dextral Erasure',
    for: ['chaos'],
    effect: { kind: 'remove-side', affix: 'suffix' },
    summary: 'The chaos orb removes only suffixes.',
  },
  {
    id: 'sinistral-crystallisation',
    name: 'Omen of Sinistral Crystallisation',
    for: ['perfect-essence'],
    effect: { kind: 'remove-side', affix: 'prefix' },
    summary: 'The perfect essence removes only prefixes.',
    uncertain: 'This omen comes from community notes, not from game data.',
  },
  {
    id: 'dextral-crystallisation',
    name: 'Omen of Dextral Crystallisation',
    for: ['perfect-essence'],
    effect: { kind: 'remove-side', affix: 'suffix' },
    summary: 'The perfect essence removes only suffixes.',
    uncertain: 'This omen comes from community notes, not from game data.',
  },
  {
    id: 'sinistral-necromancy',
    name: 'Omen of Sinistral Necromancy',
    for: ['desecrate'],
    effect: { kind: 'add-side', affix: 'prefix' },
    summary: 'The bone adds a desecrated prefix.',
  },
  {
    id: 'dextral-necromancy',
    name: 'Omen of Dextral Necromancy',
    for: ['desecrate'],
    effect: { kind: 'add-side', affix: 'suffix' },
    summary: 'The bone adds a desecrated suffix.',
  },
  {
    id: 'sovereign',
    name: 'Omen of the Sovereign',
    for: ['reveal'],
    effect: { kind: 'lord', lord: 'ulaman' },
    summary: 'The reveal offers at least one mod of Ulaman.',
    uncertain: 'The app models this as one offered mod drawn from the mods of Ulaman only.',
  },
  {
    id: 'liege',
    name: 'Omen of the Liege',
    for: ['reveal'],
    effect: { kind: 'lord', lord: 'amanamu' },
    summary: 'The reveal offers at least one mod of Amanamu.',
    uncertain: 'The app models this as one offered mod drawn from the mods of Amanamu only.',
  },
  {
    id: 'blackblooded',
    name: 'Omen of the Blackblooded',
    for: ['reveal'],
    effect: { kind: 'lord', lord: 'kurgal' },
    summary: 'The reveal offers at least one mod of Kurgal.',
    uncertain: 'The app models this as one offered mod drawn from the mods of Kurgal only.',
  },
  {
    id: 'abyssal-echoes',
    name: 'Omen of Abyssal Echoes',
    for: ['reveal'],
    effect: { kind: 'echo' },
    summary: 'You can reroll the offered mods once.',
    uncertain: 'The target chance assumes you reroll when no target mod is offered.',
  },
];

const currencyById = new Map(CURRENCIES.map((c) => [c.id, c]));
const omenById = new Map(OMENS.map((o) => [o.id, o]));

export const currency = (id: string): CurrencyDef | undefined => currencyById.get(id);
export const omen = (id: string): OmenDef | undefined => omenById.get(id);

/** The omens that change an action. */
export const omensFor = (actionId: string): OmenDef[] => {
  const c = currency(actionId);
  return c ? OMENS.filter((o) => o.for.includes(c.kind)) : [];
};

/** Rules that hold for every action, stated once for the UI. */
export const GENERAL_RULES: readonly string[] = [
  'A corrupted item cannot be changed.',
  'A magic item has at most one prefix and one suffix. A rare item has at most three of each.',
  'A new mod needs a free slot on its side, an item level at or above its mod level, and a mod group the item does not have yet.',
  'Each mod that can roll has the chance of its spawn weight divided by the total spawn weight of every mod that can roll.',
  'Removals pick each removable mod with the same chance. Fractured mods are never removed.',
];

/** The note that marks chances that rest on community spawn weights, with their source and date. */
export const estimateNote = (data: { table: { source: string; generatedAt: string } | null }): string =>
  data.table
    ? `Spawn weights are community estimates from ${data.table.source} (${data.table.generatedAt}).`
    : 'Some spawn weights are community estimates.';

/** The data caveat behind every chance the engine shows. */
export function weightNote(data: { table: { source: string; generatedAt: string } | null }): string {
  if (!data.table)
    return 'Spawn weights come from RePoE game data. This data gives every mod that can roll the same weight, so in-game odds can differ.';
  return `Spawn weights are community estimates from ${data.table.source} (${data.table.generatedAt}), mapped to RePoE game data. A mod with no row there keeps its RePoE weight.`;
}
