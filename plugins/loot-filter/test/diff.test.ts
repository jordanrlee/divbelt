import { describe, expect, it } from 'vitest';
import { diffRows, reviewDiff } from '../src/shared/diff';
import { isManagedName, isPlainName, managedName } from '../src/shared/naming';

/** A large filter-like text: many blocks with repeated style lines, like real filters. */
function bigFilter(blocks: number): string[] {
  const lines: string[] = [];
  for (let i = 0; i < blocks; i++)
    lines.push(`Show # $type->t${i % 40} $tier->x${i}`, `\tBaseType == "Base ${i}"`, '\tSetFontSize 40', '');
  return lines;
}

describe('reviewDiff', () => {
  it('finds a small change and an insertion far apart in a large file', () => {
    const a = bigFilter(3200);
    const b = [...a];
    b[5] = '\tBaseType == "Base 1" "Extra"';
    b.splice(12_000, 0, 'Show # DivBelt override', '\tBaseType == "X"');
    const changes = reviewDiff(a.join('\n'), b.join('\n'));
    expect(changes).toEqual([
      { kind: 'removed', line: 5, text: '\tBaseType == "Base 1"' },
      { kind: 'added', line: 5, text: '\tBaseType == "Base 1" "Extra"' },
      { kind: 'added', line: 12_000, text: 'Show # DivBelt override' },
      { kind: 'added', line: 12_001, text: '\tBaseType == "X"' },
    ]);
  });

  it('gives nothing for equal texts and handles empty sides', () => {
    expect(reviewDiff('a\nb', 'a\nb')).toEqual([]);
    expect(reviewDiff('a', 'a\nb\nc')).toEqual([
      { kind: 'added', line: 1, text: 'b' },
      { kind: 'added', line: 2, text: 'c' },
    ]);
    expect(reviewDiff('a\nb', 'b')).toEqual([{ kind: 'removed', line: 0, text: 'a' }]);
  });

  it('is the same every time for the same input', () => {
    const a = bigFilter(300).join('\n');
    const b = a
      .replace('"Base 7"', '"Base 7" "Base 8"')
      .replace('"Base 250"\n', '"Base 250"\n\tSetFontSize 45\n');
    expect(reviewDiff(a, b)).toEqual(reviewDiff(a, b));
  });
});

describe('diffRows', () => {
  it('shows changes with two lines around them and folds the rest', () => {
    const a = Array.from({ length: 20 }, (_v, i) => `line ${i}`);
    const b = [...a];
    b[10] = 'changed';
    const rows = diffRows(a.join('\n'), b.join('\n'));
    expect(rows).toEqual([
      { kind: 'context', old: 9, new: 9, text: 'line 8' },
      { kind: 'context', old: 10, new: 10, text: 'line 9' },
      { kind: 'removed', old: 11, new: null, text: 'line 10' },
      { kind: 'added', old: null, new: 11, text: 'changed' },
      { kind: 'context', old: 12, new: 12, text: 'line 11' },
      { kind: 'context', old: 13, new: 13, text: 'line 12' },
    ]);
    expect(diffRows('same', 'same')).toEqual([]);
  });

  it('marks the unchanged run between two changes as a gap', () => {
    const a = Array.from({ length: 20 }, (_v, i) => `line ${i}`);
    const b = [...a];
    b[2] = 'x';
    b[15] = 'y';
    const rows = diffRows(a.join('\n'), b.join('\n'));
    expect(rows.filter((r) => r.kind === 'gap')).toEqual([{ kind: 'gap', hidden: 8 }]);
  });
});

describe('managed file names', () => {
  it('names the managed file after the base filter and profile', () => {
    expect(managedName('NeverSink 3 Strict.filter', 'Default', true)).toBe(
      'NeverSink 3 Strict (DivBelt).filter',
    );
    expect(managedName('Strict.filter', 'Map: juicing / <fast>', false)).toBe(
      'Strict (DivBelt, Map juicing fast).filter',
    );
    expect(managedName('.filter', '', false)).toBe('Filter (DivBelt).filter');
  });

  it('tells managed names from user names', () => {
    expect(isManagedName('Strict (DivBelt).filter')).toBe(true);
    expect(isManagedName('Strict (DivBelt, Maps).filter')).toBe(true);
    expect(isManagedName('Strict.filter')).toBe(false);
    expect(isManagedName('divbelt.filter')).toBe(false);
    expect(isManagedName('Strict (DivBelt).filter.bak')).toBe(false);
    expect(isManagedName('Strict (exilekit).filter')).toBe(true);
    expect(isManagedName('Strict (exilekit, Maps).filter')).toBe(true);
  });

  it('accepts only plain filter file names', () => {
    expect(isPlainName('Strict.filter')).toBe(true);
    expect(isPlainName('../Strict.filter')).toBe(false);
    expect(isPlainName('C:Strict.filter')).toBe(false);
    expect(isPlainName('Strict.txt')).toBe(false);
  });
});
