import type { Material } from './format';
import type { CostLine } from './types';

/** Prices each material with `price` (divine orbs for one unit, or null) and sums the known lines. */
export function costOf(
  materials: readonly Material[],
  price: (name: string) => number | null,
): { lines: CostLine[]; total: number; missing: string[] } {
  const lines: CostLine[] = [];
  const missing: string[] = [];
  let total = 0;
  for (const m of materials) {
    const each = price(m.name);
    if (each === null || !Number.isFinite(each)) {
      missing.push(m.name);
      lines.push({ name: m.name, count: m.count, value: null });
      continue;
    }
    const value = each * m.count;
    total += value;
    lines.push({ name: m.name, count: m.count, value });
  }
  return { lines, total, missing };
}
