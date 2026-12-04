import type { ItemKind, ModKind, ParsedMod } from '@divbelt/item-parser';
import { stripMarkup } from '@divbelt/item-parser';
import type { RawStatDescription } from './types';

export type TradeStatType =
  | 'explicit'
  | 'implicit'
  | 'crafted'
  | 'enchant'
  | 'fractured'
  | 'desecrated'
  | 'augment'
  | 'pseudo'
  | 'sanctum'
  | 'rune';

export interface StatCandidate {
  /** Game stat ids behind the line, such as "base_maximum_life". */
  statIds: string[];
  /** Trade stat id per trade type, such as explicit -> "explicit.stat_3299347043". */
  tradeIds: Partial<Record<TradeStatType, string>>;
  /** The stat applies to the item itself (weapon damage, armour values). */
  local: boolean;
  /** Per value: the shown number is the negated stat value (a "reduced" wording). */
  negate: boolean[];
  /** The trade text, such as "# to maximum Life". */
  tradeText: string;
}

export interface StatMatch {
  candidate: StatCandidate;
  tradeId: string;
  /** Values as the trade API expects them, negation applied. */
  values: number[];
}

/** Template key with signs dropped, so "+#%" and "-#%" find the same stat. */
export const statKey = (template: string): string =>
  template.replace(/[+-]#/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();

const MOD_TO_TRADE: Record<ModKind, TradeStatType[]> = {
  explicit: ['explicit'],
  unique: ['explicit'],
  implicit: ['implicit'],
  crafted: ['crafted', 'explicit'],
  enchant: ['enchant'],
  fractured: ['fractured', 'explicit'],
  desecrated: ['desecrated', 'explicit'],
  rune: ['augment', 'rune'],
};

const LOCAL_KINDS = new Set<ItemKind>(['weapon', 'armour']);

/** Maps parsed mod lines to trade stat ids using RePoE stat descriptions. */
export class StatMatcher {
  private readonly byKey = new Map<string, StatCandidate[]>();

  constructor(descriptions: RawStatDescription[]) {
    for (const d of descriptions) {
      if (!d.trade_stats?.length) continue;
      const tradeIds: Partial<Record<TradeStatType, string>> = {};
      for (const t of d.trade_stats) {
        const type = t.id.split('.')[0] as TradeStatType;
        tradeIds[type] ??= t.id;
      }
      const local = d.ids.some((id) => id.startsWith('local_'));
      const tradeText = d.trade_stats[0]!.text;
      for (const v of d.English) {
        if (v.string.includes('\n')) continue;
        const shown = stripMarkup(v.string).replace(/\{(\d+)\}/g, (_m, i: string) => {
          const f = v.format[Number(i)] ?? '#';
          return f === 'ignore' ? '' : f;
        });
        const cand: StatCandidate = {
          statIds: d.ids,
          tradeIds,
          local,
          negate: v.index_handlers.map((h) => h.includes('negate')),
          tradeText,
        };
        const key = statKey(shown);
        const list = this.byKey.get(key);
        if (list) {
          if (!list.some((c) => sameStat(c, cand))) list.push(cand);
        } else this.byKey.set(key, [cand]);
      }
    }
  }

  get size(): number {
    return this.byKey.size;
  }

  candidates(template: string): StatCandidate[] {
    return this.byKey.get(statKey(template)) ?? [];
  }

  /** The best trade stat for a mod on an item of the given kind, or null when none fits. */
  match(mod: Pick<ParsedMod, 'template' | 'values' | 'kind'>, itemKind: ItemKind): StatMatch | null {
    const all = this.candidates(mod.template);
    if (!all.length) return null;
    const wantLocal = LOCAL_KINDS.has(itemKind);
    const ranked = [...all].sort((a, b) => Number(b.local === wantLocal) - Number(a.local === wantLocal));
    const types =
      itemKind === 'relic' ? ['sanctum' as const, ...MOD_TO_TRADE[mod.kind]] : MOD_TO_TRADE[mod.kind];
    for (const type of types) {
      for (const c of ranked) {
        const id = c.tradeIds[type];
        if (id)
          return { candidate: c, tradeId: id, values: mod.values.map((v, i) => (c.negate[i] ? -v : v)) };
      }
    }
    return null;
  }
}

function sameStat(a: StatCandidate, b: StatCandidate): boolean {
  return a.statIds.join() === b.statIds.join() && a.negate.join() === b.negate.join();
}
