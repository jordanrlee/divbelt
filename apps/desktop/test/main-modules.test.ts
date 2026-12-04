import { describe, expect, it, vi } from 'vitest';
import { createEventBus, type GameEvents, type PanelSpec } from '@divbelt/core';
import type { MainPlugin, MainServices } from '@divbelt/plugin-api';
import { openDb } from '@divbelt/storage';
import { ItemCapture, isItemText, type KeySender } from '../src/main/capture';
import { ClientLogService } from '../src/main/clientlog';
import { HotkeyService, type ShortcutBackend } from '../src/main/hotkeys';
import { LogHub } from '../src/main/log';
import { defaultRect, OverlayModel } from '../src/main/overlay-model';
import { ToolRegistry } from '../src/main/mcp/registry';
import { PluginHost } from '../src/main/plugins';
import { SettingsService } from '../src/main/settings';

const spec = (over: Partial<PanelSpec> = {}): PanelSpec => ({
  id: 'p',
  title: 'P',
  anchor: 'center',
  interactive: true,
  defaultSize: { width: 200, height: 100 },
  ...over,
});

const memLayouts = () => {
  const saved: Record<string, unknown> = {};
  return { saved, loadLayouts: () => ({}), saveLayout: (id: string, l: unknown) => void (saved[id] = l) };
};

describe('overlay model', () => {
  it('places panels by anchor', () => {
    const size = { width: 1000, height: 800 };
    expect(defaultRect(spec(), size)).toEqual({ x: 400, y: 350, width: 200, height: 100 });
    expect(defaultRect(spec({ anchor: 'top-right' }), size)).toMatchObject({ x: 776, y: 24 });
    expect(defaultRect(spec({ anchor: 'cursor' }), size, { x: 10, y: 400 })).toMatchObject({ x: 26, y: 350 });
    expect(defaultRect(spec({ anchor: 'cursor-center' }), size, { x: 500, y: 400 })).toMatchObject({
      x: 400,
      y: 350,
    });
  });

  it('shrinks a panel larger than the game to keep the margin', () => {
    const size = { width: 1280, height: 720 };
    const big = { width: 1400, height: 900 };
    expect(defaultRect(spec({ defaultSize: big }), size)).toEqual({ x: 24, y: 24, width: 1232, height: 672 });
    expect(defaultRect(spec({ anchor: 'bottom', defaultSize: { width: 1280, height: 640 } }), size)).toEqual({
      x: 24,
      y: 24,
      width: 1232,
      height: 640,
    });
  });

  it('opens, closes, counts opens and keeps panels inside the game', () => {
    const m = new OverlayModel(memLayouts());
    m.register('a/p', spec());
    m.setGame({
      found: true,
      focused: true,
      bounds: { x: 0, y: 0, width: 800, height: 600 },
      fullscreen: false,
    });
    m.open('a/p', { item: 1 });
    m.open('a/p', { item: 2 });
    const s = m.state().panels[0]!;
    expect(s).toMatchObject({ open: true, props: { item: 2 }, openCount: 2 });
    m.setLayout('a/p', { rect: { x: 5000, y: -50, width: 300, height: 200 } });
    expect(m.layoutOf('a/p').rect).toEqual({ x: 500, y: 0, width: 300, height: 200 });
    m.close('a/p');
    expect(m.isOpen('a/p')).toBe(false);
  });

  it('closes only transient panels on Escape and clears the mouse owner', () => {
    const m = new OverlayModel(memLayouts());
    m.register('a/t', spec({ transient: true }));
    m.register('a/n', spec());
    m.open('a/t');
    m.open('a/n');
    m.setInteractive('a/t');
    expect(m.closeTransient()).toEqual(['a/t']);
    expect(m.interactivePanel).toBeNull();
    expect(m.isOpen('a/n')).toBe(true);
  });

  it('keeps one transient panel open at a time', () => {
    const m = new OverlayModel(memLayouts());
    m.register('a/t', spec({ transient: true }));
    m.register('b/t', spec({ transient: true }));
    m.register('c/n', spec());
    m.open('c/n');
    m.open('a/t');
    m.open('b/t');
    expect([m.isOpen('a/t'), m.isOpen('b/t'), m.isOpen('c/n')]).toEqual([false, true, true]);
  });

  it('persists layouts and clamps opacity and scale', () => {
    const store = memLayouts();
    const m = new OverlayModel(store);
    m.register('a/p', spec());
    m.setLayout('a/p', { opacity: 0.01, scale: 9 });
    expect(store.saved['a/p']).toMatchObject({ opacity: 0.2, scale: 2 });
    m.resetLayouts();
    expect(store.saved['a/p']).toBeNull();
  });

  it('refuses interactivity for closed panels', () => {
    const m = new OverlayModel(memLayouts());
    m.register('a/p', spec());
    expect(m.setInteractive('a/p')).toBe(false);
    expect(m.interactivePanel).toBeNull();
  });
});

