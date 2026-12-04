// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { HeatmapState } from '../src/shared/types';
import { HeatmapPage } from '../src/ui/HeatmapPage';
import { HeatmapPanel } from '../src/ui/HeatmapPanel';

const state = (over: Partial<HeatmapState> = {}): HeatmapState => ({
  picks: { className: 'Witch', ascendancy: 'Lich', league: '' },
  appLeague: 'Runes of Aldur',
  leagues: [
    { name: 'Runes of Aldur', slug: 'runesofaldur' },
    { name: 'Standard', slug: 'standard' },
  ],
  active: null,
  ...over,
});

const panelProps = (close = vi.fn()) => ({
  pluginId: 'heatmap',
  panelId: 'picker',
  props: null,
  openCount: 1,
  focusGame: vi.fn(),
  close,
});

const pick = async (testId: string, option: string) => {
  fireEvent.mouseDown(within(screen.getByTestId(testId).parentElement!).getByRole('combobox'));
  fireEvent.click(await screen.findByRole('option', { name: option }));
};

describe('HeatmapPage', () => {
  it('shows the remembered picks and saves a new class with any ascendancy', async () => {
    const save = vi.fn(() => ({ ok: true, value: null }));
    installFakeBridge({}, { state: () => state(), save });
    renderWithTheme(<HeatmapPage pluginId="heatmap" pageId="heatmap" />);
    expect(await screen.findByText('Lich')).toBeTruthy();
    expect(screen.getByText('App league (Runes of Aldur)')).toBeTruthy();
    await pick('hm-class', 'Ranger');
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({ className: 'Ranger', ascendancy: '', league: '' }),
    );
    await pick('hm-league', 'Standard');
    await waitFor(() =>
      expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ league: 'Standard' })),
    );
  });

  it('opens the heatmap and shows errors as text', async () => {
    const open = vi.fn(() => ({ ok: false, error: 'Pick a league first.' }));
    installFakeBridge({}, { state: () => state(), open });
    renderWithTheme(<HeatmapPage pluginId="heatmap" pageId="heatmap" />);
    fireEvent.click(await screen.findByTestId('hm-open'));
    expect(await screen.findByText('Pick a league first.')).toBeTruthy();
    expect((screen.getByTestId('hm-open-active') as HTMLButtonElement).disabled).toBe(true);
  });

  it('opens the heatmap of the active build', async () => {
    const openActive = vi.fn(() => ({ ok: true, value: 'u' }));
    installFakeBridge(
      {},
      {
        state: () =>
          state({ active: { className: 'Warrior', ascendancy: 'Titan', character: 'Testchar', level: 92 } }),
        'open-active': openActive,
      },
    );
    renderWithTheme(<HeatmapPage pluginId="heatmap" pageId="heatmap" />);
    expect(await screen.findByText('Testchar')).toBeTruthy();
    expect(screen.getByText('Titan, level 92')).toBeTruthy();
    fireEvent.click(screen.getByTestId('hm-open-active'));
    await waitFor(() => expect(openActive).toHaveBeenCalled());
  });
});

describe('HeatmapPanel', () => {
  it('opens the heatmap and closes', async () => {
    const open = vi.fn(() => ({ ok: true, value: 'u' }));
    installFakeBridge({}, { state: () => state(), open });
    const close = vi.fn();
    renderWithTheme(<HeatmapPanel {...panelProps(close)} />);
    expect(await screen.findByText('Lich')).toBeTruthy();
    fireEvent.click(screen.getByTestId('hm-open'));
    await waitFor(() => expect(close).toHaveBeenCalled());
  });

  it('stays open on an error and closes with the X', async () => {
    installFakeBridge(
      {},
      { state: () => state(), open: () => ({ ok: false, error: 'Pick a league first.' }) },
    );
    const close = vi.fn();
    renderWithTheme(<HeatmapPanel {...panelProps(close)} />);
    fireEvent.click(await screen.findByTestId('hm-open'));
    expect(await screen.findByText('Pick a league first.')).toBeTruthy();
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('hm-close'));
    expect(close).toHaveBeenCalled();
  });
});
