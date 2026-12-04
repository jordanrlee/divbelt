// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { allocate } from '../src/shared/planner';
import type { ActiveBuildView, SavedPlan, TreeStatus } from '../src/shared/types';
import { TreePage } from '../src/ui/TreePage';
import { fitCamera, toScreen } from '../src/ui/view';
import { BLOOD_MAGE, compact, model, PURE_ENERGY, WITCH } from './helpers';

const WIDTH = 700;
const HEIGHT = 640;
const ready: TreeStatus = {
  phase: 'ready',
  version: 'v1',
  fetchedAt: Date.UTC(2026, 11, 1),
  stale: null,
  error: null,
  refreshing: false,
};

let g: Record<string, unknown>;
beforeEach(() => {
  g = {};
  const proxy = new Proxy(g, {
    get: (t, k) => (k in t ? t[k as string] : (t[k as string] = vi.fn())),
    set: (t, k, v) => ((t[k as string] = v), true),
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => proxy as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(WIDTH);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(HEIGHT);
  vi.stubGlobal(
    'requestAnimationFrame',
    (fn: FrameRequestCallback) => setTimeout(() => fn(0), 0) as unknown as number,
  );
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
});

function setup(opts: { status?: TreeStatus; build?: ActiveBuildView | null; plans?: SavedPlan[] } = {}) {
  let plans = opts.plans ?? [];
  const methods = {
    status: vi.fn(() => opts.status ?? ready),
    refresh: vi.fn(() => opts.status ?? ready),
    tree: vi.fn(() => compact()),
    sprites: vi.fn(() => null),
    build: vi.fn(() => opts.build ?? null),
    draft: vi.fn(() => null),
    setDraft: vi.fn(),
    plans: vi.fn(() => plans),
    savePlan: vi.fn((input: SavedPlan, id: string | null) => {
      const p = { ...input, id: id ?? 'new', name: 'Plan 1', createdAt: 1, updatedAt: 1 };
      plans = [p];
      return p;
    }),
    renamePlan: vi.fn(),
    'open-build-import': vi.fn(),
    removePlan: vi.fn((id: string) => {
      plans = plans.filter((p) => p.id !== id);
      return true;
    }),
  };
  const bridge = installFakeBridge({}, methods);
  renderWithTheme(<TreePage pluginId="passive-tree" pageId="tree" />);
  return { methods, bridge };
}

/** Where a node sits on the canvas in the fitted view. */
function nodePoint(id: number) {
  const c = compact();
  const n = c.nodes.find((x) => x.id === id)!;
  return toScreen(
    fitCamera(c.bounds, { width: WIDTH, height: HEIGHT }),
    { width: WIDTH, height: HEIGHT },
    n.x,
    n.y,
  );
}

function clickNode(id: number) {
  const p = nodePoint(id);
  const canvas = screen.getByTestId('tree-canvas');
  fireEvent.pointerDown(canvas, { pointerId: 1, button: 0, clientX: p.x, clientY: p.y });
  fireEvent.pointerUp(canvas, { pointerId: 1, button: 0, clientX: p.x, clientY: p.y });
}

describe('TreePage', () => {
  it('shows a clear message when no tree can be loaded, with a retry', async () => {
    const { methods } = setup({
      status: {
        ...ready,
        phase: 'error',
        version: null,
        fetchedAt: null,
        error: 'The tree could not be downloaded.',
      },
    });
    expect(await screen.findByText('The tree could not be downloaded.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(methods.refresh).toHaveBeenCalled());
  });

  it('draws the tree, searches and lists matches', async () => {
    setup();
    expect(await screen.findByTestId('tree-canvas')).toBeTruthy();
    await waitFor(() => expect(g.arc).toHaveBeenCalled());
    expect(g.stroke).toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('tree-search-input'), { target: { value: 'pure energy' } });
    const card = screen.getByTestId('tree-search');
    expect(within(card).getByText('1')).toBeTruthy();
    fireEvent.click(await screen.findByTestId(`tree-result-${PURE_ENERGY}`));
    fireEvent.click(screen.getByTestId('tree-search-clear'));
    expect((screen.getByTestId('tree-search-input') as HTMLInputElement).value).toBe('');
  });

  it('plans by clicking nodes, with undo, redo, reset and save', async () => {
    const { methods } = setup();
    await screen.findByTestId('tree-canvas');
    await waitFor(() => expect(screen.getByTestId('tree-points').textContent).toBe('0'));
    // a Witch plan with the first ascendancy, as the class picker starts
    const expected = allocate(model(), { classIndex: WITCH, ascendancyId: 'Witch1', nodes: [] }, PURE_ENERGY);
    act(() => clickNode(PURE_ENERGY));
    await waitFor(() =>
      expect(screen.getByTestId('tree-points').textContent).toBe(String(expected.nodes.length)),
    );
    expect(screen.getByText('30% increased maximum Energy Shield')).toBeTruthy();
    fireEvent.click(screen.getByTestId('tree-undo'));
    expect(screen.getByTestId('tree-points').textContent).toBe('0');
    fireEvent.click(screen.getByTestId('tree-redo'));
    expect(screen.getByTestId('tree-points').textContent).toBe(String(expected.nodes.length));
    fireEvent.click(screen.getByTestId('tree-save'));
    await waitFor(() => expect(methods.savePlan).toHaveBeenCalled());
    expect(methods.savePlan.mock.calls[0]![0]).toMatchObject({ className: 'Witch', nodes: expected.nodes });
    expect(await screen.findByTestId('tree-plan-Plan 1')).toBeTruthy();
    fireEvent.click(screen.getByTestId('tree-reset'));
    expect(screen.getByTestId('tree-points').textContent).toBe('0');
    await waitFor(() => expect(methods.setDraft).toHaveBeenCalled());
  });

  it('filters the stat totals by every word of the search', async () => {
    setup();
    await screen.findByTestId('tree-canvas');
    act(() => clickNode(PURE_ENERGY));
    const list = await screen.findByTestId('tree-stat-list');
    const all = list.children.length;
    expect(within(list).getByText('30% increased maximum Energy Shield')).toBeTruthy();
    fireEvent.change(screen.getByTestId('tree-stat-search'), { target: { value: 'shield maximum' } });
    expect(
      within(screen.getByTestId('tree-stat-list')).getByText('30% increased maximum Energy Shield'),
    ).toBeTruthy();
    fireEvent.change(screen.getByTestId('tree-stat-search'), { target: { value: 'shield nothing' } });
    expect(screen.queryByTestId('tree-stat-list')).toBeNull();
    expect(within(screen.getByTestId('tree-stats')).getByText('Nothing matches the search.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('tree-stat-search-clear'));
    expect(screen.getByTestId('tree-stat-list').children.length).toBe(all);
  });

  it('shows the active build and starts a plan from it', async () => {
    const path = allocate(
      model(),
      { classIndex: WITCH, ascendancyId: BLOOD_MAGE, nodes: [] },
      PURE_ENERGY,
    ).nodes;
    setup({
      build: {
        character: 'Hexa',
        className: 'Witch',
        ascendancy: 'Blood Mage',
        level: 90,
        source: 'Path of Building',
        nodes: path,
      },
    });
    expect(await screen.findByTestId('tree-build')).toBeTruthy();
    expect(screen.getByTestId('tree-build-character').textContent).toBe('Hexa');
    expect(screen.getByTestId('tree-build-source').textContent).toBe('Path of Building');
    expect(screen.getByTestId('tree-build-points').textContent).toBe(String(path.length));
    fireEvent.click(screen.getByTestId('tree-from-build'));
    expect(await screen.findByTestId('tree-class')).toBeTruthy();
    expect(screen.getByTestId('tree-points').textContent).toBe(String(path.length));
  });

  it('says no build is active on the build tab and opens Build import', async () => {
    const { methods } = setup();
    await screen.findByTestId('tree-canvas');
    fireEvent.click(screen.getByTestId('tree-tab-build'));
    const empty = await screen.findByTestId('tree-no-build');
    expect(empty.textContent).toContain('No build is active. Import one to see its passives here.');
    fireEvent.click(screen.getByTestId('tree-open-import'));
    await waitFor(() => expect(methods['open-build-import']).toHaveBeenCalled());
  });

  it('loads and deletes saved plans after a confirm', async () => {
    const plan: SavedPlan = {
      id: 'p1',
      name: 'Energy shield',
      className: 'Witch',
      ascendancyId: BLOOD_MAGE,
      nodes: allocate(model(), { classIndex: WITCH, ascendancyId: BLOOD_MAGE, nodes: [] }, PURE_ENERGY).nodes,
      createdAt: 1,
      updatedAt: 1,
    };
    const { methods } = setup({ plans: [plan] });
    expect(await screen.findByText('Energy shield')).toBeTruthy();
    expect(screen.getByText(`Witch, Blood Mage, ${plan.nodes.length} points`)).toBeTruthy();
    fireEvent.click(screen.getByTestId('tree-plan-load-Energy shield'));
    await waitFor(() =>
      expect(screen.getByTestId('tree-points').textContent).toBe(String(plan.nodes.length)),
    );
    fireEvent.click(screen.getByTestId('tree-plan-delete-Energy shield'));
    fireEvent.click(await screen.findByTestId('tree-plan-delete-confirm'));
    await waitFor(() => expect(screen.queryByText('Energy shield')).toBeNull());
    expect(methods.removePlan).toHaveBeenCalledWith('p1');
  });
});
