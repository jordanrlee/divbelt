// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { Board, BoardSummary } from '../src/shared/types';
import { BoardsPage } from '../src/ui/BoardsPage';

const summary = (id: string, name: string, strokeCount: number): BoardSummary => ({
  id,
  name,
  strokeCount,
  createdAt: 1,
  updatedAt: Date.UTC(2026, 10, 1),
});

const full: Board = {
  ...summary('b1', 'Boss plan', 1),
  strokes: [{ id: 's', color: 'good', width: 6, points: [0, 0, 50, 50] }],
};

let ctx: Record<string, unknown>;
beforeEach(() => {
  ctx = {};
  const g = new Proxy(ctx, {
    get: (t, k) => (k in t ? t[k as string] : (t[k as string] = vi.fn())),
    set: (t, k, v) => ((t[k as string] = v), true),
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => g as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,AAAA');
});

const setup = () => {
  let boards = [summary('b1', 'Boss plan', 1), summary('b2', 'Empty one', 0)];
  const methods = {
    list: () => boards,
    get: vi.fn(() => full),
    rename: vi.fn((id: string, name: string) => {
      boards = boards.map((b) => (b.id === id ? { ...b, name } : b));
      return true;
    }),
    remove: vi.fn((id: string) => {
      boards = boards.filter((b) => b.id !== id);
      return true;
    }),
    create: vi.fn(() => {
      boards = [...boards, summary('b3', 'Board 3', 0)];
      return { ...summary('b3', 'Board 3', 0), strokes: [] };
    }),
    show: vi.fn(),
  };
  installFakeBridge({}, methods);
  renderWithTheme(<BoardsPage pluginId="whiteboard" pageId="boards" />);
  return methods;
};

describe('BoardsPage', () => {
  it('lists boards with their stroke counts', async () => {
    setup();
    expect(await screen.findByText('Boss plan')).toBeTruthy();
    expect(screen.getByText(/^1 stroke, edited/)).toBeTruthy();
    expect(screen.getByText(/^0 strokes, edited/)).toBeTruthy();
    expect((screen.getByTestId('board-export-Empty one') as HTMLButtonElement).disabled).toBe(true);
  });

  it('renames a board with Enter and cancels with Escape', async () => {
    const m = setup();
    await screen.findByText('Boss plan');
    fireEvent.click(screen.getByTestId('board-rename-Boss plan'));
    const input = screen.getByTestId('board-name-input');
    fireEvent.change(input, { target: { value: 'Atlas route' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await screen.findByText('Atlas route')).toBeTruthy();
    expect(m.rename).toHaveBeenCalledWith('b1', 'Atlas route');

    fireEvent.click(screen.getByTestId('board-rename-Empty one'));
    const again = screen.getByTestId('board-name-input');
    fireEvent.change(again, { target: { value: 'Nope' } });
    fireEvent.keyDown(again, { key: 'Escape' });
    fireEvent.blur(again);
    expect(m.rename).toHaveBeenCalledOnce();
  });

  it('deletes a board after the confirm', async () => {
    const m = setup();
    await screen.findByText('Empty one');
    fireEvent.click(screen.getByTestId('board-delete-Empty one'));
    fireEvent.click(await screen.findByTestId('board-delete-confirm'));
    await waitFor(() => expect(screen.queryByText('Empty one')).toBeNull());
    expect(m.remove).toHaveBeenCalledWith('b2');
  });

  it('exports a board as a PNG download', async () => {
    const m = setup();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await screen.findByText('Boss plan');
    fireEvent.click(screen.getByTestId('board-export-Boss plan'));
    await waitFor(() => expect(click).toHaveBeenCalledOnce());
    expect(m.get).toHaveBeenCalledWith('b1');
    const a = click.mock.contexts[0] as HTMLAnchorElement;
    expect(a.download).toBe('Boss plan.png');
    expect(a.href).toBe('data:image/png;base64,AAAA');
    expect(ctx.lineTo).toHaveBeenCalledWith(50, 50);
  });

  it('creates a board and opens one in the overlay', async () => {
    const m = setup();
    await screen.findByText('Boss plan');
    fireEvent.click(screen.getByTestId('boards-new'));
    expect(await screen.findByText('Board 3')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Open in the overlay' })[0]!);
    await waitFor(() => expect(m.show).toHaveBeenCalledWith('b1'));
  });
});
