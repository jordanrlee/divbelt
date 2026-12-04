import { categoryLabel, ruleLabel, sampleOf, styleMap } from './blocks';
import type { BaseFilter, Layered } from './layers';
import { baseList, parseHead } from './lines';
import type { BlockRef, CurrencyUnit, TierFamily, TierMove, TierProposal, TierRule, TierView } from './types';

/** Tier families: categories with at least two rules that list exact bases, as the layered filter has them. */
export function tierFamilies(base: BaseFilter, layered: Layered): TierFamily[] {
  const byKey = new Map<string, TierFamily>();
  base.doc.blocks.forEach((orig, i) => {
    const head = layered.heads[i];
    const block = head ? parseHead(head) : orig;
    if (!block || block.continues) return;
    const list = baseList(block);
    const origList = baseList(orig);
    if (!origList) return;
    const key = base.categories[i]!;
    let fam = byKey.get(key);
    if (!fam) byKey.set(key, (fam = { key, label: categoryLabel(key), unique: false, tiers: [] }));
    const sample = sampleOf(orig);
    if (sample.rarity === 'unique') fam.unique = true;
    fam.tiers.push({
      ref: base.refs[i]!,
      label: ruleLabel(orig),
      visibility: block.visibility,
      bases: head ? (list?.values ?? []) : [],
      style: styleMap(block),
      rarity: sample.rarity,
    });
  });
  return [...byKey.values()].filter((f) => f.tiers.length >= 2);
}

/** Price of one base in divine orbs, or undefined when the economy has none. */
export type PriceOf = (baseType: string) => number | undefined;

export const toUnit = (divine: number, unit: CurrencyUnit, rates: { exalted: number; chaos: number }) =>
  unit === 'divine' ? divine : divine * (unit === 'exalted' ? rates.exalted : rates.chaos);

/** Moves each priced base to the highest tier whose minimum price it reaches; sorted by base name. */
export function proposeMoves(
  family: TierFamily,
  rule: TierRule,
  priceOf: PriceOf,
  rates: { exalted: number; chaos: number },
): { proposals: TierProposal[]; unpriced: string[]; ambiguous: string[] } {
  const ladder = family.tiers
    .map((t) => ({ t, min: rule.thresholds[t.ref.hash] }))
    .filter((x): x is { t: TierView; min: number } => typeof x.min === 'number' && Number.isFinite(x.min))
    .sort((a, b) => b.min - a.min);
  const home = new Map<string, TierView[]>();
  for (const { t } of ladder) for (const b of t.bases) home.set(b, [...(home.get(b) ?? []), t]);
  const proposals: TierProposal[] = [];
  const unpriced: string[] = [];
  const ambiguous: string[] = [];
  for (const [baseType, tiers] of [...home].sort(([a], [b]) => a.localeCompare(b))) {
    if (tiers.length > 1) {
      ambiguous.push(baseType);
      continue;
    }
    const divine = priceOf(baseType);
    if (divine === undefined) {
      unpriced.push(baseType);
      continue;
    }
    const price = toUnit(divine, rule.unit, rates);
    const target = ladder.find((x) => price >= x.min)?.t;
    const from = tiers[0]!;
    if (target && target.ref.hash !== from.ref.hash) proposals.push({ baseType, price, from, to: target });
  }
  return { proposals, unpriced, ambiguous };
}

const sameRef = (a: BlockRef, b: BlockRef) => a.hash === b.hash && a.index === b.index;

/** Adds moves to a profile's moves: chained moves collapse and a move back home cancels; sorted by base name. */
export function mergeMoves(existing: TierMove[], added: TierMove[]): TierMove[] {
  const out = [...existing];
  for (const m of added) {
    const prior = out.findIndex((o) => o.baseType === m.baseType && sameRef(o.to, m.from));
    if (prior < 0) {
      out.push(m);
      continue;
    }
    const first = out[prior]!;
    if (sameRef(first.from, m.to)) out.splice(prior, 1);
    else out[prior] = { baseType: m.baseType, from: first.from, to: m.to };
  }
  return out.sort(
    (a, b) => a.baseType.localeCompare(b.baseType) || a.from.index - b.from.index || a.to.index - b.to.index,
  );
}
