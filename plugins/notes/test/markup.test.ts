import { describe, expect, it } from 'vitest';
import { parseBlocks, parseChart, parseInline, plainText } from '../src/shared/markup';

const t = (text: string, bold = false, color: string | null = null) => ({ kind: 'text', text, bold, color });

describe('parseInline', () => {
  it('reads bold, color and icons', () => {
    expect(parseInline('a **b** {#e0a030}c :star: d{/} e')).toEqual([
      t('a '),
      t('b', true),
      t(' '),
      t('c ', false, '#E0A030'),
      { kind: 'icon', name: 'star', color: '#E0A030' },
      t(' d', false, '#E0A030'),
      t(' e'),
    ]);
  });

  it('keeps unclosed bold and color to the end of the line', () => {
    expect(parseInline('**a {#f00}b')).toEqual([t('a ', true), t('b', true, '#FF0000')]);
  });

  it('leaves near misses as text', () => {
    expect(parseInline('10:30:00 {#zz} :Star: {#12}')).toEqual([t('10:30:00 {#zz} :Star: {#12}')]);
  });

  it('gives plain text without icons', () => {
    expect(plainText(parseInline('**Boss** :skull: down'))).toBe('Boss  down');
  });
});

describe('parseBlocks', () => {
  it('reads checkboxes and plain text lines', () => {
    const blocks = parseBlocks(
      'Act 2\n- [ ] Get the key\n- [x] Kill the boss\n  - [X] Nested\nplain - [ ] not a box',
    );
    expect(blocks.map((b) => [b.kind, b.line])).toEqual([
      ['text', 0],
      ['check', 1],
      ['check', 2],
      ['check', 3],
      ['text', 4],
    ]);
    expect(blocks[3]).toMatchObject({ checked: true, indent: 1, text: 'Nested' });
    expect(blocks[1]).toMatchObject({ checked: false, indent: 0, text: 'Get the key' });
  });

  it('accepts an empty checkbox and Windows line ends', () => {
    expect(parseBlocks('- [ ]\r\nnext').map((b) => b.kind)).toEqual(['check', 'text']);
  });

  it('does not treat near misses as checkboxes', () => {
    for (const s of ['-[ ] x', '- [y] x', '- [ ]x', '* [ ] x'])
      expect(parseBlocks(s)[0]!.kind, s).toBe('text');
  });

  it('reads headings and dividers', () => {
    const blocks = parseBlocks('# One\n### Three\n#### Four\n---\n#nospace');
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'heading', 'text', 'divider', 'text']);
    expect(blocks[1]).toMatchObject({ level: 3 });
  });

  it('reads a table with a header, alignment and ragged rows', () => {
    const [table, after] = parseBlocks('| Map | Div |\n|:---|---:|\n| Crypt | 4 |\n| Bog |\nafter');
    expect(table).toMatchObject({ kind: 'table', line: 0, align: ['left', 'right'] });
    if (table?.kind !== 'table') throw new Error('not a table');
    expect(table.head?.map(plainText)).toEqual(['Map', 'Div']);
    expect(table.rows.map((r) => r.map(plainText))).toEqual([
      ['Crypt', '4'],
      ['Bog', ''],
    ]);
    expect(after).toMatchObject({ kind: 'text', line: 4 });
  });

  it('reads a table without a header and an escaped pipe', () => {
    const [table] = parseBlocks('| a \\| b | c |');
    if (table?.kind !== 'table') throw new Error('not a table');
    expect(table.head).toBeNull();
    expect(table.rows[0]!.map(plainText)).toEqual(['a | b', 'c']);
  });

  it('reads a chart fence and keeps line numbers after it', () => {
    const blocks = parseBlocks('top\n```chart bar\nDivine: 12\nExalt: 3\n```\n- [ ] after');
    expect(blocks.map((b) => [b.kind, b.line])).toEqual([
      ['text', 0],
      ['chart', 1],
      ['check', 5],
    ]);
  });

  it('runs an unclosed chart to the end of the body', () => {
    expect(parseBlocks('```chart line\nA: 1, 2').map((b) => b.kind)).toEqual(['chart']);
  });
});

describe('parseChart', () => {
  it('reads a bar chart', () => {
    expect(parseChart('bar', ['title: Loot', 'Divine: 12', 'Exalt: 1,200', 'junk'])).toEqual({
      type: 'bar',
      title: 'Loot',
      labels: ['Divine', 'Exalt'],
      series: [{ name: 'Loot', values: [12, 1200] }],
      error: null,
    });
  });

  it('reads a line chart and fills missing x labels', () => {
    const c = parseChart('line', ['Juice: 3, 5, 4', 'Alch: 1, , 2']);
    expect(c.labels).toEqual(['1', '2', '3']);
    expect(c.series).toEqual([
      { name: 'Juice', values: [3, 5, 4] },
      { name: 'Alch', values: [1, null, 2] },
    ]);
    expect(c.error).toBeNull();
  });

  it('defaults to bar and explains what is wrong', () => {
    expect(parseChart(undefined, []).error).toBe('Add lines like "Divine: 12".');
    expect(parseChart('pie', ['a: 1']).error).toBe('Unknown chart type "pie". Use bar or line.');
    expect(parseChart('bar', ['a: -1']).error).toBe('A bar chart takes values of 0 or more.');
    expect(parseChart('line', ['a: 1']).error).toBe('A line chart needs 2 values or more.');
    expect(parseChart('line', ['a: 1, 2', 'b: 1, 2', 'c: 1, 2', 'd: 1, 2', 'e: 1, 2']).error).toBe(
      'A line chart shows up to 4 series.',
    );
  });
});
