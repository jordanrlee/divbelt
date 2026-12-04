import { formatRule, type Block, type FilterDoc } from '@divbelt/filter';
import type { BlockRef, RangeView, SampleRarity } from './types';

/** Numeric conditions the range editor offers. */
export const RANGE_KEYWORDS: Record<string, string> = {
  ItemLevel: 'Item level',
  AreaLevel: 'Area level',
  DropLevel: 'Drop level',
  StackSize: 'Stack size',
  Quality: 'Quality',
  Sockets: 'Sockets',
  WaystoneTier: 'Waystone tier',
  MapTier: 'Map tier',
  GemLevel: 'Gem level',
  UnidentifiedItemTier: 'Unidentified tier',
  Width: 'Width',
  Height: 'Height',
  BaseArmour: 'Base armour',
  BaseEvasion: 'Base evasion',
  BaseEnergyShield: 'Base energy shield',
};

/** A 32-bit FNV-1a hash as 8 hex digits. */
export function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Identity of a block from its tags and conditions; tagged blocks ignore base lists, which filter updates change. */
export function blockHash(block: Block): string {
  const tagList = Object.entries(block.tags);
  const tags = tagList.map(([k, v]) => `${k}=${v}`).join(' ');
  const conds = block.conditions.map(
    (c) =>
      `${c.keyword} ${c.operator ?? ''} ${c.keyword === 'BaseType' && tagList.length ? '*' : c.values.join('|')}`,
  );
  return hash(`${tags}\n${conds.join('\n')}\n${block.continues ? 'c' : ''}`);
}

export const refsOf = (doc: FilterDoc): BlockRef[] =>
  doc.blocks.map((b, index) => ({ index, hash: blockHash(b) }));

/** Finds a block for a ref: the same position when the hash agrees, else the nearest block with that hash. */
export function resolveRef(refs: BlockRef[], ref: BlockRef): number | null {
  if (refs[ref.index]?.hash === ref.hash) return ref.index;
  let best: number | null = null;
  for (const r of refs) {
    if (r.hash !== ref.hash) continue;
    if (best === null || Math.abs(r.index - ref.index) < Math.abs(best - ref.index)) best = r.index;
  }
  return best;
}

const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/** The category key of a block: its $type tag, else its classes, else a shared bucket. */
export function categoryOf(block: Block): string {
  if (block.tags.type) return `type:${block.tags.type}`;
  const cls = block.conditions.find((c) => c.keyword === 'Class');
  if (cls?.values.length) return `class:${[...cls.values].sort().join('|')}`;
  return 'other';
}

export function categoryLabel(key: string): string {
  if (key.startsWith('type:'))
    return cap(
      key
        .slice(5)
        .split('->')
        .map((p) => p.replace(/[_-]+/g, ' ').trim())
        .filter(Boolean)
        .join(', '),
    );
  if (key.startsWith('class:')) return key.slice(6).split('|').join(', ');
  return 'Other rules';
}

const conditionText = (c: Block['conditions'][number]) => formatRule(c.keyword, c.operator, c.values);

export const conditionLines = (block: Block): string[] => block.conditions.map(conditionText);

/** A short name for a rule: its tier tag, its comment, or its first conditions. */
export function ruleLabel(block: Block): string {
  if (block.tags.tier) return cap(block.tags.tier.replace(/[_-]+/g, ' ').replace(/->/g, ', '));
  const note = (block.comment ?? '')
    .replace(/\$[\w-]+->\S+/g, '')
    .replace(/![\w-]+/g, '')
    .trim();
  if (note) return cap(note);
  const conds = conditionLines(block).slice(0, 2);
  return conds.length ? conds.join(', ') : 'Every item';
}

export function rangesOf(block: Block): RangeView[] {
  const out: RangeView[] = [];
  block.conditions.forEach((c, at) => {
    if (!(c.keyword in RANGE_KEYWORDS) || c.values.length !== 1) return;
    const value = Number(c.values[0]);
    if (Number.isFinite(value)) out.push({ at, keyword: c.keyword, operator: c.operator, value });
  });
  return out;
}

const CURRENCY_CLASSES =
  /currency|essence|omen|catalyst|fragment|splinter|rune|soul core|talisman|distilled/i;

/** An item name and rarity that show a rule's label in the preview. */
export function sampleOf(block: Block): { name: string; rarity: SampleRarity } {
  const base = block.conditions.find((c) => c.keyword === 'BaseType' && c.operator !== '!=' && c.values[0]);
  const cls = block.conditions.find((c) => c.keyword === 'Class' && c.operator !== '!=' && c.values[0]);
  const rarity = block.conditions.find((c) => c.keyword === 'Rarity');
  let r: SampleRarity = 'normal';
  const first = rarity?.values[0]?.toLowerCase();
  const exact = !rarity?.operator || rarity.operator === '=' || rarity.operator === '==';
  if (first && exact && ['normal', 'magic', 'rare', 'unique'].includes(first)) r = first as SampleRarity;
  else if (first && rarity?.operator?.startsWith('>')) r = 'rare';
  const clsName = cls?.values[0] ?? '';
  if (/gem/i.test(clsName)) r = 'gem';
  else if (CURRENCY_CLASSES.test(clsName)) r = 'currency';
  const name = base?.values[0] ?? (clsName ? clsName.replace(/s$/, '') : 'Item');
  return { name, rarity: r };
}

/** The block's own actions as keyword to values; a later line of a keyword wins. */
export function styleMap(block: Block): Record<string, string[]> {
  const style: Record<string, string[]> = {};
  for (const a of block.actions) style[a.keyword] = a.values;
  return style;
}
