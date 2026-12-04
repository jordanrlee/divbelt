// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { DEFAULT_SETTINGS, type ResultItem, type ScanView } from '../src/shared/types';
import { HighlightPanel } from '../src/ui/HighlightPanel';
import { detailOf, statusText } from '../src/ui/parts';
import { ResultsPanel } from '../src/ui/ResultsPanel';
import { RitualPage } from '../src/ui/RitualPage';

const item = (name: string, value: number | null, over: Partial<ResultItem> = {}): ResultItem => ({
  key: name,
  name,
  category: 'Unique',
  icon: `Art/${name}.dds`,
  value,
  confidence: 0.82,
  confident: true,
  alternatives: [],
  cells: { col: 0, row: 0, w: 2, h: 1 },
  box: { x: 100, y: 200, width: 100, height: 50 },
  tier: null,
  ...over,
});

const view = (over: Partial<ScanView> = {}): ScanView => ({
  rev: 1,
  state: 'done',
  message: null,
  progress: null,
  items: [
    item('Mageblood', 240, { tier: 'divine' }),
    item('Omen of Light', 0.5, { category: 'Omen', tier: 'valuable', cells: { col: 4, row: 0, w: 1, h: 1 } }),
    item('Tabula Rasa', 0.02, { cells: { col: 2, row: 0, w: 2, h: 3 } }),
    item('Something', null, { confident: false, confidence: 0.4, alternatives: ['Other'] }),
  ],
  rates: { exalted: 400, chaos: 8 },
  unit: 'auto',
  scannedAt: 1000,
  debug: {
    game: { width: 1920, height: 1080, scale: 1 },
    grid: { x: 306, y: 266, width: 633, height: 527 },
    gridPx: { x: 306, y: 266, width: 633, height: 527 },
    check: { found: true, columns: 0.6, rows: 0.5, strongColumns: 11, strongRows: 9 },
    anchor: { dx: 2, dy: -1, base: 0.4, best: 0.6 },
    regions: 4,
    timings: { capture: 30, catalogue: 1200, detect: 400, identify: 900, total: 2600 },
  },
  catalogue: { ready: 480, failed: 3 },
  settings: DEFAULT_SETTINGS,
  ...over,
});

const panelProps = { pluginId: 'ritual-loot', panelId: 'results', props: null, openCount: 1 };

function install(v: ScanView) {
  return installFakeBridge(
    {},
    {
      view: () => v,
      icon: () => 'data:image/png;base64,AAAA',
      scan: vi.fn(),
      dismiss: vi.fn(),
      capture: () => ({ width: 633, height: 527, url: 'data:image/bmp;base64,AAAA' }),
    },
  );
}

const pluginCalls = (b: ReturnType<typeof install>, method: string) =>
  b.calls.filter(([c, a]) => c === 'plugin:invoke' && a[1] === method);