function fakeBackend(refuse: string[] = []) {
  const live = new Map<string, () => void>();
  const backend: ShortcutBackend = {
    register: (acc, fn) => {
      if (refuse.includes(acc)) return false;
      live.set(acc, fn);
      return true;
    },
    unregister: (acc) => void live.delete(acc),
  };
  return { backend, live };
}

const memHotkeys = () => {
  let saved: Record<string, string | null> = {};
  return {
    load: () => saved,
    save: (b: Record<string, string | null>) => void (saved = { ...b }),
    get: () => saved,
  };
};

describe('hotkeys', () => {
  it('registers only while the game has focus, and fires handlers', () => {
    const { backend, live } = fakeBackend();
    const hk = new HotkeyService(backend, memHotkeys());
    hk.define('price', { id: 'check', label: 'Check', default: 'Ctrl+D' });
    expect(live.size).toBe(0);
    hk.setGameFocused(true);
    expect([...live.keys()]).toEqual(['CommandOrControl+D']);
    const fn = vi.fn();
    hk.on('price/check', fn);
    live.get('CommandOrControl+D')!();
    expect(fn).toHaveBeenCalledOnce();
    hk.setGameFocused(false);
    expect(live.size).toBe(0);
  });

  it('keeps hotkeys that are not game-only live all the time', () => {
    const { backend, live } = fakeBackend();
    const hk = new HotkeyService(backend, memHotkeys());
    hk.define('app', { id: 'settings', label: 'Settings', default: 'Ctrl+Shift+S', gameOnly: false });
    expect(live.has('CommandOrControl+Shift+S')).toBe(true);
  });

  it('rebinds, unbinds, stores only overrides and resets', () => {
    const { backend, live } = fakeBackend();
    const store = memHotkeys();
    const hk = new HotkeyService(backend, store);
    hk.define('n', { id: 'toggle', label: 'Toggle', default: 'Alt+N' });
    hk.setGameFocused(true);
    hk.set('n/toggle', 'ctrl+shift+n');
    expect(store.get()).toEqual({ 'n/toggle': 'Ctrl+Shift+N' });
    expect([...live.keys()]).toEqual(['CommandOrControl+Shift+N']);
    hk.set('n/toggle', null);
    expect(live.size).toBe(0);
    hk.set('n/toggle', 'Alt+N');
    expect(store.get()).toEqual({});
    expect(() => hk.set('n/toggle', 'Ctrl+Bogus')).toThrow('not a valid hotkey');
  });

  it('leaves both sides of a conflict off and reports refused keys', () => {
    const { backend, live } = fakeBackend(['CommandOrControl+F']);
    const hk = new HotkeyService(backend, memHotkeys());
    hk.setGameFocused(true);
    hk.define('a', { id: 'x', label: 'X', default: 'Ctrl+D' });
    hk.define('b', { id: 'y', label: 'Y', default: 'ctrl+d' });
    hk.define('c', { id: 'z', label: 'Z', default: 'Ctrl+F' });
    const st = hk.state();
    expect(st.conflicts).toEqual([{ hotkey: 'Ctrl+D', ids: ['a/x', 'b/y'] }]);
    expect(st.failed).toEqual(['c/z']);
    expect(live.size).toBe(0);
  });

  it('releases every hotkey while suspended', () => {
    const { backend, live } = fakeBackend();
    const hk = new HotkeyService(backend, memHotkeys());
    hk.define('a', { id: 'x', label: 'X', default: 'F2', gameOnly: false });
    hk.setSuspended(true);
    expect(live.size).toBe(0);
    hk.setSuspended(false);
    expect(live.size).toBe(1);
  });
});

