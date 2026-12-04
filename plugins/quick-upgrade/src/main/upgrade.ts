import { slotLabel, type BuildSnapshot } from '@divbelt/build';
import { resolveItem, type GameData, type ResolvedItem } from '@divbelt/data';
import { ItemParseError, parseItem } from '@divbelt/item-parser';
import { CATEGORY_LABEL, itemCategory } from '../shared/category';
import type { ItemSummary, Profile, StatWeight, UpgradeQuery } from '../shared/types';
import { AUTO, FROM_BUILD } from '../shared/types';
import { autoPick } from './auto';
import { equippedFor, minimumFor, planStats, rollableIds, tradeBody, wornWeights } from './query';

export interface Prepared {
  resolved: ResolvedItem;
  category: string;
  summary: ItemSummary;
  rollable: Set<string> | null;
}

export interface UpgradeSettings {
  minPercent: number;
  capLevel: boolean;
  status: string;
}

/** Parses the copied item and finds its trade category; a message when it cannot be searched. */
export function prepare(text: string, data: GameData): Prepared | { error: string } {
  let item;
  try {
    item = parseItem(text);
  } catch (err) {
    return { error: err instanceof ItemParseError ? 'That is not an item.' : String(err) };
  }
  const category = itemCategory(item.itemClass);
  if (!category) return { error: 'Quick upgrade works on weapons, armour, jewellery and jewels.' };
  if (item.unidentified)
    return { error: 'Identify the item first. Unidentified items have no stats to weigh.' };
  const resolved = resolveItem(item, data);
  return {
    resolved,
    category,
    rollable: rollableIds(data, resolved.base, item.kind),
    summary: {
      name: item.name,
      baseType: resolved.base?.name ?? item.baseType,
      rarity: item.rarity,
      category,
      categoryLabel: CATEGORY_LABEL[category] ?? category,
      levelReq: item.requirements.level ?? null,
    },
  };
}

export interface PlanInput {
  prepared: Prepared;
  choice: string;
  profiles: readonly Profile[];
  build: BuildSnapshot | null;
  settings: UpgradeSettings;
  league: string;
  data: Pick<GameData, 'bases' | 'stats'>;
}

/** The weights a choice stands for, with the name and reason shown in the summary. */
function weightsFor(
  i: PlanInput,
): { name: string; reason: string | null; stats: StatWeight[] } | { error: string } {
  const { prepared, choice, build } = i;
  if (choice === FROM_BUILD) {
    if (!build) return { error: 'Import a build first. From build weighs the item your build wears.' };
    const worn = equippedFor(build, prepared.category, prepared.summary.baseType, i.data);
    if (!worn)
      return {
        error: `Your build wears no ${prepared.summary.categoryLabel.toLowerCase()} to compare with.`,
      };
    const stats = wornWeights(worn.item, prepared.resolved.item.kind, i.data);
    if (!stats.length) return { error: 'The item your build wears has no stats to weigh.' };
    const name = worn.item.name || worn.item.base;
    return {
      name: 'From build',
      reason: `Weights from your ${slotLabel(worn.slot).toLowerCase()}: ${name}`,
      stats,
    };
  }
  if (choice === AUTO) {
    const pick = autoPick(build, prepared.resolved.item, prepared.category, i.profiles);
    if (!pick) return { error: 'There are no profiles. Reset the profiles on the Quick upgrade page.' };
    return { name: pick.profile.name, reason: pick.reason, stats: pick.profile.stats };
  }
  const p = i.profiles.find((x) => x.id === choice);
  if (!p) return { error: 'That profile no longer exists. Pick another one.' };
  return { name: p.name, reason: null, stats: p.stats };
}

/** Builds the one weighted search for the prepared item and the chosen weights. */
export function planQuery(i: PlanInput): { query: UpgradeQuery } | { error: string } {
  const w = weightsFor(i);
  if ('error' in w) return w;
  const planned = planStats(w.stats, i.prepared.resolved, i.prepared.category, i.prepared.rollable);
  if (!planned.stats.length) return { error: `${w.name} weighs no stat this item can have.` };
  const minPercent = i.settings.minPercent;
  const minimum = minimumFor(planned.currentSum, minPercent);
  const maxLevel = i.settings.capLevel && i.build ? i.build.level : null;
  return {
    query: {
      choice: i.choice,
      profileName: w.name,
      reason: w.reason,
      stats: planned.stats,
      dropped: planned.dropped,
      currentSum: planned.currentSum,
      minimum,
      minPercent,
      maxLevel,
      league: i.league,
      body: tradeBody({
        stats: planned.stats,
        minimum,
        category: i.prepared.category,
        maxLevel,
        status: i.settings.status,
      }),
    },
  };
}
