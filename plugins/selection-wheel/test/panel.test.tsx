// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PluginInfo } from '@divbelt/plugin-api/ui';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { RunResult, WheelState } from '../src/shared/layouts';
import { WheelPanel } from '../src/ui/WheelPanel';

const state = (): WheelState => ({
  activeId: 'a',
  layouts: [
    {
      id: 'a',
      name: 'Main',
      items: [
        { label: 'Notes', icon: 'note', action: { kind: 'panel', panelId: 'notes/panel' } },
        { label: 'Price', icon: 'price', action: { kind: 'panel', panelId: 'price-check/panel' } },
        { label: 'Wiki', icon: 'info', action: { kind: 'url', url: 'https://www.poe2wiki.net/' } },
        { label: 'Settings', icon: 'keyboard', action: { kind: 'page', page: 'settings' } },
      ],
    },
  ],
});

const tool = (id: string, panel: { transient?: boolean; takesFocus?: boolean }): PluginInfo => ({
  enabled: true,
  error: null,
  manifest: {
    id,
    name: id,
    description: '',
    icon: 'help',
    panels: [
      {
        id: 'panel',
        title: id,
        anchor: 'right',
        defaultSize: { width: 100, height: 100 },
        interactive: true,
        ...panel,
      },
    ],
  },
});

const setup = (opts: { iconsOnly?: boolean; run?: (i: number) => RunResult } = {}) => {
  const run = vi.fn(opts.run ?? ((): RunResult => ({ ok: true, kind: 'panel' })));
  const close = vi.fn();
  const focusGame = vi.fn();
  installFakeBridge(
    {
      'settings:get': () => ({ iconsOnly: opts.iconsOnly ?? false, takeFocus: true }),
      'plugins:list': () => [tool('notes', {}), tool('price-check', { transient: true })],
    },
    { state: () => state(), run },
  );
  renderWithTheme(
    <WheelPanel
      pluginId="selection-wheel"
      panelId="wheel"
      props={null}
      openCount={1}
      close={close}
      focusGame={focusGame}
    />,
  );
  return { run, close, focusGame };
};

const slice = (n: number) => screen.getByTestId(`wheel-slice-${n}`);
const hub = () => screen.getByTestId('wheel-hub-label').textContent;

describe('WheelPanel', () => {
  it('draws one slice per item and takes keyboard focus', async () => {
    setup();
    expect(await screen.findByTestId('wheel-slice-4')).toBeTruthy();
    expect(screen.queryByTestId('wheel-slice-5')).toBeNull();
    expect(slice(1).getAttribute('d')).toMatch(/^M .* Z$/);
    expect(document.activeElement).toBe(screen.getByTestId('wheel-panel'));
    expect(hub()).toBe('Main');
  });

  it('fills the hovered slice and names it in the middle', async () => {
    setup();
    await screen.findByTestId('wheel-slice-2');
    expect(slice(2).getAttribute('fill')).toBe('var(--ek-obs2)');
    fireEvent.mouseEnter(slice(2));
    expect(slice(2).getAttribute('fill')).toBe('var(--ek-blood)');
    expect(slice(1).getAttribute('fill')).toBe('var(--ek-obs2)');
    expect(slice(2).getAttribute('stroke')).toBeNull();
    expect(hub()).toBe('Price');
    fireEvent.mouseLeave(slice(2));
    expect(slice(2).getAttribute('fill')).toBe('var(--ek-obs2)');
    expect(hub()).toBe('Main');
  });

  it('runs a clicked slice and gives the keyboard back for a panel that needs none', async () => {
    const { run, focusGame } = setup();
    await screen.findByTestId('wheel-slice-4');
    await new Promise((r) => setTimeout(r, 0));
    fireEvent.click(slice(1));
    await waitFor(() => expect(run).toHaveBeenCalledWith(0));
    await waitFor(() => expect(focusGame).toHaveBeenCalledOnce());
  });

  it('keeps the keyboard for a transient panel and for pages and links', async () => {
    const { run, focusGame } = setup({
      run: (i) => ({ ok: true, kind: i === 1 ? 'panel' : i === 2 ? 'url' : 'page' }),
    });
    await screen.findByTestId('wheel-slice-4');
    fireEvent.click(slice(2));
    await waitFor(() => expect(run).toHaveBeenCalledWith(1));
    fireEvent.click(slice(3));
    await waitFor(() => expect(run).toHaveBeenCalledWith(2));
    fireEvent.click(slice(4));
    await waitFor(() => expect(run).toHaveBeenCalledWith(3));
    expect(focusGame).not.toHaveBeenCalled();
  });

  it('picks a slice with number keys 1 to 8 and ignores other keys', async () => {
    const { run } = setup();
    await screen.findByTestId('wheel-slice-4');
    const panel = screen.getByTestId('wheel-panel');
    fireEvent.keyDown(panel, { key: '3' });
    await waitFor(() => expect(run).toHaveBeenCalledWith(2));
    run.mockClear();
    fireEvent.keyDown(panel, { key: '5' });
    fireEvent.keyDown(panel, { key: '9' });
    fireEvent.keyDown(panel, { key: '1', ctrlKey: true });
    fireEvent.keyDown(panel, { key: '2', repeat: true });
    fireEvent.keyDown(panel, { key: 'a' });
    await new Promise((r) => setTimeout(r, 10));
    expect(run).not.toHaveBeenCalled();
  });

  it('says why nothing opened and stays open', async () => {
    const { close } = setup({ run: () => ({ ok: false, reason: 'no-panel' }) });
    await screen.findByTestId('wheel-slice-1');
    fireEvent.click(slice(1));
    await waitFor(() => expect(hub()).toBe('That tool is off'));
    expect(close).not.toHaveBeenCalled();
  });

  it('closes from the X in the middle', async () => {
    const { close } = setup();
    fireEvent.click(await screen.findByTestId('wheel-close'));
    expect(close).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  });

  it('hides slice labels in icon mode and keeps their space', async () => {
    setup({ iconsOnly: true });
    const label = await screen.findByText('Wiki');
    await waitFor(() => expect(getComputedStyle(label).visibility).toBe('hidden'));
    fireEvent.mouseEnter(slice(3));
    expect(hub()).toBe('Wiki');
  });
});