function fakeClipboard(initial = 'user text') {
  let text = initial;
  return { readText: async () => text, writeText: async (t: string) => void (text = t), get: () => text };
}

const ITEM = 'Item Class: Rings\nRarity: Rare\nX\nRuby Ring\n--------\nItem Level: 1';

describe('item capture', () => {
  it('sends one copy, returns the item and restores the clipboard', async () => {
    const cb = fakeClipboard();
    const keys: KeySender = { copy: vi.fn(async () => cb.writeText(ITEM)), paste: vi.fn() };
    const cap = new ItemCapture(keys, cb, { sleep: async () => {} });
    expect(await cap.capture()).toBe(ITEM);
    expect(keys.copy).toHaveBeenCalledOnce();
    expect(keys.copy).toHaveBeenCalledWith(false);
    expect(cb.get()).toBe('user text');
  });

  it('returns null for non-item text and on timeout, and still restores', async () => {
    const cb = fakeClipboard('mine');
    const cap = new ItemCapture({ copy: async () => cb.writeText('hello'), paste: vi.fn() }, cb, {
      sleep: async () => {},
    });
    expect(await cap.capture()).toBeNull();
    expect(cb.get()).toBe('mine');
    const slow = new ItemCapture({ copy: async () => {}, paste: vi.fn() }, cb, {
      sleep: async () => {},
      timeoutMs: 40,
    });
    expect(await slow.capture()).toBeNull();
    expect(cb.get()).toBe('mine');
  });

  it('never sends two copies for overlapping presses', async () => {
    const cb = fakeClipboard();
    const copy = vi.fn(async () => cb.writeText(ITEM));
    const cap = new ItemCapture({ copy, paste: vi.fn() }, cb, { sleep: async () => {} });
    const [a, b] = await Promise.all([cap.capture(), cap.capture()]);
    expect(a).toBe(ITEM);
    expect(b).toBe(ITEM);
    expect(copy).toHaveBeenCalledOnce();
  });

  it('pastes through the clipboard and puts the old text back', async () => {
    const cb = fakeClipboard('keep');
    const seen: string[] = [];
    const cap = new ItemCapture({ copy: vi.fn(), paste: async () => void seen.push(cb.get()) }, cb, {
      sleep: async () => {},
    });
    await cap.paste('"rarity"', true);
    expect(seen).toEqual(['"rarity"']);
    expect(cb.get()).toBe('keep');
  });

  it('recognises item text', () => {
    expect(isItemText(ITEM)).toBe(true);
    expect(isItemText('Rarity: Rare')).toBe(false);
  });
});

describe('settings service', () => {
  it('stores only changed values, validates and notifies', () => {
    const s = new SettingsService(openDb(':memory:'));
    const seen: string[] = [];
    s.onChange((id) => seen.push(id));
    expect(s.get('app').baseCurrency).toBe('auto');
    expect(s.set('app', 'baseCurrency', 'exalted').baseCurrency).toBe('exalted');
    expect(s.set('app', 'baseCurrency', 'nonsense').baseCurrency).toBe('auto');
    expect(() => s.set('app', 'missing', 1)).toThrow('Unknown setting');
    expect(seen).toEqual(['app', 'app']);
    expect(s.reset('app').baseCurrency).toBe('auto');
  });
});