describe('results panel', () => {
  it('lists the rewards with prices, tiers and art', async () => {
    install(view());
    renderWithTheme(<ResultsPanel {...panelProps} close={vi.fn()} focusGame={vi.fn()} />);
    const rows = await screen.findAllByTestId('ritual-row');
    expect(rows.map((r) => r.getAttribute('data-tier'))).toEqual(['divine', 'valuable', 'none', 'none']);
    expect(rows[0]!.textContent).toContain('Mageblood');
    expect(rows[0]!.textContent).toContain('240div');
    expect(rows[1]!.textContent).toContain('200ex');
    expect(rows[3]!.textContent).toContain('No price');
    expect(rows[3]!.textContent).toContain('Not sure, 40%, or Other');
    await waitFor(() => expect(document.querySelectorAll('img').length).toBe(4));
    expect(screen.getByText(/4 rewards, about 241 div/)).toBeTruthy();
  });

  it('closes with the X and clears the highlights when it goes away', async () => {
    const b = install(view());
    const close = vi.fn();
    const r = renderWithTheme(<ResultsPanel {...panelProps} close={close} focusGame={vi.fn()} />);
    fireEvent.click(await screen.findByTestId('ritual-close'));
    expect(close).toHaveBeenCalled();
    r.unmount();
    await waitFor(() => expect(pluginCalls(b, 'dismiss')).toHaveLength(1));
  });

  it('scans again from the panel and gives focus back to the game', async () => {
    const b = install(view());
    const focusGame = vi.fn();
    renderWithTheme(<ResultsPanel {...panelProps} close={vi.fn()} focusGame={focusGame} />);
    await screen.findAllByTestId('ritual-row');
    fireEvent.click(screen.getByTestId('ritual-rescan'));
    await waitFor(() => expect(focusGame).toHaveBeenCalled());
    expect(pluginCalls(b, 'scan')).toHaveLength(1);
  });

  it('shows the step and progress while a scan runs', async () => {
    install(
      view({
        state: 'working',
        message: 'Preparing item icons',
        progress: { done: 5, total: 10 },
        items: [],
      }),
    );
    renderWithTheme(<ResultsPanel {...panelProps} close={vi.fn()} focusGame={vi.fn()} />);
    expect(await screen.findByText('Preparing item icons')).toBeTruthy();
    expect(getComputedStyle(screen.getByTestId('ritual-progress')).visibility).toBe('visible');
    expect(screen.getByText('Scanning')).toBeTruthy();
    expect((screen.getByTestId('ritual-rescan') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows an error in plain words', async () => {
    install(view({ state: 'error', message: 'The game window was not found.', items: [] }));
    renderWithTheme(<ResultsPanel {...panelProps} close={vi.fn()} focusGame={vi.fn()} />);
    expect(await screen.findByText('The game window was not found.')).toBeTruthy();
    expect(getComputedStyle(screen.getByTestId('ritual-progress')).visibility).toBe('hidden');
  });
});

describe('highlights panel', () => {
  it('frames only the lit rewards and takes no clicks', async () => {
    install(view());
    renderWithTheme(
      <HighlightPanel {...panelProps} panelId="highlights" close={vi.fn()} focusGame={vi.fn()} />,
    );
    await waitFor(() => expect(screen.getAllByTestId('ritual-highlight')).toHaveLength(2));
    const tiers = screen.getAllByTestId('ritual-highlight').map((g) => g.getAttribute('data-tier'));
    expect(tiers).toEqual(['divine', 'valuable']);
    expect(screen.getByTestId('ritual-highlight-svg').getAttribute('shape-rendering')).toBe('crispEdges');
    expect(screen.getAllByTestId('ritual-highlight')[0]!.textContent).toBe('240 div');
    expect(document.querySelectorAll('[data-ek-hit]')).toHaveLength(0);
    expect(screen.queryByTestId('ritual-debug-grid')).toBeNull();
  });

  it('draws nothing when highlights are off, and the grid when debugging', async () => {
    install(view({ settings: { ...DEFAULT_SETTINGS, highlights: false, debugOverlay: true } }));
    renderWithTheme(
      <HighlightPanel {...panelProps} panelId="highlights" close={vi.fn()} focusGame={vi.fn()} />,
    );
    const grid = await screen.findByTestId('ritual-debug-grid');
    expect(grid.querySelectorAll(':scope > rect')).toHaveLength(13 + 11 + 4);
    expect(screen.queryAllByTestId('ritual-highlight')).toHaveLength(0);
  });
});

describe('page', () => {
  it('shows the rewards and the grid check of the last scan', async () => {
    install(view());
    renderWithTheme(<RitualPage pluginId="ritual-loot" pageId="ritual-loot" />);
    expect(await screen.findAllByTestId('ritual-row')).toHaveLength(4);
    expect(screen.getByTestId('ritual-debug-grid-rect').textContent).toContain('306, 266, 633 x 527 px');
    expect(screen.getByTestId('ritual-debug-lines').textContent).toContain(
      'Found, 11 of 11 columns, 9 of 9 rows',
    );
    expect(screen.getByTestId('ritual-debug-anchor').textContent).toContain('Lines fit best +2, -1 px away');
    expect(screen.getByTestId('ritual-debug-time').textContent).toContain('2600 ms');
    expect(await screen.findByTestId('ritual-debug-picture')).toBeTruthy();
    expect(screen.getAllByTestId('ritual-debug-item')).toHaveLength(4);
  });

  it('starts a scan from the button', async () => {
    const b = install(view());
    renderWithTheme(<RitualPage pluginId="ritual-loot" pageId="ritual-loot" />);
    await screen.findAllByTestId('ritual-row');
    await act(async () => {
      fireEvent.click(screen.getByTestId('ritual-scan'));
    });
    expect(pluginCalls(b, 'scan')).toHaveLength(1);
  });

  it('asks for a first scan when there is none', async () => {
    install(view({ state: 'idle', items: [], debug: null, scannedAt: null }));
    renderWithTheme(<RitualPage pluginId="ritual-loot" pageId="ritual-loot" />);
    expect(await screen.findByText('Scan once to see the grid')).toBeTruthy();
    expect(screen.getByText('No rewards yet')).toBeTruthy();
  });
});

describe('text', () => {
  it('describes sure and unsure matches', () => {
    expect(detailOf(item('A', 1))).toBe('Unique, 2x1, 82% sure');
    expect(detailOf(item('B', 1, { category: 'Omen', cells: { col: 0, row: 0, w: 1, h: 1 } }))).toBe(
      'Omen, 1x1, 82% sure',
    );
    expect(detailOf(item('C', 1, { confident: false, confidence: 0.5 }))).toBe('Not sure, 50%');
  });

  it('says what to do before the first scan', () => {
    expect(statusText(null)).toBe('Open the ritual reward window and press the scan key');
    expect(statusText(view({ items: [item('A', null)] }))).toBe('1 reward');
  });
});
