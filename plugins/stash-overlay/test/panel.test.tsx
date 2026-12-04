// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { OverlayView } from '../src/shared/types';
import { GridPanel } from '../src/ui/GridPanel';

const AREA = { x: 20, y: 100, width: 480, height: 480 };

const view = (over: Partial<OverlayView> = {}): OverlayView => ({
  rev: 0,
  size: { width: 1024, height: 768 },
  area: AREA,
  calibrated: true,
  tab: 'normal',
  slots: [],
  mode: 'view',
  highlights: [],
  ...over,
});

const settings = (over: Record<string, unknown> = {}) => ({
  'settings:get': () => ({ showLines: true, lineStrength: 40, ...over }),
});

const props = { pluginId: 'stash-overlay', panelId: 'grid', props: null, openCount: 1 };

const render = (v: OverlayView, methods: Record<string, (...a: never[]) => unknown> = {}, s = {}) => {
  const bridge = installFakeBridge(settings(s), { view: () => v, ...methods });
  const focusGame = vi.fn();
  renderWithTheme(<GridPanel {...props} close={vi.fn()} focusGame={focusGame} />);
  return { bridge, focusGame };
};

const lineRects = () => screen.getByTestId('stash-grid-lines').querySelectorAll('rect').length;

describe('GridPanel', () => {
  it('draws a crisp 12 by 12 grid that takes no clicks', async () => {
    const { bridge } = render(view());
    await screen.findByTestId('stash-grid-lines');
    expect(lineRects()).toBe(26);
    expect(screen.getByTestId('stash-grid-svg').getAttribute('shape-rendering')).toBe('crispEdges');
    expect(document.querySelectorAll('[data-ek-hit]')).toHaveLength(0);
    expect(bridge.calls.some(([c]) => c === 'overlay:layout')).toBe(false);
  });

  it('draws 25 lines a side on a quad tab and the lit cells', async () => {
    render(
      view({
        tab: 'quad',
        highlights: [
          {
            source: 'a',
            tab: 'quad',
            targets: [
              { x: 0, y: 0 },
              { x: 4, y: 4, w: 2, h: 2 },
            ],
            tone: 'good',
            expiresAt: null,
          },
        ],
      }),
    );
    await screen.findByTestId('stash-grid-lines');
    expect(lineRects()).toBe(50);
    const lit = screen.getAllByTestId('stash-highlight');
    expect(lit).toHaveLength(2);
    const fill = lit[1]!.querySelector('rect')!;
    expect(Number(fill.getAttribute('x'))).toBe(20 + 4 * 20);
    expect(Number(fill.getAttribute('width'))).toBe(40);
  });

  it('hides the lines when the setting is off but still shows lit cells', async () => {
    render(
      view({
        highlights: [
          { source: 'a', tab: 'normal', targets: [{ x: 1, y: 1 }], tone: 'accent', expiresAt: null },
        ],
      }),
      {},
      { showLines: false },
    );
    await screen.findByTestId('stash-highlight');
    await waitFor(() => expect(screen.queryByTestId('stash-grid-lines')).toBeNull());
  });

  it('calibrates with the nudge buttons and finishes with Done', async () => {
    let v = view({ mode: 'calibrate' });
    const setMode = vi.fn();
    const setArea = vi.fn((r: OverlayView['area']) => {
      v = { ...v, area: r, rev: v.rev + 1 };
      queueMicrotask(() => bridge.emitPlugin('stash-overlay', 'changed', null));
      return v;
    });
    const { bridge, focusGame } = render(v, { 'set-area': setArea, 'set-mode': setMode });
    bridge.methods.view = () => v;
    await screen.findByTestId('stash-calibrate-bar');
    expect(screen.getByTestId('stash-hit').hasAttribute('data-ek-hit')).toBe(true);
    expect(screen.getByTestId('stash-calibrate-bar').hasAttribute('data-ek-hit')).toBe(true);
    expect(screen.getByTestId('stash-calibrate-size').textContent).toBe('480 x 480');
    expect(screen.getAllByTestId(/stash-handle-/)).toHaveLength(4);

    fireEvent.click(screen.getByTestId('stash-move-right'));
    await waitFor(() => expect(setArea).toHaveBeenLastCalledWith({ ...AREA, x: 21 }));
    await waitFor(() => expect(screen.getByTestId('stash-calibrate-position').textContent).toBe('21, 100'));
    fireEvent.click(screen.getByTestId('stash-size-down'));
    await waitFor(() => expect(setArea).toHaveBeenLastCalledWith({ ...AREA, x: 21, height: 481 }));
    await waitFor(() => expect(screen.getByTestId('stash-calibrate-size').textContent).toBe('480 x 481'));

    fireEvent.keyDown(window, { key: 'ArrowUp', shiftKey: true });
    await waitFor(() => expect(setArea).toHaveBeenLastCalledWith({ ...AREA, x: 21, y: 90, height: 481 }));
    fireEvent.keyDown(window, { key: 'ArrowRight', ctrlKey: true });
    await waitFor(() =>
      expect(setArea).toHaveBeenLastCalledWith({ ...AREA, x: 21, y: 90, width: 481, height: 481 }),
    );

    fireEvent.click(screen.getByTestId('stash-calibrate-done'));
    await waitFor(() => expect(setMode).toHaveBeenCalledWith('view'));
    await waitFor(() => expect(focusGame).toHaveBeenCalled());
  });

  it('drags a corner to resize the area', async () => {
    const setArea = vi.fn();
    render(view({ mode: 'calibrate' }), { 'set-area': setArea });
    const hit = await screen.findByTestId('stash-hit');
    fireEvent.pointerDown(hit, { button: 0, clientX: 500, clientY: 580, pointerId: 1 });
    fireEvent.pointerMove(hit, { clientX: 510, clientY: 590, pointerId: 1 });
    fireEvent.pointerUp(hit, { clientX: 510, clientY: 590, pointerId: 1 });
    await waitFor(() => expect(setArea).toHaveBeenCalledWith({ x: 20, y: 100, width: 490, height: 490 }));
  });

  it('draws a new slot on a special tab and numbers the slots', async () => {
    const slots = [{ x: 0, y: 0, width: 0.1, height: 0.1 }];
    let v = view({ mode: 'slots', tab: 'currency', slots });
    const setSlots = vi.fn((list: OverlayView['slots']) => {
      v = { ...v, slots: list, rev: v.rev + 1 };
      return v;
    });
    const { bridge } = render(v, { 'set-slots': setSlots });
    bridge.methods.view = () => v;
    await screen.findByTestId('stash-slots-bar');
    expect(screen.getByTestId('stash-slots-count').textContent).toBe('1');
    expect(screen.getByTestId('stash-grid-svg').querySelector('text')?.textContent).toBe('1');
    expect(screen.getByTestId('stash-slot-delete').hasAttribute('disabled')).toBe(true);

    const hit = screen.getByTestId('stash-hit');
    fireEvent.pointerDown(hit, { button: 0, clientX: 260, clientY: 340, pointerId: 1 });
    fireEvent.pointerMove(hit, { clientX: 308, clientY: 388, pointerId: 1 });
    fireEvent.pointerUp(hit, { clientX: 308, clientY: 388, pointerId: 1 });
    await waitFor(() =>
      expect(setSlots).toHaveBeenCalledWith([slots[0], { x: 0.5, y: 0.5, width: 0.1, height: 0.1 }]),
    );

    act(() => bridge.emitPlugin('stash-overlay', 'changed', null));
    await waitFor(() => expect(screen.getByTestId('stash-slots-picked').textContent).toBe('Slot 2'));
    fireEvent.click(screen.getByTestId('stash-slot-delete'));
    await waitFor(() => expect(setSlots).toHaveBeenLastCalledWith([slots[0]]));
  });
});
