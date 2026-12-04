import { describe, expect, it } from 'vitest';
import {
  activeLayout,
  addItem,
  addLayout,
  cleanAction,
  defaultAction,
  deleteLayout,
  displayLabel,
  displayName,
  freshId,
  initialState,
  isAppPage,
  isSafeUrl,
  LAYOUT_MAX,
  MAX_ITEMS,
  moveItem,
  newItem,
  normalizeState,
  removeItem,
  renameLayout,
  setActive,
  setItems,
  updateItem,
  type WheelItem,
} from '../src/shared/layouts';

const item = (label: string): WheelItem => ({ label, icon: 'map', action: { kind: 'page', page: 'home' } });

describe('isSafeUrl', () => {
  it('takes only https links with a host', () => {
    expect(isSafeUrl('https://www.pathofexile.com/trade2')).toBe(true);
    expect(isSafeUrl('https://example.com/a?b=c#d')).toBe(true);
    for (const bad of [
      'http://example.com',
      'file:///C:/Windows/system32/calc.exe',
      'javascript:alert(1)',
      'ftp://example.com',
      'https://',
      'example.com',
      'https://user:pass@example.com',
      'https://exa mple.com',
      `https://example.com/${'x'.repeat(2001)}`,
      '',
    ])
      expect(isSafeUrl(bad), bad).toBe(false);
  });
});

describe('isAppPage', () => {
  it('takes the fixed pages and tool pages', () => {
    for (const ok of ['home', 'settings', 'logs', 'about', 'tool:notes/notes', 'tool:selection-wheel/editor'])
      expect(isAppPage(ok), ok).toBe(true);
    for (const bad of ['', 'tool:', 'tool:Bad/x', 'tool:notes', 'elsewhere', 'tool:a/b/c'])
      expect(isAppPage(bad), bad).toBe(false);
  });
});

