import { describe, expect, it } from 'vitest';
import {
  checkLength,
  cleanParts,
  combine,
  compose,
  escapeLiteral,
  noneOf,
  renderTerm,
  SEARCH_LIMIT,
} from '../src/shared/compose';

describe('compose', () => {
  it('cleans parts: trims, drops quotes and blanks, removes repeats ignoring case', () => {
    expect(cleanParts([' "movem" ', '', 'Movem', 'fire res', '  '])).toEqual(['movem', 'fire res']);
  });

  it('renders OR and NOT terms in quotes', () => {
    expect(renderTerm({ parts: ['a', 'b c'] })).toBe('"a|b c"');
    expect(renderTerm({ parts: ['corr'], not: true })).toBe('"!corr"');
    expect(renderTerm({ parts: [' '] })).toBe('');
  });

  it('makes one OR term for any and one term per part for all', () => {
    expect(compose(combine(['a', 'b'], 'any'))).toBe('"a|b"');
    expect(compose(combine(['a', 'b'], 'all'))).toBe('"a" "b"');
    expect(combine([], 'all')).toEqual([]);
  });

  it('joins terms with spaces as AND and puts extra text last as typed', () => {
    const terms = [...combine(['x', 'y'], 'any'), ...noneOf(['bad', 'worse'])];
    expect(compose(terms, '  "!corr" ')).toBe('"x|y" "!bad|worse" "!corr"');
    expect(compose([], '')).toBe('');
    expect(noneOf([''])).toEqual([]);
  });

  it('escapes regex characters for literal text', () => {
    expect(escapeLiteral('+5% (max)')).toBe('\\+5% \\(max\\)');
    expect(new RegExp(escapeLiteral('a.b*c')).test('a.b*c')).toBe(true);
  });

  it('flags text above the limit and counts characters, not bytes', () => {
    expect(SEARCH_LIMIT).toBe(250);
    expect(checkLength('x'.repeat(250))).toEqual({ length: 250, limit: 250, over: false });
    expect(checkLength('x'.repeat(251)).over).toBe(true);
    expect(checkLength('ä'.repeat(10)).length).toBe(10);
    expect(checkLength('abc', 2)).toEqual({ length: 3, limit: 2, over: true });
  });
});
