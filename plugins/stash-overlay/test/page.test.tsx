// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { OverlayView } from '../src/shared/types';
import { StashPage } from '../src/ui/StashPage';

const view = (over: Partial<OverlayView> = {}): OverlayView => ({
  rev: 0,
  size: { width: 1920, height: 1080 },
  area: { x: 17, y: 161, width: 632, height: 632 },
  calibrated: false,
  tab: 'normal',
  slots: [],
  mode: 'view',
  highlights: [],
  ...over,
});

/** Waits until the page shows the loaded view; the size line renders empty before it. */
const loaded = (text = '1920 x 1080') =>
  waitFor(() => expect(screen.getByTestId('stash-window-size').textContent).toBe(text));

const render = (v: OverlayView, methods: Record<string, (...a: never[]) => unknown> = {}) => {
  const bridge = installFakeBridge(
    { 'settings:get': () => ({ lineStrength: 40 }) },
    { view: () => v, ...methods },
  );
  renderWithTheme(<StashPage pluginId="stash-overlay" pageId="stash-overlay" />);
  return bridge;
};

describe('StashPage', () => {
  it('shows the window size, the area and its default state', async () => {
    render(view());
    await loaded();
    expect(screen.getByText('At 17, 161, 632 x 632 px')).toBeTruthy();
    expect(screen.getByTestId('stash-area-state').textContent).toBe('Default');
    expect(screen.getByTestId('stash-reset-area').hasAttribute('disabled')).toBe(true);
    expect(getComputedStyle(screen.getByTestId('stash-slots-row')).visibility).toBe('hidden');
    expect(
      screen.getByTestId('stash-preview').querySelectorAll('[data-testid="stash-grid-lines"] rect'),
    ).toHaveLength(26);
  });

  it('picks a tab type and starts calibration', async () => {
    const setTab = vi.fn();
    const setMode = vi.fn();
    render(view({ calibrated: true }), { 'set-tab': setTab, 'set-mode': setMode });
    await loaded();
    expect(screen.getByTestId('stash-area-state').textContent).toBe('Calibrated');

    fireEvent.mouseDown(screen.getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: 'Essence tab' }));
    await waitFor(() => expect(setTab).toHaveBeenCalledWith('essence'));

    fireEvent.click(screen.getByTestId('stash-calibrate'));
    await waitFor(() => expect(setMode).toHaveBeenCalledWith('calibrate'));
  });

  it('runs the test highlight and shows why it failed', async () => {
    const test = vi.fn(() => ({ ok: false, error: 'This tab has no slots yet.' }));
    render(view({ tab: 'currency' }), { 'test-highlight': test });
    expect(await screen.findByText('No slots yet. Use Edit slots to draw them over the game.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('stash-test'));
    expect(await screen.findByText('This tab has no slots yet.')).toBeTruthy();
  });

  it('edits and clears the slots of a special tab after asking', async () => {
    const slots = [{ x: 0.1, y: 0.1, width: 0.1, height: 0.1 }];
    const clear = vi.fn();
    const setMode = vi.fn();
    render(view({ tab: 'ritual', slots }), { 'clear-slots': clear, 'set-mode': setMode });
    expect(await screen.findByText('1 slot on the ritual tab')).toBeTruthy();
    expect(getComputedStyle(screen.getByTestId('stash-slots-row')).visibility).toBe('visible');

    fireEvent.click(screen.getByTestId('stash-edit-slots'));
    await waitFor(() => expect(setMode).toHaveBeenCalledWith('slots'));

    fireEvent.click(screen.getByTestId('stash-clear-slots'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Delete every slot of the ritual tab?')).toBeTruthy();
    fireEvent.click(within(dialog).getByTestId('stash-confirm-clear'));
    await waitFor(() => expect(clear).toHaveBeenCalledOnce());
  });

  it('shows lit cells in the preview', async () => {
    render(
      view({
        highlights: [
          {
            source: 't',
            tab: 'normal',
            targets: [
              { x: 0, y: 0 },
              { x: 11, y: 11 },
            ],
            tone: 'accent',
            expiresAt: null,
          },
        ],
      }),
    );
    await loaded();
    await waitFor(() => expect(screen.getAllByTestId('stash-highlight')).toHaveLength(2));
  });
});
