import { categoryLabel, conditionLines, rangesOf, ruleLabel, sampleOf, styleMap } from './blocks';
import type { BaseFilter, Layered } from './layers';
import { parseHead } from './lines';
import type { CategoryView, Overview, Profile, RuleView } from './types';

export function ruleView(base: BaseFilter, layered: Layered, i: number): RuleView {
  const orig = base.doc.blocks[i]!;
  const head = layered.heads[i];
  const block = (head && parseHead(head)) || orig;
  const sample = sampleOf(block);
  return {
    ref: base.refs[i]!,
    line: orig.start + 1,
    category: base.categories[i]!,
    label: ruleLabel(orig),
    visibility: block.visibility,
    disabled: head === null,
    continues: block.continues,
    style: styleMap(block),
    conditions: conditionLines(block),
    ranges: rangesOf(block),
    sample: sample.name,
    rarity: sample.rarity,
    edited: layered.edited[i]!,
    movedIn: layered.movedIn[i]!,
    movedOut: layered.movedOut[i]!,
  };
}

/** Categories in filter order with their rule counts and a sample label. */
export function overview(base: BaseFilter, layered: Layered, profile: Profile): Overview {
  const map = new Map<string, CategoryView>();
  base.categories.forEach((key, i) => {
    let c = map.get(key);
    if (!c) {
      const v = ruleView(base, layered, i);
      map.set(
        key,
        (c = {
          key,
          label: categoryLabel(key),
          count: 0,
          edited: key in profile.categories,
          sample: v.style,
          sampleName: v.sample,
          sampleRarity: v.rarity,
        }),
      );
    }
    c.count++;
    if (layered.edited[i]) c.edited = true;
  });
  return { categories: [...map.values()], blocks: base.doc.blocks.length, stale: layered.stale };
}

export function rulesIn(base: BaseFilter, layered: Layered, key: string): RuleView[] {
  const out: RuleView[] = [];
  base.categories.forEach((c, i) => {
    if (c === key) out.push(ruleView(base, layered, i));
  });
  return out;
}
