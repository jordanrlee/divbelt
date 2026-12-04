// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { HotkeysState, PluginInfo } from '@divbelt/plugin-api/ui';
import { Page, PageKeyContext } from '@divbelt/ui';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { describe, expect, it, vi } from 'vitest';
import { parseMarkdown } from '../src/shared/markdown';
import { HELP_PAGE, TOUR_STEPS } from '../src/shared/tour';
import { ALL_GUIDES, TOOL_GUIDES } from '../src/ui/guide-files';
import { GuideDrawer } from '../src/ui/GuideDrawer';
import { HelpLayer } from '../src/ui/HelpLayer';
import { HelpPage } from '../src/ui/HelpPage';
import { Markdown } from '../src/ui/Markdown';
import { TourLayer } from '../src/ui/TourLayer';
import ui from '../src/ui/index';

const plugin = (id: string, name: string, enabled = true): PluginInfo => ({
  manifest: { id, name, description: '', icon: 'help' },
  enabled,
  error: null,
});

const hotkeys: HotkeysState = {
  bindings: [
    {
      id: 'price-check/check',
      pluginId: 'price-check',
      label: 'Check the hovered item',
      hotkey: 'Ctrl+D',
      defaultHotkey: 'Ctrl+D',
      gameOnly: true,
    },
    {
      id: 'notes/panel',
      pluginId: 'notes',
      label: 'Show or hide notes',
      hotkey: 'Alt+N',
      defaultHotkey: 'Alt+N',
      gameOnly: true,
    },
    {
      id: 'notes/clear',
      pluginId: 'notes',
      label: 'Clear the note',
      hotkey: null,
      defaultHotkey: null,
      gameOnly: true,
    },
    {
      id: 'regex/slot1',
      pluginId: 'regex',
      label: 'Paste slot 1',
      hotkey: 'Shift+1',
      defaultHotkey: 'Shift+1',
      gameOnly: true,
    },
  ],
  conflicts: [{ hotkey: 'Alt+N', ids: ['notes/panel', 'x/y'] }],
  failed: [],
};

function bridge(extra: Record<string, (...a: never[]) => unknown> = {}) {
  return installFakeBridge(
    {
      'hotkeys:get': () => hotkeys,
      'plugins:list': () => [
        plugin('price-check', 'Price check'),
        plugin('notes', 'Notes'),
        plugin('regex', 'Regex', false),
      ],
      'app:info': () => ({
        version: '0.1.0',
        electron: '1',
        node: '1',
        chrome: '1',
        platform: 'win32',
        userData: 'C:\\Users\\me\\AppData\\Roaming\\DivBelt',
        harness: false,
        crashes: { dir: 'C:\\crashes', count: 2 },
        updates: 'Off',
      }),
      ...extra,
    },
    { tour: () => ({ seen: true }), 'tour-seen': () => ({ seen: true }) },
  );
}

describe('Markdown', () => {
  it('renders every construct the docs use', () => {
    installFakeBridge();
    const md = [
      '## Part',
      'A **bold** and *soft* word with `code`.',
      '- one',
      '  - inner',
      '1. first',
      '| Action | Default |',
      '|---|---|',
      '| Show | Alt+N |',
      '```',
      'raw text',
      '```',
    ].join('\n');
    const { container } = renderWithTheme(<Markdown blocks={parseMarkdown(md)} />);
    expect(container.querySelector('h3')!.textContent).toBe('Part');
    expect(container.querySelector('strong')!.textContent).toBe('bold');
    expect(container.querySelector('em')!.textContent).toBe('soft');
    expect(container.querySelector('p code')!.textContent).toBe('code');
    expect(container.querySelectorAll('ul li')).toHaveLength(2);
    expect(container.querySelector('ul ul li')!.textContent).toBe('inner');
    expect(container.querySelector('ol li')!.textContent).toBe('first');
    expect([...container.querySelectorAll('th')].map((c) => c.textContent)).toEqual(['Action', 'Default']);
    expect([...container.querySelectorAll('td')].map((c) => c.textContent)).toEqual(['Show', 'Alt+N']);
    expect(container.querySelector('pre')!.textContent).toBe('raw text');
  });

  it('never renders raw HTML', () => {
    installFakeBridge();
    const md =
      '<script>window.bad = 1</script>\n\n<img src="x" onerror="window.bad = 2">\n\n```\n<b>code</b>\n```';
    const { container } = renderWithTheme(<Markdown blocks={parseMarkdown(md)} />);
    expect(container.querySelector('script, img, b, iframe')).toBeNull();
    expect(container.textContent).toContain('<script>window.bad = 1</script>');
    expect(container.textContent).toContain('<b>code</b>');
    expect((window as unknown as { bad?: number }).bad).toBeUndefined();
  });

  it('opens https links through the app and shows other links as text', () => {
    const fake = installFakeBridge();
    const md = 'See [poe.ninja](https://poe.ninja/poe2), [a file](../x.md) and [bad](javascript:alert(1)).';
    renderWithTheme(<Markdown blocks={parseMarkdown(md)} />);
    const link = screen.getByRole('link', { name: 'poe.ninja' });
    expect(link.getAttribute('href')).toBe('https://poe.ninja/poe2');
    fireEvent.click(link);
    expect(fake.calls).toContainEqual(['app:open-external', ['https://poe.ninja/poe2']]);
    expect(screen.queryByRole('link', { name: 'a file' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'bad' })).toBeNull();
    expect(screen.getByText(/a file/)).toBeTruthy();
  });
});

