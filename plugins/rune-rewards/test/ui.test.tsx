// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { RuneView } from '../src/shared/types';
import ui from '../src/ui/index';
import { RegionPanel } from '../src/ui/RegionPanel';
import { RewardsPanel } from '../src/ui/RewardsPanel';
import { RunePage } from '../src/ui/RunePage';
import { DEBUG, SCAN, view } from './fixtures/view';

const settings = (over: Record<string, unknown> = {}) => ({
  'settings:get': () => ({ showList: true, ...over }),
});

const panelProps = (panelId: string) => ({
  pluginId: 'rune-rewards',
  panelId,
  props: null,
  openCount: 1,
  close: vi.fn(),
  focusGame: vi.fn(),
});

describe('ui entry', () => {
  it('registers both panels and the page', () => {
    expect(Object.keys(ui.panels ?? {})).toEqual(['rewards', 'region']);
    expect(Object.keys(ui.pages ?? {})).toEqual(['rune-rewards']);
  });
});

describe('RewardsPanel', () => {
  it('draws badges next to the rows, lights the best row and ranks the list', async () => {
    const bridge = installFakeBridge(settings(), { view: () => view(), close: () => undefined });
    renderWithTheme(<RewardsPanel {...panelProps('rewards')} />);
    const badges = await screen.findAllByTestId('rune-badge');
    expect(badges).toHaveLength(3);
    expect(badges[1]!.getAttribute('data-best')).toBe('true');
    expect(badges[2]!.textContent).toBe('No price');
    expect(screen.getByTestId('rune-best-row')).toBeTruthy();
    const rows = screen.getAllByTestId('rune-list-row');
    expect(rows.map((r) => r.textContent)).toEqual([
      'Divine Orb2x2',
      'Greater Exalted Orb3x4.5chaos',
      'Unique Helmet1xNo price',
    ]);
    expect(screen.getByTestId('rune-total').textContent).toBe('2.15');
    // only the close button takes the mouse
    expect(document.querySelectorAll('[data-ek-hit]')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('rune-close'));
    await waitFor(() => expect(bridge.calls.some(([, a]) => a[1] === 'close')).toBe(true));
  });

  it('shows only the badges when the list is off', async () => {
    installFakeBridge(settings({ showList: false }), { view: () => view() });
    renderWithTheme(<RewardsPanel {...panelProps('rewards')} />);
    await screen.findAllByTestId('rune-badge');
    expect(screen.queryByTestId('rune-list-card')).toBeNull();
  });

  it('shows the reading state and the message when nothing is found', async () => {
    installFakeBridge(settings(), { view: () => view({ scanning: true, scan: null }) });
    const { unmount } = renderWithTheme(<RewardsPanel {...panelProps('rewards')} />);
    expect(await screen.findByTestId('rune-scanning')).toBeTruthy();
    unmount();
    const empty = { ...SCAN, status: 'empty' as const, message: 'No text found.', rewards: [], rows: [] };
    installFakeBridge(settings(), { view: () => view({ scan: empty }) });
    renderWithTheme(<RewardsPanel {...panelProps('rewards')} />);
    expect((await screen.findByTestId('rune-message')).textContent).toContain('No text found.');
  });
});

describe('RegionPanel', () => {
  it('draws the region with handles and the found rows, and nudges it', async () => {
    let current: RuneView = view({ mode: 'calibrate' });
    const setRegion = vi.fn((r: RuneView['region']) => {
      current = { ...current, rev: current.rev + 1, region: r, calibrated: true };
      return current;
    });
    const bridge = installFakeBridge(settings(), {
      view: () => current,
      'set-region': setRegion,
      'set-mode': () => undefined,
      scan: () => null,
      'reset-region': () => undefined,
    });
    const props = panelProps('region');
    renderWithTheme(<RegionPanel {...props} />);
    expect(await screen.findByTestId('rune-region-area')).toBeTruthy();
    expect(screen.getAllByTestId(/rune-handle-/)).toHaveLength(4);
    expect(screen.getAllByTestId('rune-region-row')).toHaveLength(3);
    expect(screen.getByTestId('rune-test-result').textContent).toBe('3 rewards');
    fireEvent.click(screen.getByTestId('rune-move-right'));
    await waitFor(() => expect(setRegion).toHaveBeenCalledWith({ ...current.region, x: 254 }));
    await waitFor(() => expect(screen.getByTestId('rune-region-position').textContent).toBe('254, 149'));
    fireEvent.keyDown(window, { key: 'ArrowDown', shiftKey: true });
    await waitFor(() => expect(screen.getByTestId('rune-region-position').textContent).toBe('254, 159'));
    fireEvent.click(screen.getByTestId('rune-region-test'));
    await waitFor(() => expect(bridge.calls.some(([, a]) => a[1] === 'scan')).toBe(true));
    fireEvent.click(screen.getByTestId('rune-region-done'));
    await waitFor(() => expect(props.focusGame).toHaveBeenCalled());
  });

  it('draws nothing outside the fit mode', async () => {
    installFakeBridge(settings(), { view: () => view() });
    renderWithTheme(<RegionPanel {...panelProps('region')} />);
    await screen.findByTestId('rune-region-panel');
    expect(screen.queryByTestId('rune-region-area')).toBeNull();
  });
});

describe('RunePage', () => {
  it('shows the last scan, the region and the debug view', async () => {
    const bridge = installFakeBridge(settings(), {
      view: () => view({ calibrated: true }),
      debug: () => DEBUG,
      scan: () => null,
      'set-mode': () => undefined,
      'copy-fixture': () => true,
    });
    renderWithTheme(<RunePage pluginId="rune-rewards" pageId="rune-rewards" />);
    await waitFor(() => expect(screen.getAllByTestId('rune-list-row')).toHaveLength(3));
    expect(screen.getByTestId('rune-window-size').textContent).toBe('1920 x 1080');
    expect(screen.getByTestId('rune-region-state').textContent).toBe('Fitted');
    expect(await screen.findAllByTestId('rune-debug-row')).toHaveLength(1);
    expect(screen.getByTestId('rune-debug-lines').textContent).toContain('3x Greater Exalted Orb');
    fireEvent.click(screen.getByTestId('rune-copy-fixture'));
    await screen.findByText('Copied. Paste it into a test fixture file.');
    fireEvent.click(screen.getByTestId('rune-scan'));
    fireEvent.click(screen.getByTestId('rune-calibrate'));
    await waitFor(() => {
      const methods = bridge.calls.map(([, a]) => a[1]);
      expect(methods).toContain('scan');
      expect(methods).toContain('set-mode');
    });
  });

  it('tells how to scan before the first scan', async () => {
    installFakeBridge(settings(), { view: () => view({ scan: null }), debug: () => null });
    renderWithTheme(<RunePage pluginId="rune-rewards" pageId="rune-rewards" />);
    expect(await screen.findByText('Press F6 in the game with the reward panel open.')).toBeTruthy();
    expect(screen.getByText('No crop yet')).toBeTruthy();
  });
});
