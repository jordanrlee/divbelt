import { parseModLine } from '@divbelt/item-parser';
import { DEFAULT_SLOT, effectFits, slotById } from './slots';
import {
  MAX_COMPARE,
  MAX_SOCKETS,
  type Augment,
  type AugmentView,
  type Plan,
  type PlanItem,
  type PriceText,
  type StatLine,
} from './types';

/** Template key with signs dropped, so "+#%" and "-#%" share a stat. */
const shapeOf = (template: string): string =>
  template.replace(/[+-]#/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();

export function statLine(text: string): StatLine {
  const m = parseModLine(text, 'rune');
  return {
    text: m.text,
    shape: shapeOf(m.template),
    label: m.template,
    value: m.values[0] ?? null,
  };
}

/** Effect lines of an augment in a slot; empty when it does not fit. */
export function linesIn(a: Augment, slotId: string): { lines: string[]; bonded: string[] } {
  const fit = a.effects.filter((e) => effectFits(e, slotId));
  return { lines: fit.flatMap((e) => e.lines), bonded: fit.flatMap((e) => e.bonded) };
}

export const fits = (a: Augment, slotId: string): boolean => linesIn(a, slotId).lines.length > 0;

/** The limit in plain words, such as "1 Ancient Augment per item". */
export function limitText(a: Pick<Augment, 'limit'>): string | null {
  if (!a.limit) return null;
  return a.limit.label ? `${a.limit.max} ${a.limit.label} per item` : `${a.limit.max} per item`;
}

export function augmentView(
  a: Augment,
  slotId: string,
  extra: { icon: string | null; price: PriceText | null },
): AugmentView | null {
  const { lines, bonded } = linesIn(a, slotId);
  if (!lines.length) return null;
  return {
    key: a.key,
    name: a.name,
    family: a.family,
    kind: a.kind,
    level: a.level,
    limit: limitText(a),
    lines: lines.map(statLine),
    bonded: bonded.map(statLine),
    icon: extra.icon,
    price: extra.price,
  };
}

/** Why an augment cannot go into a socket because of its limit, or null when it can. */
export function limitProblem(
  byKey: ReadonlyMap<string, Augment>,
  sockets: ReadonlyArray<string | null>,
  index: number,
  key: string,
): string | null {
  const a = byKey.get(key);
  if (!a?.limit) return null;
  const { max, group } = a.limit;
  const others = sockets.filter((k, i) => i !== index && k !== null) as string[];
  const same = others.filter((k) => (group ? byKey.get(k)?.limit?.group === group : k === key)).length;
  if (same < max) return null;
  return a.limit.label
    ? `An item can hold only ${max} ${a.limit.label}. Replace the one in the other socket first.`
    : `An item can hold only ${max} ${a.name}.`;
}

/** Every limit the sockets break, once per augment or group. */
export function limitWarnings(
  byKey: ReadonlyMap<string, Augment>,
  sockets: ReadonlyArray<string | null>,
): string[] {
  const out = new Map<string, string>();
  for (const key of sockets) {
    const a = key ? byKey.get(key) : undefined;
    if (!a?.limit) continue;
    const id = a.limit.group ?? a.key;
    const count = sockets.filter((k) => {
      const b = k ? byKey.get(k) : undefined;
      return a.limit!.group ? b?.limit?.group === a.limit!.group : k === a.key;
    }).length;
    if (count > a.limit.max && !out.has(id))
      out.set(id, `Only ${a.limit.max} ${a.limit.label ?? a.name} per item; the plan has ${count}.`);
  }
  return [...out.values()];
}

const num = (n: number) => String(Number(n.toFixed(2)));

/** Adds up lines of the same stat, such as two "+14% to Fire Resistance" into one "+28%". */
export function sumLines(lines: readonly string[]): string[] {
  const groups = new Map<string, { template: string; values: number[]; count: number }>();
  for (const line of lines) {
    const m = parseModLine(line, 'rune');
    const g = groups.get(m.template);
    if (!g) groups.set(m.template, { template: m.template, values: [...m.values], count: 1 });
    else if (g.values.length === m.values.length) {
      g.values = g.values.map((v, i) => v + m.values[i]!);
      g.count += 1;
    }
  }
  return [...groups.values()].map((g) => {
    let i = 0;
    return g.template.replace(/[+-]?#/g, (tok) => {
      const v = g.values[i++] ?? 0;
      if (tok === '#') return num(v);
      return v < 0 ? `-${num(-v)}` : `+${num(v)}`;
    });
  });
}