describe('bundled guides', () => {
  it('holds getting started and a guide per feature doc', () => {
    expect(ALL_GUIDES[0]!.title).toBe('Getting started');
    expect(TOOL_GUIDES.length).toBeGreaterThan(25);
    expect(TOOL_GUIDES.map((g) => g.id)).toEqual(expect.arrayContaining(['price-check', 'heatmap', 'help']));
  });
});

describe('HelpPage', () => {
  it('opens on getting started and lists every guide', async () => {
    bridge();
    renderWithTheme(<HelpPage pluginId="help" pageId="help" />);
    const reader = screen.getByTestId('help-guide');
    expect(within(reader).getByText('Getting started')).toBeTruthy();
    expect(within(reader).getByText('Use windowed fullscreen')).toBeTruthy();
    const list = screen.getByTestId('help-guide-list');
    expect(within(list).getAllByRole('option')).toHaveLength(ALL_GUIDES.length);
    expect(screen.getByTestId('help-result-count').textContent).toBe(`${TOOL_GUIDES.length} tool guides`);
  });

  it('searches the guides and opens a result', async () => {
    bridge();
    renderWithTheme(<HelpPage pluginId="help" pageId="help" />);
    fireEvent.change(screen.getByTestId('help-search'), { target: { value: 'heatmap' } });
    const first = within(screen.getByTestId('help-guide-list')).getAllByRole('option')[0]!;
    expect(first.getAttribute('data-testid')).toBe('help-guide-heatmap');
    fireEvent.click(first);
    expect(
      within(screen.getByTestId('help-guide')).getByRole('heading', { name: 'Heatmap', level: 2 }),
    ).toBeTruthy();
    expect(first.getAttribute('aria-selected')).toBe('true');
    fireEvent.change(screen.getByTestId('help-search'), { target: { value: 'zzqqxx' } });
    expect(screen.getByText('No guide has these words.')).toBeTruthy();
    expect(screen.getByTestId('help-result-count').textContent).toBe('0 guides');
    fireEvent.keyDown(screen.getByTestId('help-search'), { key: 'Escape' });
    expect((screen.getByTestId('help-search') as HTMLInputElement).value).toBe('');
  });

  it('shows the hotkeys as bound, only for tools that are on', async () => {
    bridge();
    renderWithTheme(<HelpPage pluginId="help" pageId="help" />);
    fireEvent.click(screen.getByTestId('help-tab-hotkeys'));
    const sheet = await screen.findByTestId('help-hotkeys');
    expect(within(sheet).getByTestId('help-hotkey-price-check/check').textContent).toContain('Ctrl+D');
    expect(within(sheet).getByTestId('help-hotkey-notes/clear').textContent).toContain('Not set');
    expect(within(sheet).queryByTestId('help-hotkeys-regex')).toBeNull();
    const groups = within(sheet)
      .getAllByTestId(/^help-hotkeys-/)
      .map((g) => g.getAttribute('data-testid'));
    expect(groups).toEqual(['help-hotkeys-notes', 'help-hotkeys-price-check']);
    fireEvent.change(screen.getByTestId('help-hotkey-filter'), { target: { value: 'ctrl+d' } });
    expect(within(sheet).queryByTestId('help-hotkeys-notes')).toBeNull();
    expect(within(sheet).getByTestId('help-hotkeys-price-check')).toBeTruthy();
    fireEvent.click(screen.getByTestId('help-hotkey-filter-clear'));
    expect(within(sheet).getByTestId('help-hotkeys-notes')).toBeTruthy();
  });

  it('follows hotkey changes while open', async () => {
    const fake = bridge();
    renderWithTheme(<HelpPage pluginId="help" pageId="help" />);
    fireEvent.click(screen.getByTestId('help-tab-hotkeys'));
    await screen.findByTestId('help-hotkeys');
    act(() =>
      fake.emit('hotkeys:state', {
        ...hotkeys,
        bindings: hotkeys.bindings.map((b) => (b.id === 'price-check/check' ? { ...b, hotkey: 'F5' } : b)),
      }),
    );
    expect(screen.getByTestId('help-hotkey-price-check/check').textContent).toContain('F5');
    fireEvent.click(screen.getByTestId('help-change-hotkeys'));
    expect(fake.calls).toContainEqual(['app:show-window', ['settings']]);
  });

  it('says what to report and where the logs and crash reports are', async () => {
    const fake = bridge();
    renderWithTheme(<HelpPage pluginId="help" pageId="help" />);
    fireEvent.click(screen.getByTestId('help-tab-report'));
    expect(screen.getByText('What you did, step by step.')).toBeTruthy();
    expect(await screen.findByText('2 reports')).toBeTruthy();
    expect(screen.getByText('C:\\Users\\me\\AppData\\Roaming\\DivBelt')).toBeTruthy();
    fireEvent.click(screen.getByTestId('help-open-logs'));
    fireEvent.click(screen.getByTestId('help-open-crashes'));
    fireEvent.click(screen.getByTestId('help-open-about'));
    expect(fake.calls).toEqual(
      expect.arrayContaining([
        ['app:show-window', ['logs']],
        ['app:open-crashes', []],
        ['app:show-window', ['about']],
      ]),
    );
  });
});

