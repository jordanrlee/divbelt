import { StatTexts, type StatDescription } from './stat-text';
import type { Emotion, GameSnapshot, Notable } from './types';

/** The fields of a RePoE base item the tool reads. */
export interface RawEmotionBase {
  name: string;
  item_class: string;
  release_state: string;
  properties?: { directions?: string | null } | null;
  visual_identity?: { dds_file?: string } | null;
}

/** The fields of a RePoE passive tree node the tool reads. */
export interface RawPassive {
  name?: string;
  is_notable?: boolean;
  is_keystone?: boolean;
  is_jewel_socket?: boolean;
  ascendancy?: string | null;
  stats?: Record<string, number>;
}

export interface RawTree {
  passives: Record<string, RawPassive>;
  groups: Record<string, { passives?: Array<{ hash: number }> }>;
}

/** The game names the place that instils amulets in the item directions. */
const INSTILS_AMULETS = /instil amulets/i;
const FAMILY: Array<{ re: RegExp; family: Emotion['family'] }> = [
  { re: /\/DistilledEmotion(\d+)$/, family: 'regular' },
  { re: /\/EndgameDistilledEmotion(\d+)$/, family: 'potent' },
];
const FAMILY_ORDER: Record<Emotion['family'], number> = { regular: 0, potent: 1, other: 2 };

/** "Diluted Liquid Ire" gives "Ire". */
export const shortName = (name: string): string => {
  const i = name.lastIndexOf('Liquid ');
  return i >= 0 ? name.slice(i + 'Liquid '.length).trim() || name : name;
};

/** The emotions that instil amulets, lowest first, from RePoE base items. */
export function emotionsFrom(bases: Record<string, RawEmotionBase>): Emotion[] {
  const out: Emotion[] = [];
  for (const [id, b] of Object.entries(bases)) {
    if (b.release_state !== 'released' || b.item_class !== 'StackableCurrency' || !b.name) continue;
    if (!INSTILS_AMULETS.test(b.properties?.directions ?? '')) continue;
    const fam = FAMILY.map((f) => ({ f, m: f.re.exec(id) })).find((x) => x.m);
    out.push({
      key: id.slice(id.lastIndexOf('/') + 1),
      name: b.name,
      short: shortName(b.name),
      family: fam?.f.family ?? 'other',
      rank: fam ? Number(fam.m![1]) : 0,
      art: b.visual_identity?.dds_file ?? null,
    });
  }
  out.sort(
    (a, b) =>
      FAMILY_ORDER[a.family] - FAMILY_ORDER[b.family] || a.rank - b.rank || a.name.localeCompare(b.name),
  );
  return out;
}

/** Notables of the main passive tree that sit on the tree, with their stat lines; one per name. */
export function notablesFrom(tree: RawTree, texts: StatTexts): Notable[] {
  const placed = new Set<number>();
  for (const g of Object.values(tree.groups)) for (const p of g.passives ?? []) placed.add(p.hash);
  const byName = new Map<string, Notable>();
  for (const [key, p] of Object.entries(tree.passives)) {
    const hash = Number(key);
    if (!p.is_notable || p.is_keystone || p.is_jewel_socket || p.ascendancy) continue;
    const name = p.name?.trim();
    if (!name || !placed.has(hash) || byName.has(name)) continue;
    const lines = texts.lines(p.stats ?? {});
    if (!lines.length) continue;
    byName.set(name, { hash, name, lines });
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Builds the snapshot from the four RePoE files. */
export function buildSnapshot(
  files: { bases: unknown; tree: unknown; passiveText: unknown; statText: unknown },
  version: string | null,
  now: number,
): GameSnapshot {
  const texts = new StatTexts([files.passiveText as StatDescription[], files.statText as StatDescription[]]);
  const emotions = emotionsFrom(files.bases as Record<string, RawEmotionBase>);
  const notables = notablesFrom(files.tree as RawTree, texts);
  if (!emotions.length) throw new Error('The game data has no instilling emotions.');
  if (!notables.length) throw new Error('The game data has no notable passives.');
  return { version, builtAt: now, emotions, notables };
}