describe('client log service', () => {
  it('emits the latest zone after a backfill and each zone after that', () => {
    const bus = createEventBus<GameEvents>();
    const zones: string[] = [];
    bus.on('zone:changed', (z) => zones.push(`${z.name}:${z.areaLevel ?? '-'}`));
    const svc = new ClientLogService(bus, new LogHub().scope('t'));
    svc.feed(
      [
        '2026/11/29 12:00:00 1 a [DEBUG Client 1] Generating level 1 area "G1_1" with seed 1',
        '2026/11/29 12:00:01 1 a [INFO Client 1] [SCENE] Set Source [The Riverbank]',
        '2026/11/29 12:00:02 1 a [DEBUG Client 1] Generating level 2 area "G1_2" with seed 1',
        '2026/11/29 12:00:03 1 a [INFO Client 1] [SCENE] Set Source [Clearfell]',
      ],
      true,
    );
    svc.feed([
      '2026/11/29 12:01:00 1 a [DEBUG Client 1] Generating level 15 area "G1_town" with seed 1',
      '2026/11/29 12:01:01 1 a [INFO Client 1] [SCENE] Set Source [Clearfell Encampment]',
    ]);
    expect(zones).toEqual(['Clearfell:2', 'Clearfell Encampment:15']);
    expect(svc.info().zone?.kind).toBe('town');
  });

  it('emits level-ups, but not from the backfill', () => {
    const bus = createEventBus<GameEvents>();
    const levels: string[] = [];
    bus.on('character:level', (e) => levels.push(`${e.character}:${e.characterClass}:${e.level}`));
    const svc = new ClientLogService(bus, new LogHub().scope('t'));
    const line = (lv: number) =>
      `2026/11/29 12:00:00 1 a [INFO Client 1] : Testchar (Warrior) is now level ${lv}`;
    svc.feed([line(2)], true);
    svc.feed([line(3)]);
    expect(levels).toEqual(['Testchar:Warrior:3']);
  });

  it('reports not-found when nothing is detected', async () => {
    const bus = createEventBus<GameEvents>();
    const statuses: string[] = [];
    bus.on('clientlog:status', (s) => statuses.push(s.status));
    const svc = new ClientLogService(bus, new LogHub().scope('t'), false, async () => null);
    await svc.start('');
    expect(statuses).toEqual(['not-found']);
    expect(svc.info().error).toContain('not found');
  });
});

