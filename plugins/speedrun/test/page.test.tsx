// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { routeOf } from '../src/shared/compare';
import { runsToCsv, runsToJson } from '../src/shared/export';
import { emptyTimer } from '../src/shared/timer';
import type { LiveState, RunDetail, RunRecord, RunSummary, Split } from '../src/shared/types';
import { SpeedrunPage } from '../src/ui/SpeedrunPage';

const zone = (name: string, areaId: string, elapsed: number): Split => ({
  name,
  areaId,
  kind: 'zone',
  elapsed,
  at: elapsed,
});

const record = (
  id: string,
  startedAt: number,
  splits: Split[],
  over: Partial<RunRecord> = {},
): RunRecord => ({
  id,
  startedAt,
  endedAt: startedAt + 1,
  totalMs: splits.at(-1)?.elapsed ?? 0,
  paused: false,
  marked: false,
  route: routeOf(splits),
  splits,
  ...over,
});

const PB = record('pb', Date.UTC(2026, 10, 27, 10), [
  zone('Clearfell', 'G1_2', 60_000),
  zone('The Grelwood', 'G1_4', 200_000),
]);
const SLOW = record(
  'slow',
  Date.UTC(2026, 10, 28, 10),
  [zone('Clearfell', 'G1_2', 50_000), zone('The Grelwood', 'G1_4', 230_000)],
  { paused: true },
);

/** A fake main side that keeps runs in memory and pushes events like the real one. */
function fakeMain(initial: RunRecord[]) {
  let runs = [...initial];
  let pbId: string | null = initial.find((r) => r.id === 'pb')?.id ?? null;
  const summaries = (): RunSummary[] =>
    runs.map(({ splits, ...r }) => ({ ...r, splitCount: splits.length, pb: r.id === pbId }));
  const bridge = installFakeBridge(
    {},
    {
      state: (): LiveState => ({ timer: emptyTimer({ name: 'Clearfell', areaId: 'G1_2' }), reference: null }),
      history: () => summaries(),
      run: (id: string): RunDetail | null => {
        const run = runs.find((r) => r.id === id);
        if (!run) return null;
        const reference = run.id === pbId ? null : (runs.find((r) => r.id === pbId) ?? null);
        return { run, reference };
      },
      delete: vi.fn((id: string) => {
        runs = runs.filter((r) => r.id !== id);
        changed();
        return true;
      }),
      mark: vi.fn((id: string, on: boolean) => {
        runs = runs.map((r) => ({ ...r, marked: r.id === id ? on : false }));
        pbId = on ? id : 'pb';
        changed();
        return true;
      }),
      export: vi.fn((id: string | null, format: string) => {
        const list = id === null ? runs : runs.filter((r) => r.id === id);
        const pbs = new Set(pbId ? [pbId] : []);
        return format === 'csv' ? runsToCsv(list, pbs) : runsToJson(list, pbs);
      }),
      'start-pause': vi.fn(() => true),
      split: vi.fn(),
      stop: vi.fn(),
      reset: vi.fn(),
      'toggle-panel': vi.fn(),
    },
  );
  const changed = () => queueMicrotask(() => bridge.emitPlugin('speedrun', 'history', null));
  return bridge;
}

const render = () => renderWithTheme(<SpeedrunPage pluginId="speedrun" pageId="speedrun" />);

