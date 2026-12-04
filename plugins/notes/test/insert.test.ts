import { describe, expect, it } from 'vitest';
import { applyEdit, cycleHeading, insertBlock, insertInline, toggleChecks, wrap } from '../src/ui/insert';

const run = (value: string, edit: ReturnType<typeof wrap>) => {
  const out = applyEdit(value, edit);
  return { out, selected: out.slice(edit.selFrom, edit.selTo) };
};

describe('wrap', () => {
  it('wraps a selection and keeps it selected', () => {
    expect(run('kill the boss', wrap('kill the boss', 9, 13, '**', '**', 'bold'))).toEqual({
      out: 'kill the **boss**',
      selected: 'boss',
    });
  });

  it('inserts a selected placeholder with no selection', () => {
    expect(run('a b', wrap('a b', 2, 2, '{#AF6025}', '{/}', 'colored text'))).toEqual({
      out: 'a {#AF6025}colored text{/}b',
      selected: 'colored text',
    });
  });
});

describe('cycleHeading', () => {
  it('steps through the levels and back', () => {
    let v = 'top\nBoss room\nend';
    const at = 6;
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      v = applyEdit(v, cycleHeading(v, at));
      seen.push(v.split('\n')[1]!);
    }
    expect(seen).toEqual(['# Boss room', '## Boss room', '### Boss room', 'Boss room']);
  });
});

describe('toggleChecks', () => {
  it('turns lines into checkboxes, keeping indent', () => {
    const v = 'one\n  two\nthree';
    expect(applyEdit(v, toggleChecks(v, 0, 9))).toBe('- [ ] one\n  - [ ] two\nthree');
  });

  it('turns checkbox lines back when all are boxes', () => {
    const v = '- [x] one\n- [ ] two';
    expect(applyEdit(v, toggleChecks(v, 0, v.length))).toBe('one\ntwo');
  });

  it('works on an empty line and ignores a trailing line break in the selection', () => {
    expect(applyEdit('', toggleChecks('', 0, 0))).toBe('- [ ] ');
    const v = 'a\nb';
    expect(applyEdit(v, toggleChecks(v, 0, 2))).toBe('- [ ] a\nb');
  });
});

describe('insertBlock', () => {
  it('puts the block on its own lines with the cursor on the line after', () => {
    const cases: Array<[string, number, string, string]> = [
      ['ab', 1, 'a\n---\nb', 'b'],
      ['a\n', 2, 'a\n---\n', ''],
      ['', 0, '---\n', ''],
      ['a', 1, 'a\n---\n', ''],
      ['a\nb', 1, 'a\n---\nb', 'b'],
    ];
    for (const [value, at, out, rest] of cases) {
      const e = insertBlock(value, at, at, '---');
      expect(applyEdit(value, e), value).toBe(out);
      expect(out.slice(e.selFrom), value).toBe(rest);
    }
  });
});

describe('insertInline', () => {
  it('replaces the selection and puts the cursor after', () => {
    const e = insertInline(2, 5, ':star:');
    expect(applyEdit('a xyz b', e)).toBe('a :star: b');
    expect(e.selFrom).toBe(8);
  });
});