describe('TourLayer', () => {
  function shell(seen: boolean, page = 'home') {
    const tourSeen = vi.fn(() => ({ seen: true }));
    const fake = installFakeBridge({}, { tour: () => ({ seen }), 'tour-seen': tourSeen });
    const navigate = vi.fn();
    const view = renderWithTheme(
      <>
        <nav>
          <button data-testid="nav-home">Home</button>
          <button data-testid="nav-settings">Settings</button>
          <button data-testid={`nav-${HELP_PAGE}`}>Help</button>
        </nav>
        <button data-testid="move-mode">Move panels</button>
        <TourLayer pluginId="help" page={page} navigate={navigate} />
        <HelpPage pluginId="help" pageId="help" />
      </>,
    );
    return { fake, navigate, tourSeen, view };
  }

  it('is the layer of the plugin', () => {
    expect(ui.layer).toBe(HelpLayer);
  });

  it('shows on a first run with focus on the next button', async () => {
    shell(false);
    const card = await screen.findByTestId('tour-card');
    expect(within(card).getByText(TOUR_STEPS[0]!.title)).toBeTruthy();
    expect(screen.getByTestId('tour-step').textContent).toBe(`Step 1 of ${TOUR_STEPS.length}`);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('tour-next')));
  });

  it('stays hidden once seen', async () => {
    const { fake } = shell(true);
    await waitFor(() => expect(fake.calls.some(([, a]) => (a as unknown[])[1] === 'tour')).toBe(true));
    expect(screen.queryByTestId('tour')).toBeNull();
  });

  it('walks the steps, opens Home for the move step and stores seen at the end', async () => {
    const { navigate, tourSeen } = shell(false, 'settings');
    await screen.findByTestId('tour-card');
    const at = (k: number) =>
      screen.getByTestId('tour-step').textContent === `Step ${k} of ${TOUR_STEPS.length}`;
    for (let k = 1; k < TOUR_STEPS.length; k++) {
      fireEvent.click(screen.getByTestId('tour-next'));
      expect(at(k + 1)).toBe(true);
    }
    expect(navigate).toHaveBeenCalledWith('home');
    expect(screen.getByTestId('tour-next').textContent).toBe('Done');
    fireEvent.click(screen.getByTestId('tour-back'));
    expect(at(TOUR_STEPS.length - 1)).toBe(true);
    fireEvent.keyDown(screen.getByTestId('tour-card'), { key: 'ArrowRight' });
    fireEvent.click(screen.getByTestId('tour-next'));
    expect(screen.queryByTestId('tour')).toBeNull();
    await waitFor(() => expect(tourSeen).toHaveBeenCalledTimes(1));
  });

  it('cuts out the target of a step', async () => {
    shell(false);
    await screen.findByTestId('tour-card');
    expect(screen.queryByTestId('tour-hole')).toBeNull();
    // jsdom has no layout, so the target gets a box by hand
    const home = screen.getAllByTestId('nav-home')[0]!;
    home.getBoundingClientRect = () => ({
      x: 12,
      y: 60,
      left: 12,
      top: 60,
      width: 224,
      height: 40,
      right: 236,
      bottom: 100,
      toJSON: () => null,
    });
    fireEvent.click(screen.getByTestId('tour-next'));
    fireEvent.click(screen.getByTestId('tour-next'));
    expect(await screen.findByTestId('tour-hole')).toBeTruthy();
  });

  it('closes with skip, with Escape, with the X and with a click outside', async () => {
    for (const how of ['skip', 'escape', 'x', 'outside'] as const) {
      const { tourSeen, view } = shell(false);
      const card = await screen.findByTestId('tour-card');
      if (how === 'skip') fireEvent.click(screen.getByTestId('tour-skip'));
      if (how === 'escape') fireEvent.keyDown(card, { key: 'Escape' });
      if (how === 'x') fireEvent.click(screen.getByTestId('tour-close'));
      if (how === 'outside') fireEvent.click(screen.getByTestId('tour-backdrop'));
      await waitFor(() => expect(screen.queryByTestId('tour')).toBeNull());
      await waitFor(() => expect(tourSeen).toHaveBeenCalledTimes(1));
      view.unmount();
    }
  });

  it('leaves the page usable after it ends', async () => {
    shell(false);
    await screen.findByTestId('tour-card');
    fireEvent.click(screen.getByTestId('tour-skip'));
    await waitFor(() => expect(screen.queryByTestId('tour')).toBeNull());
    expect(document.querySelector('[aria-hidden="true"] [data-testid="move-mode"]')).toBeNull();
    const moved = vi.fn();
    screen.getByTestId('move-mode').addEventListener('click', moved);
    fireEvent.click(screen.getByTestId('move-mode'));
    expect(moved).toHaveBeenCalled();
  });

  it('starts again from the Help page and goes back there at the end', async () => {
    const { navigate, tourSeen } = shell(true, HELP_PAGE);
    await waitFor(() => expect(screen.getByTestId('help-tour')).toBeTruthy());
    fireEvent.click(screen.getByTestId('help-tour'));
    expect(await screen.findByTestId('tour-card')).toBeTruthy();
    expect(screen.getByTestId('tour-step').textContent).toBe(`Step 1 of ${TOUR_STEPS.length}`);
    fireEvent.click(screen.getByTestId('tour-close'));
    await waitFor(() => expect(tourSeen).toHaveBeenCalled());
    expect(navigate).not.toHaveBeenCalledWith('home');
    // the restart began on Help, and the page stayed on Help, so there is nothing to go back to
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('GuideDrawer', () => {
  function shell(page: string, drawer = true) {
    installFakeBridge({});
    const navigate = vi.fn();
    const view = renderWithTheme(
      <>
        <PageKeyContext.Provider value={page}>
          <Page title="Some tool" />
        </PageKeyContext.Provider>
        {drawer && <GuideDrawer pluginId="help" page={page} navigate={navigate} />}
      </>,
    );
    return { navigate, view };
  }

  it('puts a help icon on a tool page that opens its guide in the drawer', async () => {
    shell('tool:regex/builder');
    expect(screen.queryByTestId('guide-drawer')).toBeNull();
    fireEvent.click(await screen.findByTestId('page-help'));
    const drawer = await screen.findByTestId('guide-drawer');
    expect(within(drawer).getByRole('heading', { name: 'Regex', level: 2 })).toBeTruthy();
    expect(within(drawer).getByText('Do this')).toBeTruthy();
    expect(screen.getByTestId('guide-video').getAttribute('src')).toContain('regex');
    fireEvent.click(screen.getByTestId('guide-close'));
    await waitFor(() => expect(screen.queryByTestId('guide-drawer')).toBeNull());
  });

  it('shows no help icon on app pages, on Help itself or while the Help tool is off', () => {
    for (const page of ['home', 'settings', HELP_PAGE]) {
      const { view } = shell(page);
      expect(screen.queryByTestId('page-help')).toBeNull();
      view.unmount();
    }
    shell('tool:regex/builder', false);
    expect(screen.queryByTestId('page-help')).toBeNull();
  });

  it('points at a control from a step: closes the drawer and rings the control', async () => {
    Element.prototype.scrollIntoView = vi.fn();
    installFakeBridge({});
    const view = renderWithTheme(
      <>
        <PageKeyContext.Provider value="tool:heatmap/heatmap">
          <Page title="Heatmap" />
        </PageKeyContext.Provider>
        <GuideDrawer pluginId="help" page="tool:heatmap/heatmap" navigate={vi.fn()} />
        <div data-testid="hm-class">class</div>
      </>,
    );
    fireEvent.click(await screen.findByTestId('page-help'));
    await screen.findByTestId('guide-drawer');
    fireEvent.click(screen.getByTestId('guide-show-hm-class'));
    await waitFor(() => expect(screen.queryByTestId('guide-drawer')).toBeNull());
    await waitFor(() => expect(document.getElementById('ek-show-me')).not.toBeNull());
    fireEvent.pointerDown(document.body);
    expect(document.getElementById('ek-show-me')).toBeNull();
    view.unmount();
  });

  it('says so when the control is not on the page and keeps the drawer open', async () => {
    shell('tool:heatmap/heatmap');
    fireEvent.click(await screen.findByTestId('page-help'));
    await screen.findByTestId('guide-drawer');
    fireEvent.click(screen.getByTestId('guide-show-hm-class'));
    expect(await screen.findByText('Not on this page right now.')).toBeTruthy();
    expect(screen.getByTestId('guide-drawer')).toBeTruthy();
  });

  it('shows no Show me button on the Help page', () => {
    installFakeBridge({ 'hotkeys:get': () => hotkeys, 'plugins:list': () => [] });
    renderWithTheme(<HelpPage pluginId="help" pageId="help" />);
    fireEvent.click(screen.getByTestId('help-guide-heatmap'));
    expect(screen.queryByTestId('guide-show-hm-class')).toBeNull();
  });

  it('opens the same guide on the Help page', async () => {
    const { navigate, view } = shell('tool:claude/claude');
    fireEvent.click(await screen.findByTestId('page-help'));
    fireEvent.click(await screen.findByTestId('guide-open-help'));
    expect(navigate).toHaveBeenCalledWith(HELP_PAGE);
    view.unmount();
    installFakeBridge({ 'hotkeys:get': () => hotkeys, 'plugins:list': () => [] });
    renderWithTheme(<HelpPage pluginId="help" pageId="help" />);
    const reader = screen.getByTestId('help-guide');
    const title = TOOL_GUIDES.find((g) => g.id === 'claude-access')!.title;
    expect(within(reader).getByRole('heading', { level: 2, name: title })).toBeTruthy();
    expect(screen.getByTestId('help-guide-claude-access').getAttribute('aria-selected')).toBe('true');
  });
});

describe('guide keys', () => {
  it('shows the key the player has now, and follows a rebind', async () => {
    const blocks = parseMarkdown(
      [
        'Press {{key:price-check/check}} now.',
        '',
        '{{hotkeys:notes}}',
        '',
        '## More details',
        '',
        'Deep text.',
      ].join('\n'),
    );
    const b = bridge();
    renderWithTheme(<Markdown blocks={blocks} />);
    expect((await screen.findByTestId('guide-key-price-check/check')).textContent).toBe('Ctrl+D');
    expect(within(screen.getByTestId('guide-keys-notes')).getByText('Alt+N')).toBeTruthy();
    expect(within(screen.getByTestId('guide-keys-notes')).getByText('not set')).toBeTruthy();
    const next: HotkeysState = {
      ...hotkeys,
      bindings: hotkeys.bindings.map((x) => (x.id === 'price-check/check' ? { ...x, hotkey: 'F6' } : x)),
    };
    await act(async () => b.emit('hotkeys:state', next));
    await waitFor(() => expect(screen.getByTestId('guide-key-price-check/check').textContent).toBe('F6'));
    expect((screen.getByTestId('guide-more') as HTMLDetailsElement).open).toBe(false);
  });
});