describe('SpeedrunPage', () => {
  it('lists runs with total time, paused flag, splits count and the personal best', async () => {
    fakeMain([SLOW, PB]);
    render();
    const slow = await screen.findByTestId('speedrun-row-slow');
    expect(within(slow).getByText('0:03:50.00')).toBeTruthy();
    expect(within(slow).getByText('2')).toBeTruthy();
    expect(getComputedStyle(within(slow).getByText('Paused').parentElement!).visibility).toBe('visible');
    const pb = screen.getByTestId('speedrun-row-pb');
    expect(getComputedStyle(within(pb).getByText('Paused').parentElement!).visibility).toBe('hidden');
    expect(getComputedStyle(screen.getByTestId('speedrun-pb-pb')).visibility).toBe('visible');
    expect(getComputedStyle(screen.getByTestId('speedrun-pb-slow')).visibility).toBe('hidden');
    expect(screen.getByText('In Clearfell')).toBeTruthy();
  });

  it('shows the splits of the picked run with deltas against the personal best', async () => {
    fakeMain([SLOW, PB]);
    render();
    const one = await screen.findByTestId('speedrun-detail-split-1');
    expect(within(one).getByText('Clearfell')).toBeTruthy();
    expect(within(one).getByText('-0:10.00')).toBeTruthy();
    expect(within(screen.getByTestId('speedrun-detail-split-2')).getByText('+0:30.00')).toBeTruthy();
    expect(screen.getByTestId('speedrun-total-delta').textContent).toBe('+0:30.00');
    expect(screen.getByTestId('speedrun-total').textContent).toBe('0:03:50.00');

    fireEvent.click(screen.getByTestId('speedrun-row-pb'));
    await waitFor(() => expect(screen.getByText('This run is the personal best of its route')).toBeTruthy());
    expect(getComputedStyle(screen.getByTestId('speedrun-total-delta')).visibility).toBe('hidden');
  });

  it('marks a run as the personal best', async () => {
    const bridge = fakeMain([SLOW, PB]);
    render();
    fireEvent.click(await screen.findByTestId('speedrun-mark'));
    await waitFor(() => expect(bridge.methods.mark).toHaveBeenCalledWith('slow', true));
    await waitFor(() =>
      expect(getComputedStyle(screen.getByTestId('speedrun-pb-slow')).visibility).toBe('visible'),
    );
    expect(screen.getByRole('button', { name: 'Clear the personal best mark' })).toBeTruthy();
  });

  it('asks before deleting and can be dismissed with Escape', async () => {
    const bridge = fakeMain([SLOW, PB]);
    render();
    fireEvent.click(await screen.findByTestId('speedrun-delete'));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(bridge.methods.delete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('speedrun-delete'));
    fireEvent.click(await screen.findByTestId('speedrun-confirm-delete'));
    await waitFor(() => expect(bridge.methods.delete).toHaveBeenCalledWith('slow'));
    await waitFor(() => expect(screen.queryByTestId('speedrun-row-slow')).toBeNull());
  });

  it('exports one run as JSON and CSV with copy and a download link', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const bridge = fakeMain([SLOW, PB]);
    render();
    fireEvent.click(await screen.findByTestId('speedrun-export'));
    const text = (await screen.findByTestId('speedrun-export-text')) as HTMLTextAreaElement;
    await waitFor(() => expect(JSON.parse(text.value).runs[0].id).toBe('slow'));
    expect(bridge.methods.export).toHaveBeenCalledWith('slow', 'json');
    const link = screen.getByTestId('speedrun-download') as HTMLAnchorElement;
    expect(link.getAttribute('download')).toBe('speedrun-2026-11-28-10-00-00.json');
    expect(decodeURIComponent(link.href.split(',').slice(1).join(','))).toBe(text.value);

    fireEvent.mouseDown(within(screen.getByTestId('speedrun-export-dialog')).getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: 'CSV' }));
    await waitFor(() => expect(text.value.startsWith('run,started,')).toBe(true));
    expect(screen.getByTestId('speedrun-download').getAttribute('download')).toMatch(/\.csv$/);
    fireEvent.click(screen.getByTestId('speedrun-copy'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(runsToCsv([SLOW], new Set(['pb']))));

    fireEvent.click(screen.getByTestId('speedrun-dialog-close'));
    await waitFor(() => expect(screen.queryByTestId('speedrun-export-dialog')).toBeNull());
  });

  it('exports every run', async () => {
    const bridge = fakeMain([SLOW, PB]);
    render();
    await screen.findByTestId('speedrun-row-slow');
    fireEvent.click(screen.getByTestId('speedrun-export-all'));
    const text = (await screen.findByTestId('speedrun-export-text')) as HTMLTextAreaElement;
    await waitFor(() => expect(JSON.parse(text.value).runs).toHaveLength(2));
    expect(bridge.methods.export).toHaveBeenCalledWith(null, 'json');
    expect(screen.getByTestId('speedrun-download').getAttribute('download')).toBe('speedrun-all.json');
  });

  it('drives the current run from the controls', async () => {
    const bridge = fakeMain([]);
    render();
    expect(await screen.findByText('No runs yet. Stop a run to save it here.')).toBeTruthy();
    expect((screen.getByTestId('speedrun-export-all') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('speedrun-split') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('speedrun-start'));
    await waitFor(() => expect(bridge.methods['start-pause']).toHaveBeenCalledOnce());
    expect(screen.getByTestId('speedrun-current-time').textContent).toBe('0:00:00.00');
  });
});
