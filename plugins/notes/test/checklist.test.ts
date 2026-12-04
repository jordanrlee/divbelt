import { describe, expect, it } from 'vitest';
import { progress, toggleLine } from '../src/shared/checklist';
import { nextNoteId, resolveActive, type Note } from '../src/shared/types';

describe('toggleLine', () => {
  it('flips one checkbox and keeps every other byte', () => {
    const body = 'Top\r\n- [ ] One\n  - [x] Two';
    expect(toggleLine(body, 1)).toBe('Top\r\n- [x] One\n  - [x] Two');
    expect(toggleLine(body, 2)).toBe('Top\r\n- [ ] One\n  - [ ] Two');
    expect(toggleLine(toggleLine(body, 1), 1)).toBe(body);
  });

  it('leaves text lines and missing lines alone', () => {
    expect(toggleLine('Top\n- [ ] One', 0)).toBe('Top\n- [ ] One');
    expect(toggleLine('Top', 5)).toBe('Top');
    expect(toggleLine('- [X]', 0)).toBe('- [ ]');
  });
});

describe('progress', () => {
  it('counts checked boxes', () => {
    expect(progress('a\n- [x] b\n- [ ] c\n- [x] d')).toEqual({ done: 2, total: 3 });
    expect(progress('no boxes')).toEqual({ done: 0, total: 0 });
  });

  it('skips checkbox lines inside a chart', () => {
    expect(progress('- [x] a\n```chart bar\n- [ ] b: 1\n```')).toEqual({ done: 1, total: 1 });
  });
});

describe('active note', () => {
  const note = (id: number): Note => ({ id, title: '', body: '', sort: id, updatedAt: 0 });
  const notes = [note(4), note(7), note(9)];

  it('falls back to the first note when the chosen one is gone', () => {
    expect(resolveActive(notes, 7)).toBe(7);
    expect(resolveActive(notes, 3)).toBe(4);
    expect(resolveActive(notes, null)).toBe(4);
    expect(resolveActive([], 7)).toBeNull();
  });

  it('steps to the next note and wraps', () => {
    expect(nextNoteId(notes, 4)).toBe(7);
    expect(nextNoteId(notes, 9)).toBe(4);
    expect(nextNoteId(notes, null)).toBe(4);
    expect(nextNoteId([], 4)).toBeNull();
  });
});
