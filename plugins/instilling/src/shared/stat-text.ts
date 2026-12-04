/** One wording of a stat description, as RePoE stores it. */
export interface StatVariant {
  condition: Array<{ min?: number | null; max?: number | null; negated?: boolean | null }>;
  format: string[];
  index_handlers: string[][];
  string: string;
}

/** One stat description entry, as RePoE stores it; other fields are ignored. */
export interface StatDescription {
  ids: string[];
  English: StatVariant[];
  hidden?: boolean | null;
}

const SCALE: Record<string, (v: number) => number> = {
  negate: (v) => -v,
  per_minute_to_per_second: (v) => v / 60,
  milliseconds_to_seconds: (v) => v / 1000,
  deciseconds_to_seconds: (v) => v / 10,
  divide_by_one_hundred: (v) => v / 100,
  divide_by_one_hundred_and_negate: (v) => -v / 100,
  divide_by_fifty: (v) => v / 50,
  divide_by_fifteen: (v) => v / 15,
  divide_by_ten: (v) => v / 10,
  divide_by_five: (v) => v / 5,
  divide_by_four: (v) => v / 4,
  divide_by_three: (v) => v / 3,
  divide_by_two: (v) => v / 2,
  divide_by_twenty_then_double: (v) => Math.round(v / 20) * 2,
  times_twenty: (v) => v * 20,
  double: (v) => v * 2,
  negate_and_double: (v) => -v * 2,
  add_one: (v) => v + 1,
  subtract_one: (v) => v - 1,
  plus_two_hundred: (v) => v + 200,
};

const DP = /_(\d)dp(_if_required)?$/;

/** Applies the value handlers of one placeholder and returns the shown number text without a sign. */
export function applyHandlers(value: number, handlers: readonly string[]): number | string {
  let v = value;
  let fixed: { dp: number; trim: boolean } | null = null;
  for (const h of handlers) {
    const dp = DP.exec(h);
    const base = dp ? h.slice(0, dp.index) : h;
    const fn = SCALE[base];
    if (!fn) continue;
    v = fn(v);
    if (dp) fixed = { dp: Number(dp[1]), trim: Boolean(dp[2]) };
  }
  if (fixed && !fixed.trim) return v.toFixed(fixed.dp);
  const dp = fixed?.dp ?? 2;
  return Number(v.toFixed(dp));
}

const matches = (v: number, c: StatVariant['condition'][number] | undefined): boolean => {
  if (!c) return true;
  const inside =
    (c.min === null || c.min === undefined || v >= c.min) &&
    (c.max === null || c.max === undefined || v <= c.max);
  return c.negated ? !inside : inside;
};

/** Turns "[Tag|Shown text]" and "[Tag]" game markup into plain text. */
export const stripMarkup = (s: string): string =>
  s.replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2').replace(/\[([^\]|]+)\]/g, '$1');

/** Fills one variant with values; null when no variant fits them. */
export function render(desc: StatDescription, values: number[]): string[] | null {
  const variant = desc.English.find((v) => values.every((x, i) => matches(x, v.condition[i])));
  if (!variant) return null;
  const text = variant.string.replace(/\{(\d+)\}/g, (_m, n: string) => {
    const i = Number(n);
    const shown = applyHandlers(values[i] ?? 0, variant.index_handlers[i] ?? []);
    const plus = variant.format[i] === '+#' && Number(shown) > 0 ? '+' : '';
    return `${plus}${shown}`;
  });
  return stripMarkup(text)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

/** Turns stat id and value pairs into game wording using one or more description files, first file first. */
export class StatTexts {
  private readonly byId = new Map<string, { desc: StatDescription; order: number }>();

  constructor(files: ReadonlyArray<readonly StatDescription[]>) {
    let order = 0;
    for (const file of files) {
      for (const desc of file) {
        order++;
        for (const id of desc.ids) if (!this.byId.has(id)) this.byId.set(id, { desc, order });
      }
    }
  }

  /** Lines for a set of stats, in description order; hidden and unknown stats give no line. */
  lines(stats: Record<string, number>): string[] {
    const used = new Map<StatDescription, number>();
    for (const id of Object.keys(stats)) {
      const hit = this.byId.get(id);
      if (hit && !used.has(hit.desc)) used.set(hit.desc, hit.order);
    }
    return [...used.entries()]
      .sort((a, b) => a[1] - b[1])
      .flatMap(([desc]) => {
        if (desc.hidden) return [];
        return (
          render(
            desc,
            desc.ids.map((id) => stats[id] ?? 0),
          ) ?? []
        );
      });
  }
}
