import { formatTime } from './format';
import type { RunRecord } from './types';

export type ExportFormat = 'json' | 'csv';

const iso = (t: number) => new Date(t).toISOString();

/** Runs as a JSON document with times in milliseconds and as text. */
export function runsToJson(runs: readonly RunRecord[], pbIds: ReadonlySet<string>): string {
  return JSON.stringify(
    {
      format: 'divbelt-speedrun',
      version: 1,
      runs: runs.map((r) => ({
        id: r.id,
        startedAt: iso(r.startedAt),
        endedAt: iso(r.endedAt),
        totalMs: r.totalMs,
        total: formatTime(r.totalMs),
        paused: r.paused,
        personalBest: pbIds.has(r.id),
        splits: r.splits.map((s) => ({
          name: s.name,
          areaId: s.areaId,
          kind: s.kind,
          elapsedMs: s.elapsed,
          time: formatTime(s.elapsed),
          at: iso(s.at),
        })),
      })),
    },
    null,
    2,
  );
}

const CSV_HEAD = [
  'run',
  'started',
  'total_ms',
  'total',
  'paused',
  'personal_best',
  'split',
  'name',
  'area_id',
  'kind',
  'elapsed_ms',
  'time',
];

/** Quotes a CSV field when it holds a comma, a quote or a line break. */
export const csvField = (v: string | number | boolean | null): string => {
  const s = v === null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Runs as CSV with one row per split; a run without splits gets one row with empty split fields. */
export function runsToCsv(runs: readonly RunRecord[], pbIds: ReadonlySet<string>): string {
  const rows: Array<Array<string | number | boolean | null>> = [CSV_HEAD];
  for (const r of runs) {
    const head = [r.id, iso(r.startedAt), r.totalMs, formatTime(r.totalMs), r.paused, pbIds.has(r.id)];
    if (r.splits.length === 0) rows.push([...head, null, null, null, null, null, null]);
    r.splits.forEach((s, i) =>
      rows.push([...head, i + 1, s.name, s.areaId, s.kind, s.elapsed, formatTime(s.elapsed)]),
    );
  }
  return rows.map((row) => row.map(csvField).join(',')).join('\r\n') + '\r\n';
}

/** A file name for an export, from the run start date or "all". */
export function exportName(run: { startedAt: number } | null, format: ExportFormat): string {
  const stamp = run ? iso(run.startedAt).slice(0, 19).replace(/[:T]/g, '-') : 'all';
  return `speedrun-${stamp}.${format}`;
}
