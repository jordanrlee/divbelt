import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GETTING_STARTED } from '../src/shared/getting-started';
import {
  buildGuides,
  guideFromMarkdown,
  guideIdForPage,
  queryWords,
  searchGuides,
  snippetFor,
} from '../src/shared/guides';

const DOCS = fileURLToPath(new URL('../../../docs/features', import.meta.url));

const FILES = {
  '../../docs/features/notes.md':
    '# Notes\n\nA small note panel over the game. It docks to an edge.\n\n## Hotkeys\n| Action | Default |\n|---|---|\n| Show notes | Alt+N |\n',
  '../../docs/features/price-check.md':
    '# Price check\n\nPrices the hovered item. It reads poe.ninja for currency.\n\n- Press **Ctrl+D** over an item.\n- The panel shows the price.\n',
  'C:\\repo\\docs\\features\\heatmap.md':
    '# Heatmap\n\nOpen the poe.ninja heatmap of a class. The notes say which passives are popular.\n',
};

describe('guide index', () => {
  const guides = buildGuides(FILES);

  it('takes the id from the file name and the title from the first heading, sorted by title', () => {
    expect(guides.map((g) => [g.id, g.title])).toEqual([
      ['heatmap', 'Heatmap'],
      ['notes', 'Notes'],
      ['price-check', 'Price check'],
    ]);
  });

  it('drops the title from the body and keeps the first sentence as the summary', () => {
    const notes = guides[1]!;
    expect(notes.blocks[0]).toMatchObject({ t: 'para' });
    expect(notes.summary).toBe('A small note panel over the game.');
    expect(notes.lines).toContain('Show notes, Alt+N');
  });

  it('falls back to the id without a title', () => {
    const g = guideFromMarkdown('loose', 'Just text');
    expect(g.title).toBe('loose');
    expect(g.summary).toBe('Just text');
  });

  it('builds every real feature doc and the getting started guide', () => {
    const files = Object.fromEntries(
      readdirSync(DOCS)
        .filter((f) => f.endsWith('.md'))
        .map((f) => [f, readFileSync(join(DOCS, f), 'utf8')]),
    );
    const real = buildGuides(files);
    expect(real.length).toBe(Object.keys(files).length);
    for (const g of real) {
      expect(g.title).not.toBe(g.id);
      expect(g.summary.length).toBeGreaterThan(10);
    }
    expect(real.map((g) => g.id)).toContain('help');
    const start = guideFromMarkdown('getting-started', GETTING_STARTED);
    expect(start.title).toBe('Getting started');
    expect(start.lines.join(' ')).toMatch(/windowed fullscreen/);
  });
});

describe('guide search', () => {
  const guides = buildGuides(FILES);

  it('lists every guide in title order for an empty query', () => {
    const hits = searchGuides(guides, '   ');
    expect(hits.map((h) => h.guide.id)).toEqual(['heatmap', 'notes', 'price-check']);
    expect(hits.every((h) => h.snippet === null && h.count === 0)).toBe(true);
  });

  it('needs every word, in any case', () => {
    expect(searchGuides(guides, 'POE.NINJA currency').map((h) => h.guide.id)).toEqual(['price-check']);
    expect(searchGuides(guides, 'nothing here')).toEqual([]);
  });

  it('puts a title match first, then the guide with more matches', () => {
    expect(searchGuides(guides, 'notes').map((h) => h.guide.id)).toEqual(['notes', 'heatmap']);
    expect(searchGuides(guides, 'poe.ninja').map((h) => h.guide.id)).toEqual(['heatmap', 'price-check']);
  });

  it('counts matches and cuts a snippet around the best line', () => {
    const [hit] = searchGuides(guides, 'ctrl+d');
    expect(hit!.count).toBe(1);
    expect(hit!.snippet).toEqual({ before: 'Press ', match: 'Ctrl+D', after: ' over an item.' });
  });

  it('marks cut snippets with ellipses', () => {
    const line = `${'a'.repeat(60)} needle ${'b'.repeat(120)}`;
    const s = snippetFor(line, 'needle')!;
    expect(s.before.startsWith('...')).toBe(true);
    expect(s.after.endsWith('...')).toBe(true);
    expect(s.match).toBe('needle');
    expect(snippetFor('abc', 'z')).toBeNull();
  });

  it('splits queries on spaces', () => {
    expect(queryWords('  Price   Check ')).toEqual(['price', 'check']);
  });
});

describe('guide of a page', () => {
  it('takes the tool id of a tool page, with the Claude guide under its own name', () => {
    expect(guideIdForPage('tool:regex/builder')).toBe('regex');
    expect(guideIdForPage('tool:crafting/calculator')).toBe('crafting');
    expect(guideIdForPage('tool:claude/claude')).toBe('claude-access');
  });

  it('has no guide for app pages and for Help itself', () => {
    for (const page of ['home', 'settings', 'logs', 'about', 'tool:help/help', 'tool:']) {
      expect(guideIdForPage(page)).toBeNull();
    }
  });

  it('finds a guide file for every tool but Help', () => {
    const plugins = fileURLToPath(new URL('../../', import.meta.url));
    const docs = new Set(readdirSync(DOCS).map((f) => f.replace(/\.md$/, '')));
    const missing = readdirSync(plugins)
      .map((id) => guideIdForPage(`tool:${id}/page`))
      .filter((id): id is string => id !== null && !docs.has(id));
    expect(missing).toEqual([]);
  });
});
