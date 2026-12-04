import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  blockLines,
  parseInline,
  parseMarkdown,
  safeHref,
  type Block,
  type Inline,
} from '../src/shared/markdown';

const DOCS = fileURLToPath(new URL('../../../docs/features', import.meta.url));

describe('parseInline', () => {
  it('reads text, inline code, bold and italic', () => {
    expect(parseInline('Press **Save** or `Enter` to *keep* it')).toEqual([
      { t: 'text', v: 'Press ' },
      { t: 'strong', c: [{ t: 'text', v: 'Save' }] },
      { t: 'text', v: ' or ' },
      { t: 'code', v: 'Enter' },
      { t: 'text', v: ' to ' },
      { t: 'em', c: [{ t: 'text', v: 'keep' }] },
      { t: 'text', v: ' it' },
    ]);
  });

  it('keeps markup inside inline code as text', () => {
    expect(parseInline('`**not bold** <b>`')).toEqual([{ t: 'code', v: '**not bold** <b>' }]);
    expect(parseInline('`` a ` b ``')).toEqual([{ t: 'code', v: 'a ` b' }]);
  });

  it('nests code inside bold', () => {
    expect(parseInline('**The `x` key:** rest')).toEqual([
      {
        t: 'strong',
        c: [
          { t: 'text', v: 'The ' },
          { t: 'code', v: 'x' },
          { t: 'text', v: ' key:' },
        ],
      },
      { t: 'text', v: ' rest' },
    ]);
  });

  it('leaves lone stars and unclosed markers as text', () => {
    expect(parseInline('2 * 3 * 4')).toEqual([{ t: 'text', v: '2 * 3 * 4' }]);
    expect(parseInline('**open')).toEqual([{ t: 'text', v: '**open' }]);
    expect(parseInline('a `tick')).toEqual([{ t: 'text', v: 'a `tick' }]);
  });

  it('reads links with a label and a target', () => {
    expect(parseInline('See [the **guide**](https://example.com/a?b=1 "title").')).toEqual([
      { t: 'text', v: 'See ' },
      {
        t: 'link',
        href: 'https://example.com/a?b=1',
        c: [
          { t: 'text', v: 'the ' },
          { t: 'strong', c: [{ t: 'text', v: 'guide' }] },
        ],
      },
      { t: 'text', v: '.' },
    ]);
    expect(parseInline('[a] b (c)')).toEqual([{ t: 'text', v: '[a] b (c)' }]);
  });

  it('links bare https addresses without trailing punctuation', () => {
    expect(parseInline('Open https://poe.ninja/poe2/builds, then (https://a.b/c).')).toEqual([
      { t: 'text', v: 'Open ' },
      {
        t: 'link',
        href: 'https://poe.ninja/poe2/builds',
        c: [{ t: 'text', v: 'https://poe.ninja/poe2/builds' }],
      },
      { t: 'text', v: ', then (' },
      { t: 'link', href: 'https://a.b/c', c: [{ t: 'text', v: 'https://a.b/c' }] },
      { t: 'text', v: ').' },
    ]);
  });

  it('reads backslash escapes', () => {
    expect(parseInline('\\*not em\\* and a \\| pipe')).toEqual([{ t: 'text', v: '*not em* and a | pipe' }]);
  });

  it('keeps raw HTML as plain text', () => {
    const html = '<script>alert(1)</script><img src=x onerror="y">';
    expect(parseInline(html)).toEqual([{ t: 'text', v: html }]);
  });
});

describe('safeHref', () => {
  it('allows only https targets', () => {
    expect(safeHref('https://poe.ninja/x')).toBe('https://poe.ninja/x');
    expect(safeHref('http://poe.ninja/x')).toBeNull();
    expect(safeHref('javascript:alert(1)')).toBeNull();
    expect(safeHref('../plugin-guide.md')).toBeNull();
    expect(safeHref('file:///C:/x')).toBeNull();
  });
});

