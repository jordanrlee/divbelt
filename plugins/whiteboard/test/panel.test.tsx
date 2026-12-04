// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { Stroke } from '../src/shared/model';
import type { Board } from '../src/shared/types';
import { BoardPanel } from '../src/ui/BoardPanel';

const fakeContext = () =>
  new Proxy({} as Record<string, unknown>, {
    get: (target, key) => (key in target ? target[key as string] : (target[key as string] = vi.fn())),
    set: (target, key, value) => ((target[key as string] = value), true),
  });

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => fakeContext() as unknown as CanvasRenderingContext2D,
  );
});

const board = (strokes: Stroke[] = [], id = 'b1', name = 'Board 1'): Board => ({
  id,
  name,
  strokes,
  strokeCount: strokes.length,
  createdAt: 1,
  updatedAt: 1,
});

const line: Stroke = { id: 'old', color: 'bone', width: 6, points: [100, 100, 200, 100] };
const props = { pluginId: 'whiteboard', panelId: 'board', props: null, openCount: 1, focusGame: vi.fn() };

const setup = (initial: Board = board()) => {
  const save = vi.fn((_id: string, strokes: Stroke[]) => ({ ...initial, strokeCount: strokes.length }));
  const bridge = installFakeBridge(
    {},
    {
      open: (id?: string) => (id === 'b2' ? board([], 'b2', 'Bosses') : initial),
      create: () => board([], 'b3', 'Board 2'),
      list: () => [initial, board([], 'b2', 'Bosses')],
      save,
    },
  );
  const close = vi.fn();
  renderWithTheme(<BoardPanel {...props} close={close} />);
  return { bridge, close, save };
};

const canvas = () => screen.getByTestId('whiteboard-canvas');
const draw = (points: Array<[number, number]>) => {
  const [first, ...rest] = points;
  fireEvent.pointerDown(canvas(), { pointerId: 1, button: 0, clientX: first![0], clientY: first![1] });
  for (const [x, y] of rest) fireEvent.pointerMove(canvas(), { pointerId: 1, clientX: x, clientY: y });
  fireEvent.pointerUp(canvas(), { pointerId: 1, button: 0 });
};
const pressed = (id: string) => screen.getByTestId(id).getAttribute('aria-pressed');
const disabled = (id: string) => (screen.getByTestId(id) as HTMLButtonElement).disabled;
const key = (k: string, extra: Record<string, boolean> = {}) =>
  fireEvent.keyDown(screen.getByTestId('whiteboard-panel'), { key: k, ...extra });

describe('BoardPanel', () => {
  it('shows the toolbar with the pen selected and switches tools, colors and widths', async () => {
    setup();
    await waitFor(() => expect(screen.getByText('Board 1')).toBeTruthy());
    expect(pressed('tool-pen')).toBe('true');
    expect(pressed('color-bone')).toBe('true');
    expect(pressed('width-6')).toBe('true');
    expect(disabled('whiteboard-undo')).toBe(true);
    fireEvent.click(screen.getByTestId('tool-eraser'));
    expect(pressed('tool-eraser')).toBe('true');
    expect(pressed('tool-pen')).toBe('false');
    fireEvent.click(screen.getByTestId('color-crimson'));
    expect(pressed('color-crimson')).toBe('true');
    expect(pressed('tool-pen')).toBe('true');
    fireEvent.click(screen.getByTestId('width-12'));
    expect(pressed('width-12')).toBe('true');
    expect(screen.getByRole('button', { name: 'Undo (Ctrl+Z)' })).toBeTruthy();
  });

  it('draws a stroke, undoes and redoes it from the keyboard, and saves it', async () => {
    const { save } = setup();
    await screen.findByText('Board 1');
    fireEvent.click(screen.getByTestId('color-magic'));
    draw([
      [10, 10],
      [40, 20],
      [80, 30],
    ]);
    expect(disabled('whiteboard-undo')).toBe(false);
    await waitFor(() => expect(save).toHaveBeenCalled());
    const [id, strokes] = save.mock.calls.at(-1)!;
    expect(id).toBe('b1');
    expect(strokes).toHaveLength(1);
    expect(strokes[0]).toMatchObject({ color: 'magic', width: 6, points: [10, 10, 40, 20, 80, 30] });

    key('z', { ctrlKey: true });
    expect(disabled('whiteboard-undo')).toBe(true);
    expect(disabled('whiteboard-redo')).toBe(false);
    key('y', { ctrlKey: true });
    expect(disabled('whiteboard-redo')).toBe(true);
    key('z', { ctrlKey: true });
    key('Z', { ctrlKey: true, shiftKey: true });
    expect(disabled('whiteboard-redo')).toBe(true);
    await waitFor(() => expect(save.mock.calls.at(-1)![1]).toHaveLength(1));
  });

  it('erases a loaded stroke with one drag and clears the board', async () => {
    const { save } = setup(board([line, { ...line, id: 'low', points: [100, 300, 200, 300] }]));
    await screen.findByText('Board 1');
    fireEvent.click(screen.getByTestId('tool-eraser'));
    draw([
      [150, 90],
      [150, 104],
    ]);
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls.at(-1)![1].map((s: Stroke) => s.id)).toEqual(['low']);
    fireEvent.click(screen.getByTestId('whiteboard-clear'));
    expect(disabled('whiteboard-clear')).toBe(true);
    await waitFor(() => expect(save.mock.calls.at(-1)![1]).toEqual([]));
    fireEvent.click(screen.getByTestId('whiteboard-undo'));
    expect(disabled('whiteboard-clear')).toBe(false);
  });

  it('closes on Escape and saves pending strokes first', async () => {
    const { close, save } = setup();
    await screen.findByText('Board 1');
    draw([
      [5, 5],
      [50, 50],
    ]);
    key('Escape');
    expect(close).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledOnce();
  });

  it('creates a new board and switches boards from the picker', async () => {
    const { bridge } = setup(board([line]));
    await screen.findByText('Board 1');
    fireEvent.click(screen.getByTestId('whiteboard-new'));
    await screen.findByText('Board 2');
    expect(disabled('whiteboard-clear')).toBe(true);
    fireEvent.mouseDown(screen.getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: 'Bosses' }));
    await waitFor(() =>
      expect(bridge.calls.some(([, a]) => a[1] === 'open' && (a[2] as unknown[])[0] === 'b2')).toBe(true),
    );
  });

  it('loads the board the app page asks to show', async () => {
    const { bridge } = setup();
    await screen.findByText('Board 1');
    bridge.emitPlugin('whiteboard', 'show', 'b2');
    expect(await screen.findByText('Bosses', { selector: 'p' })).toBeTruthy();
  });
});