/** Sockets resized to n, keeping what fits. */
export function resizeSockets(sockets: ReadonlyArray<string | null>, n: number): Array<string | null> {
  const size = Math.min(MAX_SOCKETS, Math.max(1, Math.round(n) || 1));
  return Array.from({ length: size }, (_, i) => sockets[i] ?? null);
}

export function newPlan(slotId: string = DEFAULT_SLOT): Plan {
  const s = slotById(slotId) ?? slotById(DEFAULT_SLOT)!;
  return { slot: s.id, sockets: resizeSockets([], s.sockets), item: null, compare: [] };
}

const RARITIES = new Set(['normal', 'magic', 'rare', 'unique', 'currency', 'gem', 'quest', 'other']);
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : null);

function cleanItem(v: unknown): PlanItem | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const baseType = str(o.baseType);
  if (!baseType) return null;
  const lines = Array.isArray(o.socketLines)
    ? o.socketLines.map((l) => str(l)).filter((l) => l !== null)
    : [];
  return {
    name: str(o.name),
    baseType,
    rarity: (RARITIES.has(String(o.rarity)) ? o.rarity : 'normal') as PlanItem['rarity'],
    socketLines: lines.slice(0, 40),
    unknownLines:
      typeof o.unknownLines === 'number' && o.unknownLines >= 0
        ? Math.min(40, Math.floor(o.unknownLines))
        : 0,
  };
}

/** A stored plan made safe: a known slot, 1 to 6 sockets, and short lists. */
export function cleanPlan(v: unknown): Plan {
  if (!v || typeof v !== 'object') return newPlan();
  const o = v as Record<string, unknown>;
  const slot = typeof o.slot === 'string' && slotById(o.slot) ? o.slot : null;
  if (!slot) return newPlan();
  const raw = Array.isArray(o.sockets) ? o.sockets : [];
  const sockets = resizeSockets(
    raw.map((k) => (typeof k === 'string' && k ? k.slice(0, 120) : null)),
    raw.length || slotById(slot)!.sockets,
  );
  const compare = Array.isArray(o.compare)
    ? [...new Set(o.compare.filter((k): k is string => typeof k === 'string' && !!k))].slice(0, MAX_COMPARE)
    : [];
  return { slot, sockets, item: cleanItem(o.item), compare };
}

/** The ratio k when every value of a line is k times the augment's values; null when none fits. */
function multiple(line: StatLine & { values: number[] }, of: number[]): number | null {
  if (line.values.length !== of.length) return null;
  if (!of.length) return 1;
  let k: number | null = null;
  for (let i = 0; i < of.length; i++) {
    if (!of[i]) return null;
    const r = line.values[i]! / of[i]!;
    if (Math.abs(r - Math.round(r)) > 1e-6 || Math.round(r) < 1) return null;
    if (k !== null && Math.round(r) !== k) return null;
    k = Math.round(r);
  }
  return k;
}

/** Guesses the augments behind an item's socketed lines; lines that fit no augment count as unknown. */
export function detectSockets(
  lines: readonly string[],
  augments: readonly AugmentView[],
  count: number,
): { sockets: Array<string | null>; unknown: number } {
  const parsed = lines.map((l) => {
    const m = parseModLine(l, 'rune');
    return { ...statLine(l), values: m.values };
  });
  const allShapes = new Set(parsed.map((p) => p.shape));
  const picked: string[] = [];
  const used = new Set<string>();
  let unknown = 0;
  for (const line of parsed) {
    if (used.has(line.shape)) continue;
    let best: { a: AugmentView; k: number; whole: boolean } | null = null;
    for (const a of augments) {
      const own = a.lines.find((l) => l.shape === line.shape);
      if (!own) continue;
      const k = multiple(line, parseModLine(own.text, 'rune').values);
      if (k === null) continue;
      const whole = a.lines.every((l) => allShapes.has(l.shape));
      if (!best || (whole && !best.whole) || (whole === best.whole && k < best.k)) best = { a, k, whole };
    }
    const room = count - picked.length;
    if (!best || room <= 0) {
      unknown += 1;
      continue;
    }
    for (let i = 0; i < Math.min(best.k, room); i++) picked.push(best.a.key);
    for (const l of best.a.lines) used.add(l.shape);
  }
  return { sockets: resizeSockets(picked, count), unknown };
}