describe('parseMarkdown', () => {
  const text = (v: string): Inline[] => [{ t: 'text', v }];

  it('reads headings, paragraphs and rules', () => {
    expect(parseMarkdown('# Title\n\nOne line\nnext line.\n\n## Part ##\n---\n### Small')).toEqual([
      { t: 'heading', level: 1, c: text('Title') },
      { t: 'para', c: text('One line next line.') },
      { t: 'heading', level: 2, c: text('Part') },
      { t: 'rule' },
      { t: 'heading', level: 3, c: text('Small') },
    ]);
  });

  it('ends a paragraph at a heading or a list', () => {
    expect(parseMarkdown('Intro\n- a\n- b\nAfter\n## H')).toEqual([
      { t: 'para', c: text('Intro') },
      {
        t: 'list',
        ordered: false,
        start: 1,
        items: [
          { c: text('a'), sub: [] },
          { c: text('b After'), sub: [] },
        ],
      },
      { t: 'heading', level: 2, c: text('H') },
    ]);
  });

  it('reads ordered lists with their start and nested lists', () => {
    const blocks = parseMarkdown('3. three\n4. four\n   - inner\n   - inner 2\n5. five');
    expect(blocks).toEqual([
      {
        t: 'list',
        ordered: true,
        start: 3,
        items: [
          { c: text('three'), sub: [] },
          {
            c: text('four'),
            sub: [
              {
                t: 'list',
                ordered: false,
                start: 1,
                items: [
                  { c: text('inner'), sub: [] },
                  { c: text('inner 2'), sub: [] },
                ],
              },
            ],
          },
          { c: text('five'), sub: [] },
        ],
      },
    ]);
  });

  it('keeps a list across blank lines and splits lists of another kind', () => {
    const blocks = parseMarkdown('- a\n\n- b\n\n1. one\n\nText');
    expect(blocks.map((b) => b.t)).toEqual(['list', 'list', 'para']);
    expect((blocks[0] as Extract<Block, { t: 'list' }>).items).toHaveLength(2);
    expect((blocks[1] as Extract<Block, { t: 'list' }>).ordered).toBe(true);
  });

  it('reads tables with alignment, escaped pipes and pipes in code', () => {
    const md = '| Action | Default |\n|:---|---:|\n| Paste `a|b` | Shift+1 \\| Shift+2 |\n| Short |';
    expect(parseMarkdown(md)).toEqual([
      {
        t: 'table',
        head: [text('Action'), text('Default')],
        align: ['left', 'right'],
        rows: [
          [
            [
              { t: 'text', v: 'Paste ' },
              { t: 'code', v: 'a|b' },
            ],
            text('Shift+1 | Shift+2'),
          ],
          [text('Short'), []],
        ],
      },
    ]);
  });

  it('reads fenced code blocks as text', () => {
    expect(parseMarkdown('```json\n{ "a": "<b>" }\n\n# not a heading\n```\nAfter')).toEqual([
      { t: 'code', lang: 'json', v: '{ "a": "<b>" }\n\n# not a heading' },
      { t: 'para', c: text('After') },
    ]);
  });

  it('reads an unclosed fence to the end', () => {
    expect(parseMarkdown('```\nx')).toEqual([{ t: 'code', lang: '', v: 'x' }]);
  });

  it('handles Windows line ends', () => {
    expect(parseMarkdown('# A\r\n\r\nB')).toEqual([
      { t: 'heading', level: 1, c: text('A') },
      { t: 'para', c: text('B') },
    ]);
  });

  it('gives one plain line per paragraph, item, row and code line', () => {
    const blocks = parseMarkdown(
      '## H\nSome **bold** `code`.\n- item\n  - sub\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n```\nx\n```',
    );
    expect(blockLines(blocks)).toEqual(['H', 'Some bold code.', 'item', 'sub', 'A, B', '1, 2', 'x']);
  });
});

describe('the feature docs', () => {
  const files = readdirSync(DOCS).filter((f) => f.endsWith('.md'));

  it('exist', () => {
    expect(files.length).toBeGreaterThan(25);
  });

  it.each(files)('%s parses into known blocks with a title and no stray markers', (file) => {
    const blocks = parseMarkdown(readFileSync(join(DOCS, file), 'utf8'));
    expect(blocks[0]).toMatchObject({ t: 'heading', level: 1 });
    const known = new Set(['heading', 'para', 'list', 'table', 'code', 'rule']);
    expect(blocks.every((b) => known.has(b.t))).toBe(true);
    // markers outside code mean the parser missed a construct
    const lines = blockLines(blocks.filter((b) => b.t !== 'code'));
    for (const line of lines) {
      expect(line).not.toMatch(/\*\*|^#{1,6} |^\|.*\|$/);
    }
  });
});
