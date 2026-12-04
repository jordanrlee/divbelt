import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PluginManifest } from '@divbelt/core';
import { describe, expect, it } from 'vitest';
import { guideFromMarkdown } from '../src/shared/guides';
import { hotkeyListIdsOf, keyIdsOf, searchText, showIdsOf, splitKeys } from '../src/shared/keys';

const DOCS = fileURLToPath(new URL('../../../docs/features', import.meta.url));

const PLUGINS = fileURLToPath(new URL('../..', import.meta.url));

const sourceOf = (dir: string): string => {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      const f = join(d, n);
      if (statSync(f).isDirectory()) walk(f);
      else if (/\.tsx?$/.test(n)) out.push(readFileSync(f, 'utf8'));
    }
  };
  walk(dir);
  return out.join('\n');
};

const MANIFESTS = import.meta.glob<{ manifest: PluginManifest }>('../../*/src/shared/manifest.ts', {
  eager: true,
});

describe('guide key placeholders', () => {
  it('splits text into plain parts and keys', () => {
    expect(splitKeys('Press {{key:price-check/check}} now')).toEqual([
      'Press ',
      { key: 'price-check/check' },
      ' now',
    ]);
    expect(splitKeys('no keys')).toEqual(['no keys']);
  });

  it('finds the keys and key lists of a guide', () => {
    const g = guideFromMarkdown('x', '# X\n\nIntro.\n\n1. Press {{key:a/b}}.\n\n{{hotkeys:a}}\n');
    expect(keyIdsOf(g.blocks)).toEqual(['a/b']);
    expect(hotkeyListIdsOf(g.blocks)).toEqual(['a']);
  });

  it('reads a key as "hotkey" in search and leaves out the key list', () => {
    const g = guideFromMarkdown('x', '# X\n\nIntro.\n\n1. Press {{key:a/b}}.\n\n{{hotkeys:a}}\n');
    expect(g.lines).toContain('Press hotkey.');
    expect(g.lines.some((l) => l.includes('{{'))).toBe(false);
    expect(searchText('{{key:a/b}}')).toBe('hotkey');
  });

  it('names a real action in every key and key list of every guide', () => {
    const actions = new Set<string>();
    const tools = new Set<string>();
    for (const { manifest } of Object.values(MANIFESTS)) {
      tools.add(manifest.id);
      for (const h of manifest.hotkeys ?? []) actions.add(`${manifest.id}/${h.id}`);
    }
    expect(tools.size).toBeGreaterThan(10);
    for (const f of readdirSync(DOCS).filter((n) => n.endsWith('.md'))) {
      const g = guideFromMarkdown(f, readFileSync(join(DOCS, f), 'utf8'));
      for (const id of keyIdsOf(g.blocks)) expect(actions.has(id), `${f}: ${id}`).toBe(true);
      for (const id of hotkeyListIdsOf(g.blocks)) expect(tools.has(id), `${f}: ${id}`).toBe(true);
      expect(
        g.lines.some((l) => l.includes('{{')),
        f,
      ).toBe(false);
    }
  });

  it('splits a show-me placeholder from the text and the keys', () => {
    expect(splitKeys('Pick one {{show:hm-class}}')).toEqual(['Pick one ', { show: 'hm-class' }]);
    const g = guideFromMarkdown(
      'x',
      '# X\n\nIntro.\n\n1. Pick one {{show:hm-class}}.\n2. Press {{key:a/b}}.\n',
    );
    expect(showIdsOf(g.blocks)).toEqual(['hm-class']);
    expect(keyIdsOf(g.blocks)).toEqual(['a/b']);
    expect(g.lines).toContain('Pick one .');
    expect(searchText('Pick one {{show:hm-class}}')).toBe('Pick one');
  });

  it('points every show-me placeholder at a test id that its tool page has', () => {
    let total = 0;
    for (const f of readdirSync(DOCS).filter((n) => n.endsWith('.md'))) {
      const g = guideFromMarkdown(f, readFileSync(join(DOCS, f), 'utf8'));
      const ids = showIdsOf(g.blocks);
      if (ids.length === 0) continue;
      const dir = f === 'claude-access.md' ? 'claude' : f.replace(/\.md$/, '');
      const src = sourceOf(join(PLUGINS, dir, 'src'));
      for (const id of ids) {
        total++;
        const quoted = [`'${id}'`, `"${id}"`, `\`${id}\``].some((q) => src.includes(q));
        expect(quoted, `${f}: ${id}`).toBe(true);
      }
    }
    expect(total).toBeGreaterThan(30);
  });
});
