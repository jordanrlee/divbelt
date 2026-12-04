import { sameZone } from './timer';
import type { RunRecord, RunSummary, Split } from './types';

const zoneKey = (s: Split) => s.areaId ?? `name:${s.name.trim().toLowerCase()}`;

/** The route of a run: its zone splits in order, as one key. */
export const routeOf = (splits: readonly Split[]): string =>
  splits
    .filter((s) => s.kind === 'zone')
    .map(zoneKey)
    .join('>');

/** The personal best id per route: the run the user marked, else the fastest run that was never paused. */
export function bestPerRoute(runs: readonly Omit<RunSummary, 'pb'>[]): Map<string, string> {
  const best = new Map<string, Omit<RunSummary, 'pb'>>();
  const better = (a: Omit<RunSummary, 'pb'>, b: Omit<RunSummary, 'pb'> | undefined) => {
    if (!a.marked && a.paused) return false;
    if (!b) return true;
    if (a.marked !== b.marked) return a.marked;
    if (a.marked) return a.endedAt > b.endedAt;
    return a.totalMs < b.totalMs || (a.totalMs === b.totalMs && a.endedAt < b.endedAt);
  };
  for (const r of runs) if (better(r, best.get(r.route))) best.set(r.route, r);
  return new Map([...best].map(([route, r]) => [route, r.id]));
}

const sameSplit = (a: Split, b: Split) =>
  a.kind === b.kind && (a.kind === 'zone' ? sameZone(a, b) : a.name === b.name);

/** How many leading zone splits two runs share. */
export function sharedPrefix(a: readonly Split[], b: readonly Split[]): number {
  const za = a.filter((s) => s.kind === 'zone');
  const zb = b.filter((s) => s.kind === 'zone');
  let i = 0;
  while (i < za.length && i < zb.length && sameZone(za[i]!, zb[i]!)) i++;
  return i;
}

/** The personal best a run compares against: the most shared leading zones, then the fastest. */
export function pickReference(splits: readonly Split[], bests: readonly RunRecord[]): RunRecord | null {
  let pick: RunRecord | null = null;
  let pickShared = -1;
  for (const r of bests) {
    const shared = sharedPrefix(splits, r.splits);
    if (shared > pickShared || (shared === pickShared && pick && r.totalMs < pick.totalMs)) {
      pick = r;
      pickShared = shared;
    }
  }
  return pick;
}

/** Each split's run time minus the matching reference split; null where the reference has none. */
export function splitDeltas(splits: readonly Split[], reference: RunRecord | null): Array<number | null> {
  if (!reference) return splits.map(() => null);
  return splits.map((s) => {
    const ref = reference.splits.find((r) => sameSplit(s, r));
    return ref ? s.elapsed - ref.elapsed : null;
  });
}
