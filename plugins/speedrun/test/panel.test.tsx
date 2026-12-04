// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SEVERITY } from '@divbelt/ui';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { emptyTimer } from '../src/shared/timer';
import type { LiveState, RunRecord, Split, TimerData } from '../src/shared/types';
import { SpeedrunPanel } from '../src/ui/SpeedrunPanel';

const zone = (name: string, areaId: string, elapsed: number): Split => ({
  name,
  areaId,
  kind: 'zone',
  elapsed,
  at: elapsed,
});

const SPLITS = [
  zone('Clearfell', 'G1_2', 61_000),
  zone('The Grelwood', 'G1_4', 120_000),
  zone('The Red Vale', 'G1_5', 200_000),
  zone('Clearfell Encampment', 'G1_town', 250_000),
  zone('The Grim Tangle', 'G1_6', 300_000),
];

const reference: RunRecord = {
  id: 'pb',
  startedAt: 0,
  endedAt: 0,
  totalMs: 3_723_450,
  paused: false,
  marked: false,
  route: '',
  splits: [zone('The Red Vale', 'G1_5', 210_000), zone('Clearfell Encampment', 'G1_town', 240_000)],
};

const timer = (over: Partial<TimerData> = {}): TimerData => ({
  ...emptyTimer({ name: 'The Grim Tangle', areaId: 'G1_6' }),
  state: 'finished',
  startedAt: 1_000,
  endedAt: 1_000 + 312_340,
  splits: SPLITS,
  ...over,
});

/** The rgb() form a browser computes for a theme color. */
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

const props = { pluginId: 'speedrun', panelId: 'panel', props: null, openCount: 1 };

const install = (state: () => LiveState, methods: Record<string, () => unknown> = {}, panelSplits = 4) =>
  installFakeBridge(
    { 'settings:get': () => ({ autoStart: false, levelSplits: false, panelSplits }) },
    { state, ...methods },
  );

afterEach(() => vi.useRealTimers());

describe('SpeedrunPanel', () => {
  it('shows the time with hundredths, the zone and the last splits with deltas', async () => {
    install(() => ({ timer: timer(), reference }));
    renderWithTheme(<SpeedrunPanel {...props} close={vi.fn()} focusGame={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('speedrun-time').textContent).toBe('0:05:12.34'));
    expect(screen.getByTestId('speedrun-zone').textContent).toBe('The Grim Tangle');
    expect(screen.getByTestId('speedrun-state').textContent).toBe('Finished');
    expect(screen.getByTestId('speedrun-pb').textContent).toBe('1:02:03.45');
    expect(screen.queryByTestId('speedrun-split-1')).toBeNull();
    const vale = screen.getByTestId('speedrun-split-3');
    expect(getComputedStyle(within(vale).getByText('-0:10.00')).color).toBe(rgb(SEVERITY.good));
    const town = screen.getByTestId('speedrun-split-4');
    expect(getComputedStyle(within(town).getByText('+0:10.00')).color).toBe(rgb(SEVERITY.crit));
    expect(within(screen.getByTestId('speedrun-split-5')).getByText('0:05:00.00')).toBeTruthy();
  });

  it('keeps empty split slots so nothing moves as splits arrive', async () => {
    install(() => ({ timer: timer({ splits: SPLITS.slice(0, 1) }), reference: null }), {}, 3);
    renderWithTheme(<SpeedrunPanel {...props} close={vi.fn()} focusGame={vi.fn()} />);
    await screen.findByTestId('speedrun-split-1');
    const rows = screen.getByTestId('speedrun-splits').children;
    expect(rows).toHaveLength(3);
    expect(getComputedStyle(rows[1] as Element).visibility).toBe('hidden');
    expect(screen.getByText('No personal best yet')).toBeTruthy();
    expect(getComputedStyle(screen.getByTestId('speedrun-pb')).visibility).toBe('hidden');
  });

  it('ticks while running', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(10_000);
    install(() => ({
      timer: timer({ state: 'running', startedAt: 10_000, endedAt: null, splits: [] }),
      reference: null,
    }));
    renderWithTheme(<SpeedrunPanel {...props} close={vi.fn()} focusGame={vi.fn()} />);
    await vi.waitFor(() => expect(screen.getByTestId('speedrun-state').textContent).toBe('Running'));
    // the tick interval starts in an effect after the Running render
    await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0));
    const before = screen.getByTestId('speedrun-time').textContent;
    act(() => vi.advanceTimersByTime(1_000));
    const after = screen.getByTestId('speedrun-time').textContent!;
    expect(after).not.toBe(before);
    expect(after).toMatch(/^0:00:0[12]\.\d\d$/);
  });

  it('lets only the buttons take the mouse and hands focus back to the game', async () => {
    const start = vi.fn(() => true);
    const focusGame = vi.fn();
    const close = vi.fn();
    const bridge = install(
      () => ({
        timer: timer({ state: 'idle', startedAt: null, endedAt: null, splits: [] }),
        reference: null,
      }),
      {
        'start-pause': start,
      },
    );
    renderWithTheme(<SpeedrunPanel {...props} close={close} focusGame={focusGame} />);
    await screen.findByText('Ready');
    const hits = Array.from(document.querySelectorAll('[data-ek-hit]'));
    expect(hits).toEqual([screen.getByTestId('speedrun-controls')]);
    expect(screen.getByTestId('speedrun-time').closest('[data-ek-hit]')).toBeNull();
    expect((screen.getByTestId('speedrun-panel-split') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('speedrun-panel-start'));
    await waitFor(() => expect(start).toHaveBeenCalledOnce());
    await waitFor(() => expect(focusGame).toHaveBeenCalled());

    bridge.methods.state = () => ({
      timer: timer({ state: 'paused', pausedSince: 5_000, endedAt: null }),
      reference: null,
    });
    act(() => bridge.emitPlugin('speedrun', 'changed', null));
    await waitFor(() => expect(screen.getByTestId('speedrun-state').textContent).toBe('Paused'));
    expect(screen.getByRole('button', { name: 'Resume' })).toBeTruthy();
    fireEvent.click(screen.getByTestId('speedrun-close'));
    expect(close).toHaveBeenCalledOnce();
  });
});
