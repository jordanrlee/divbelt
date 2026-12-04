import {
  bonePart,
  categoryClasses,
  className,
  detectCategory,
  detectDefence,
  detectItemLevel,
  findBase,
  type BaseName,
} from './item';
import {
  classOfOffered,
  DEFENCE_TAGS,
  defenceOfOffered,
  existingGroups,
  matchChoices,
  offeredMods,
  revealCandidates,
  type WosIndex,
} from './pool';
import { choiceLine, pickBestText, usefulLines, withNumericPrefix } from './text';
import type { Bone, ItemRead, PoolView, ScanRead, ScanStatus, ScanView, WosSettings } from './types';

/** The three reads of one choice row: thresholded, soft and the left part only. */
export interface RowReads {
  sharp: string;
  soft: string;
  prefix: string;
}

/** True when the sharp read starts with a value, so the left part need not be read. */
export const startsWithValue = (sharp: string): boolean => /^[+-]?\s*\d/.test(sharp.trimStart());

/** The mod text of one row from its reads: the best read, with a lost leading value put back. */
export const rowText = (r: RowReads): string =>
  choiceLine(withNumericPrefix(pickBestText(r.sharp, r.soft), r.prefix));

/** What the item tooltip text says about the item; a base found in the game data wins over keywords. */
export function readItem(ix: WosIndex, text: string, bases: BaseName[] = []): ItemRead {
  const lines = usefulLines(text);
  const base = bases.length ? findBase(lines, bases) : null;
  const pools = base ? ix.poolsOfBase(base.id) : [];
  const itemLevel = detectItemLevel(text);
  if (base && pools.length) {
    const itemClass = pools[0]!.itemClass;
    const defence = pools[0]!.tags.find((t) => (DEFENCE_TAGS as readonly string[]).includes(t)) ?? '';
    return {
      category: className(itemClass),
      classes: [itemClass],
      defence,
      itemLevel,
      baseName: base.name,
      baseId: base.id,
    };
  }
  const category = detectCategory(text);
  return {
    category,
    classes: categoryClasses(category),
    defence: detectDefence(text),
    itemLevel,
    baseName: base?.name ?? null,
    baseId: null,
  };
}

const MESSAGES: Record<Exclude<ScanStatus, 'ok'>, string> = {
  idle: 'Open the revealed choices in the game, then press the scan hotkey.',
  scanning: 'Reading the screen',
  'not-found': 'The three revealed choices were not found. Open them in the game and press the hotkey again.',
  'no-game': 'The game window was not found.',
  error: 'The screen could not be read.',
};

/** A view without choices for a scan that did not get that far. */
export function emptyView(status: Exclude<ScanStatus, 'ok'>, s: WosSettings, message?: string): ScanView {
  return {
    status,
    message: message ?? MESSAGES[status],
    at: null,
    item: null,
    itemLabel: null,
    classSource: 'none',
    defence: '',
    bonePart: null,
    choices: [],
    warning: null,
    bone: s.bone,
    omen: s.omen,
  };
}

interface LookupKey {
  classes: string[];
  label: string | null;
  source: ScanView['classSource'];
  baseId: string | null;
  defence: string;
}

/** The item key the lookup uses: the setting, else the tooltip read, else the one item type and defence that hold every revealed mod. */
function lookupKey(ix: WosIndex, read: ScanRead | null, s: WosSettings): LookupKey {
  const item = read?.item ?? null;
  const lines = read?.choices ?? [];
  let key: Omit<LookupKey, 'defence'>;
  if (s.itemClass !== 'auto')
    key = {
      classes: [s.itemClass],
      label: className(s.itemClass),
      source: 'setting',
      baseId: item?.classes.includes(s.itemClass) ? item.baseId : null,
    };
  else if (item?.classes.length)
    key = { classes: item.classes, label: item.category, source: 'screen', baseId: item.baseId };
  else {
    const fit = classOfOffered(ix, lines);
    key = fit
      ? { classes: [fit], label: className(fit), source: 'mods', baseId: null }
      : { classes: [], label: null, source: 'none', baseId: null };
  }
  let defence = item?.defence ?? '';
  if (key.classes.length && !defence && !key.baseId) {
    const offered = offeredMods(ix, lines, { classes: key.classes, defence: '' });
    defence = defenceOfOffered(ix, key.classes, offered) ?? '';
  }
  return { ...key, defence };
}

/** The bone the lookup uses: there is no ancient cranium, so jewels fall back to preserved. */
const boneFor = (classes: string[], bone: Bone): Bone =>
  bone === 'ancient' && bonePart(classes[0] ?? null) === 'Cranium' ? 'preserved' : bone;

/** The result of a scan for the current options; the options change the lookup, never the read. */
export function buildView(ix: WosIndex, read: ScanRead, s: WosSettings): ScanView {
  const key = lookupKey(ix, read, s);
  const opts = {
    classes: key.classes,
    defence: key.defence,
    baseId: key.baseId,
    itemLevel: read.item.itemLevel,
    bone: boneFor(key.classes, s.bone),
    omen: s.omen,
  };
  const groups = key.classes.length ? existingGroups(ix, read.itemText, opts) : [];
  const choices = matchChoices(ix, read.choices, { ...opts, existingGroups: groups });
  const part = bonePart(key.classes[0] ?? null);
  let warning: string | null = null;
  if (!key.classes.length)
    warning = 'The item type was not read, so weights are not shown. Pick the item type on the tool page.';
  else if (s.bone === 'gnawed' && read.item.itemLevel !== null && read.item.itemLevel >= 65)
    warning = 'A gnawed bone works only on items of item level 64 or lower.';
  else if (s.bone === 'ancient' && part === 'Cranium')
    warning = 'There is no ancient cranium; weights use a preserved cranium.';
  else if (read.item.itemLevel === null)
    warning =
      s.bone === 'gnawed'
        ? 'The item level was not read; weights assume item level 64.'
        : 'The item level was not read; weights include every tier.';
  return {
    status: 'ok',
    message: choices.some((c) => c.matched) ? '' : 'No revealed choice matched a known mod.',
    at: read.at,
    item: read.item,
    itemLabel: key.label,
    classSource: key.source,
    defence: key.defence,
    bonePart: part,
    choices,
    warning,
    bone: s.bone,
    omen: s.omen,
  };
}

/** Every mod a reveal can offer on the item of the last scan, or of the item type setting. */
export function buildPoolView(ix: WosIndex, read: ScanRead | null, s: WosSettings): PoolView {
  const key = lookupKey(ix, read, s);
  if (!key.classes.length)
    return { itemLabel: null, candidates: [], ordinaryTotal: 0, exclusiveTotal: 0, warning: null };
  const c = revealCandidates(ix, {
    classes: key.classes,
    defence: key.defence,
    baseId: key.baseId,
    itemLevel: read?.item.itemLevel ?? null,
    bone: boneFor(key.classes, s.bone),
    omen: s.omen,
  });
  return {
    itemLabel: key.label,
    candidates: c.list,
    ordinaryTotal: c.ordinaryTotal,
    exclusiveTotal: c.exclusiveTotal,
    warning: c.blocked,
  };
}