describe('plugin host', () => {
  function host() {
    const db = openDb(':memory:');
    const bus = createEventBus<GameEvents>();
    const logs = new LogHub();
    const settings = new SettingsService(db);
    const { backend, live } = fakeBackend();
    const hotkeys = new HotkeyService(backend, memHotkeys());
    hotkeys.setGameFocused(true);
    const overlay = new OverlayModel(memLayouts());
    const events: unknown[] = [];
    const h = new PluginHost({
      db,
      bus,
      logs,
      settings,
      hotkeys,
      overlay,
      services: {} as MainServices,
      tools: new ToolRegistry(),
      paths: { userData: '', cache: '', documents: '' },
      broadcast: (pluginId, name, payload) => events.push({ pluginId, name, payload }),
      cursor: () => undefined,
    });
    return { h, bus, live, overlay, events, settings, db };
  }

  const plugin = (over: Partial<MainPlugin> = {}): MainPlugin => ({
    manifest: {
      id: 'demo',
      name: 'Demo',
      description: '',
      icon: 'x',
      hotkeys: [{ id: 'go', label: 'Go', default: 'F3' }],
      panels: [spec({ id: 'main' })],
      settings: {
        sections: [
          { id: 's', title: 'S', fields: [{ type: 'boolean', key: 'on', label: 'On', default: true }] },
        ],
      },
    },
    migrations: [{ id: 'demo/001', sql: 'CREATE TABLE demo_rows (x INT)' }],
    activate(ctx) {
      ctx.handle('add', (a: number, b: number) => a + b);
      ctx.hotkeys.on('go', () => ctx.overlay.open('main', { from: 'hotkey' }));
      ctx.bus.on('zone:changed', (z) => ctx.emit('zone', z.name));
    },
    ...over,
  });

  it('runs migrations, wires hotkeys, panels, handlers and events', async () => {
    const t = host();
    await t.h.load([plugin()]);
    expect(t.db.all("SELECT name FROM sqlite_master WHERE name = 'demo_rows'")).toHaveLength(1);
    expect(await t.h.invoke('demo', 'add', [2, 3])).toBe(5);
    t.live.get('F3')!();
    expect(t.overlay.state().panels[0]).toMatchObject({
      id: 'demo/main',
      open: true,
      props: { from: 'hotkey' },
    });
    t.bus.emit('zone:changed', { name: 'Clearfell', at: 1 });
    expect(t.events).toEqual([{ pluginId: 'demo', name: 'zone', payload: 'Clearfell' }]);
    expect(t.settings.get('demo')).toEqual({ on: true });
  });

  it('disabling removes hotkeys, handlers, listeners and closes panels', async () => {
    const t = host();
    await t.h.load([plugin()]);
    t.live.get('F3')!();
    await t.h.setEnabled('demo', false);
    expect(t.live.size).toBe(0);
    expect(t.overlay.isOpen('demo/main')).toBe(false);
    await expect(t.h.invoke('demo', 'add', [1, 1])).rejects.toThrow('not enabled');
    t.bus.emit('zone:changed', { name: 'X', at: 1 });
    expect(t.events).toEqual([]);
    await t.h.setEnabled('demo', true);
    expect(await t.h.invoke('demo', 'add', [1, 1])).toBe(2);
  });

  it('isolates a plugin that throws on activate and refuses bad manifests', async () => {
    const t = host();
    const bad = plugin({
      activate: () => {
        throw new Error('nope');
      },
    });
    const dup = plugin();
    const invalid = plugin({ manifest: { ...plugin().manifest, id: 'Bad Id' } });
    await t.h.load([bad, dup, invalid]);
    const list = t.h.list();
    expect(list.map((p) => [p.manifest.id, p.error])).toEqual([
      ['demo', 'activation failed: nope'],
      ['Bad Id', 'bad id "Bad Id"'],
      ['demo', 'a plugin with this id is already loaded'],
    ]);
    expect(t.live.size).toBe(0);
  });
});

describe('icon cache', () => {
  it('maps art paths to RePoE webp URLs and refuses anything else', async () => {
    const { artUrl } = await import('../src/main/icons');
    expect(artUrl('Art/2DItems/Rings/Ruby.dds')).toBe(
      'https://repoe-fork.github.io/poe2/Art/2DItems/Rings/Ruby.webp',
    );
    expect(artUrl('https://web.poecdn.com/gen/image/x.png')).toBe('https://web.poecdn.com/gen/image/x.png');
    expect(artUrl('../../etc/passwd')).toBeNull();
    expect(artUrl('https://evil.test/x.png')).toBeNull();
  });

  it('downloads once, then serves from disk', async () => {
    const { IconCache } = await import('../src/main/icons');
    const { mkdtempSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'divbelt-icons-'));
    const fetch = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }));
    const a = await new IconCache(dir, fetch).get('Art/2DItems/x.dds');
    expect(a).toBe('data:image/webp;base64,AQID');
    const b = await new IconCache(dir, fetch).get('Art/2DItems/x.dds');
    expect(b).toBe(a);
    expect(fetch).toHaveBeenCalledOnce();
    const missing = await new IconCache(dir, async () => new Response('', { status: 404 })).get(
      'Art/none.dds',
    );
    expect(missing).toBeNull();
  });
});