describe('normalizeState', () => {
  it('keeps a valid state as it is', () => {
    const s = initialState('a');
    expect(normalizeState(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it('returns null when nothing usable is there', () => {
    for (const raw of [
      null,
      undefined,
      'x',
      5,
      {},
      { layouts: [] },
      { layouts: [{ id: '' }, { name: 'no id' }] },
    ])
      expect(normalizeState(raw)).toBeNull();
  });

  it('repairs slices, icons, actions, names and the active layout', () => {
    const s = normalizeState({
      activeId: 'gone',
      layouts: [
        {
          id: 'a',
          name: 'n'.repeat(80),
          items: [
            { label: 'Ok', icon: 'map', action: { kind: 'url', url: ' https://a.com ' } },
            { label: 'Bad icon', icon: 'rocket', action: { kind: 'page', page: 'nowhere' } },
            { label: 'Bad kind', icon: 'map', action: { kind: 'shell', cmd: 'x' } },
            { label: 'Line\nbreak', icon: 'map', action: { kind: 'panel', panelId: 'notes/panel' } },
            null,
          ],
        },
        { id: 'a', name: 'Duplicate', items: [] },
        { id: 'b', name: 'Short', items: [item('Only')] },
      ],
    })!;
    expect(s.activeId).toBe('a');
    expect(s.layouts.map((l) => l.id)).toEqual(['a', 'b']);
    const [a, b] = s.layouts;
    expect(a!.name).toHaveLength(40);
    expect(a!.items).toEqual([
      { label: 'Ok', icon: 'map', action: { kind: 'url', url: 'https://a.com' } },
      { label: 'Bad icon', icon: 'help', action: { kind: 'page', page: 'home' } },
      { label: 'Line break', icon: 'map', action: { kind: 'panel', panelId: 'notes/panel' } },
    ]);
    expect(b!.items).toEqual([item('Only'), newItem()]);
  });

  it('keeps 8 slices at most and 20 layouts at most', () => {
    const many = Array.from({ length: 12 }, (_v, i) => item(`S${i}`));
    const layouts = Array.from({ length: 25 }, (_v, i) => ({ id: `l${i}`, name: `L${i}`, items: many }));
    const s = normalizeState({ layouts, activeId: 'l3' })!;
    expect(s.layouts).toHaveLength(LAYOUT_MAX);
    expect(s.layouts[0]!.items).toHaveLength(MAX_ITEMS);
    expect(activeLayout(s).id).toBe('l3');
  });

  it('keeps a blank name and label as typed and shows placeholders for them', () => {
    const s = normalizeState({ layouts: [{ id: 'a', name: '', items: [item(''), item('  ')] }] })!;
    expect(s.layouts[0]!.name).toBe('');
    expect(displayName(s.layouts[0]!)).toBe('Untitled layout');
    expect(displayLabel(s.layouts[0]!.items[1]!)).toBe('Untitled');
  });

  it('keeps an unfinished link so the editor can show it', () => {
    expect(cleanAction({ kind: 'url', url: 'https://' })).toEqual({ kind: 'url', url: 'https://' });
    expect(cleanAction({ kind: 'url', url: 7 })).toEqual({ kind: 'url', url: '' });
  });
});

describe('layout changes', () => {
  it('starts with one valid layout of links and pages', () => {
    const s = initialState('a');
    expect(normalizeState(s)).toEqual(s);
    expect(activeLayout(s).items.length).toBeGreaterThanOrEqual(2);
    for (const it of activeLayout(s).items)
      if (it.action.kind === 'url') expect(isSafeUrl(it.action.url)).toBe(true);
      else if (it.action.kind === 'page') expect(isAppPage(it.action.page)).toBe(true);
  });

  it('adds, renames, activates and deletes layouts', () => {
    let s = initialState('a');
    const id = freshId(s, 10);
    s = addLayout(s, id, 'Maps');
    expect(s.layouts.map((l) => l.name)).toEqual(['Main', 'Maps']);
    expect(s.layouts[1]!.items).toHaveLength(2);
    expect(addLayout(s, id, 'Again')).toBe(s);
    s = setActive(s, id);
    expect(s.activeId).toBe(id);
    expect(setActive(s, 'nope')).toBe(s);
    s = renameLayout(s, id, 'Bossing');
    expect(activeLayout(s).name).toBe('Bossing');
    s = deleteLayout(s, id);
    expect(s.layouts.map((l) => l.id)).toEqual(['a']);
    expect(s.activeId).toBe('a');
    expect(deleteLayout(s, 'a')).toBe(s);
  });

  it('makes ids that no layout uses', () => {
    let s = initialState('lc');
    expect(freshId(s, 12)).toBe('ld');
    s = addLayout(s, 'ld', 'x');
    expect(freshId(s, 12)).toBe('le');
  });

  it('stops adding layouts at the limit', () => {
    let s = initialState('a');
    for (let i = 0; i < 30; i++) s = addLayout(s, `x${i}`, 'x');
    expect(s.layouts).toHaveLength(LAYOUT_MAX);
  });

  it('adds, removes, moves and edits slices within 2 to 8', () => {
    let items = [item('A'), item('B')];
    expect(removeItem(items, 0)).toEqual(items);
    items = addItem(items);
    expect(items.map((i) => i.label)).toEqual(['A', 'B', 'New slice']);
    expect(removeItem(items, 1).map((i) => i.label)).toEqual(['A', 'New slice']);
    expect(moveItem(items, 2, -1).map((i) => i.label)).toEqual(['A', 'New slice', 'B']);
    expect(moveItem(items, 0, -1)).toEqual(items);
    expect(moveItem(items, 2, 1)).toEqual(items);
    expect(updateItem(items, 1, { label: 'Bee', icon: 'gem' })[1]).toEqual({ ...item('Bee'), icon: 'gem' });
    let full = items;
    for (let i = 0; i < 10; i++) full = addItem(full);
    expect(full).toHaveLength(MAX_ITEMS);
    const s = setItems(initialState('a'), 'a', [item('Solo')]);
    expect(activeLayout(s).items).toEqual([item('Solo'), newItem()]);
  });

  it('gives each action kind a starting target', () => {
    expect(defaultAction('panel', 'notes/panel')).toEqual({ kind: 'panel', panelId: 'notes/panel' });
    expect(defaultAction('panel', null)).toEqual({ kind: 'panel', panelId: '' });
    expect(defaultAction('page', null)).toEqual({ kind: 'page', page: 'home' });
    expect(defaultAction('url', null)).toEqual({ kind: 'url', url: 'https://' });
  });
});
