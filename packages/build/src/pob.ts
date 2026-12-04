import { parsePobItem } from './item';
import { pobSlot } from './slots';
import type { BuildItem, BuildJewel, BuildSkill, BuildSnapshot, BuildTree, SlotId } from './types';
import { child, childrenOf, parseXml, XmlError, type XmlElement } from './xml';

export class BuildParseError extends Error {}

const num = (v: string | undefined, fallback = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/** The child the parent's `active` attribute names, by id or else by 1-based position; the first one otherwise. */
function active(parent: XmlElement | null, name: string, activeAttr: string): XmlElement | null {
  const list = childrenOf(parent, name);
  const want = parent?.attrs[activeAttr];
  const byId = list.find((e) => e.attrs.id !== undefined && e.attrs.id === want);
  const byPosition = list.every((e) => e.attrs.id === undefined) ? list[Number(want) - 1] : undefined;
  return byId ?? byPosition ?? list[0] ?? null;
}

function readItemsById(root: XmlElement): Map<string, BuildItem> {
  const byId = new Map<string, BuildItem>();
  for (const el of childrenOf(child(root, 'Items'), 'Item')) {
    const ranges: Record<number, number> = {};
    for (const r of childrenOf(el, 'ModRange')) ranges[num(r.attrs.id)] = num(r.attrs.range, 0.5);
    byId.set(el.attrs.id ?? '', parsePobItem(el.text, ranges));
  }
  return byId;
}

function readItems(root: XmlElement, byId: Map<string, BuildItem>): Partial<Record<SlotId, BuildItem>> {
  const items = child(root, 'Items');
  const out: Partial<Record<SlotId, BuildItem>> = {};
  // slots of the active item set, or the slots listed directly under Items in older exports
  const set = active(items, 'ItemSet', 'activeItemSet');
  for (const s of [...childrenOf(items, 'Slot'), ...childrenOf(set, 'Slot')]) {
    const slot = pobSlot(s.attrs.name ?? '');
    const item = byId.get(s.attrs.itemId ?? '');
    if (slot && item && s.attrs.itemId !== '0') out[slot] = item;
  }
  return out;
}

/** Jewels in the sockets of the active tree spec that are allocated. */
function readJewels(root: XmlElement, byId: Map<string, BuildItem>, tree: BuildTree | null): BuildJewel[] {
  const spec = active(child(root, 'Tree'), 'Spec', 'activeSpec');
  const taken = new Set(tree?.nodes ?? []);
  const out: BuildJewel[] = [];
  for (const s of childrenOf(child(spec, 'Sockets'), 'Socket')) {
    const item = byId.get(s.attrs.itemId ?? '');
    const nodeId = num(s.attrs.nodeId, NaN);
    if (!item || s.attrs.itemId === '0' || !Number.isInteger(nodeId) || !taken.has(nodeId)) continue;
    out.push({ nodeId, item });
  }
  return out;
}

function readTree(root: XmlElement): BuildTree | null {
  const spec = active(child(root, 'Tree'), 'Spec', 'activeSpec');
  if (!spec) return null;
  const nodes = (spec.attrs.nodes ?? '')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
  return {
    version: spec.attrs.treeVersion ?? '',
    classId: num(spec.attrs.classId),
    ascendancyId: num(spec.attrs.ascendClassId),
    nodes,
  };
}

function readSkills(root: XmlElement): BuildSkill[] {
  const skills = child(root, 'Skills');
  const set = active(skills, 'SkillSet', 'activeSkillSet');
  const groups = [...childrenOf(skills, 'Skill'), ...childrenOf(set, 'Skill')];
  return groups.map((g) => ({
    label: g.attrs.label ?? '',
    enabled: g.attrs.enabled !== 'false',
    source: g.attrs.source ?? g.attrs.slot ?? '',
    gems: childrenOf(g, 'Gem').map((gem) => {
      const skillId = gem.attrs.skillId ?? '';
      return {
        name: gem.attrs.nameSpec ?? '',
        skillId,
        level: num(gem.attrs.level, 1),
        quality: num(gem.attrs.quality),
        enabled: gem.attrs.enabled !== 'false',
        support: /^Support/.test(skillId) || /SupportGem/.test(gem.attrs.gemId ?? ''),
      };
    }),
  }));
}

/** Reads a build from PoB's XML. */
export function parsePobXml(xml: string, origin = 'Path of Building'): BuildSnapshot {
  let root: XmlElement;
  try {
    root = parseXml(xml);
  } catch (err) {
    throw new BuildParseError(
      err instanceof XmlError ? `The build is not valid: ${err.message}` : 'The build is not valid.',
    );
  }
  if (root.name !== 'PathOfBuilding2' && root.name !== 'PathOfBuilding')
    throw new BuildParseError('This is not a Path of Building build.');
  const build = child(root, 'Build');
  if (!build) throw new BuildParseError('The build has no character.');
  const stats: Record<string, number> = {};
  for (const s of childrenOf(build, 'PlayerStat')) {
    const v = Number(s.attrs.value);
    if (s.attrs.stat && Number.isFinite(v)) stats[s.attrs.stat] = v;
  }
  // the main skill's minion, under the same "Minion:" names Path of Building's live numbers use
  for (const s of childrenOf(build, 'MinionStat')) {
    const v = Number(s.attrs.value);
    if (s.attrs.stat && Number.isFinite(v)) stats[`Minion:${s.attrs.stat}`] = v;
  }
  const byId = readItemsById(root);
  const tree = readTree(root);
  return {
    source: 'pob',
    origin,
    character: '',
    className: build.attrs.className ?? '',
    ascendancy: build.attrs.ascendClassName === 'None' ? '' : (build.attrs.ascendClassName ?? ''),
    level: num(build.attrs.level, 1),
    stats,
    equipment: readItems(root, byId),
    jewels: readJewels(root, byId, tree),
    tree,
    skills: readSkills(root),
    notes: (child(root, 'Notes')?.text ?? '').trim(),
    importedAt: Date.now(),
  };
}

/** Skill groups that are on and hold at least one enabled active gem. */
export const enabledSkills = (b: BuildSnapshot): BuildSkill[] =>
  b.skills.filter((s) => s.enabled && s.gems.some((g) => g.enabled && !g.support));
