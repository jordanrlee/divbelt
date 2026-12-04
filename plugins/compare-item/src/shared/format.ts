import type { StatRow } from './types';

const num = (n: number, decimals: number, signed: boolean): string => {
  const text = String(Number(n.toFixed(decimals)));
  return signed && n > 0 ? `+${text}` : text;
};

/** One side's value cell: "-" when the item lacks the stat, "Yes" for a line without numbers, "4-7" for ranges. */
export function formatValues(
  values: number[] | null,
  row: Pick<StatRow, 'decimals' | 'signed' | 'unit'>,
): string {
  if (values === null) return '-';
  if (values.length === 0) return 'Yes';
  return values.map((v) => num(v, row.decimals, row.signed)).join('-') + row.unit;
}

/** The change cell, always signed, such as "+12" or "-0.5%"; empty for lines without numbers. */
export function formatDiff(row: Pick<StatRow, 'diff' | 'decimals' | 'unit'>): string {
  if (row.diff === null) return '';
  const decimals = Number.isInteger(row.diff) ? row.decimals : Math.max(row.decimals, 1);
  const rounded = Number(row.diff.toFixed(decimals));
  if (rounded === 0) return `0${row.unit}`;
  return `${rounded > 0 ? '+' : ''}${rounded}${row.unit}`;
}
