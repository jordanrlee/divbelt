// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { Draft, TradeLink } from '../src/shared/types';
import { FavoritesPanel } from '../src/ui/FavoritesPanel';
import { SavePanel } from '../src/ui/SavePanel';

const URL_Q = 'https://www.pathofexile.com/trade2/search/poe2/Runes%20of%20Aldur/Q1';

const draft = (over: Partial<Draft> = {}): Draft => ({
  id: 1,
  state: 'ready',
  error: null,
  item: { name: 'Tempest Cloak', baseType: "Falconer's Jacket", rarity: 'rare' },
  league: 'Runes of Aldur',
  name: "Falconer's Jacket",
  spec: {
    name: null,
    type: "Falconer's Jacket",
    rarity: 'nonunique',
    corrupted: null,
    itemLevelMin: null,
    onlineOnly: true,
    stats: [
      { id: 'explicit.stat_1', text: '+122 to maximum Life', enabled: true, min: 109, max: null, value: 122 },
      {
        id: 'explicit.stat_2',
        text: '+38% to Fire Resistance',
        enabled: true,
        min: 34,
        max: null,
        value: 38,
      },
    ],
  },
  linkId: null,
  url: null,
  ...over,
});

const panel = (panelId: string) => ({
  pluginId: 'trade-links',
  panelId,
  props: null,
  openCount: 1,
  focusGame: vi.fn(),
});

describe('SavePanel', () => {
  it('saves with the edited name and stats', async () => {
    const save = vi.fn();
    installFakeBridge({}, { draft: () => draft(), 'save-draft': save });
    renderWithTheme(<SavePanel {...panel('saved')} close={vi.fn()} />);
    expect(await screen.findByText('Tempest Cloak')).toBeTruthy();
    expect(screen.getByTestId('tl-save-open').style.visibility).toBe('hidden');
    fireEvent.change(screen.getByTestId('tl-save-name'), { target: { value: 'Life jacket' } });
    fireEvent.click(screen.getByRole('checkbox', { name: '+38% to Fire Resistance' }));
    fireEvent.change(screen.getByLabelText('Minimum for +122 to maximum Life'), { target: { value: '100' } });
    fireEvent.click(screen.getByTestId('tl-save'));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    const [name, spec] = save.mock.calls[0]!;
    expect(name).toBe('Life jacket');
    expect(spec.stats.map((s: { enabled: boolean; min: number }) => [s.enabled, s.min])).toEqual([
      [true, 100],
      [false, 34],
    ]);
  });

  it('confirms the saved link, renames it and opens it', async () => {
    const rename = vi.fn();
    const open = vi.fn(() => ({ ok: true, value: null }));
    const bridge = installFakeBridge({}, { draft: () => draft(), 'rename-draft': rename, 'open-link': open });
    renderWithTheme(<SavePanel {...panel('saved')} close={vi.fn()} />);
    await screen.findByText('Tempest Cloak');
    act(() =>
      bridge.emitPlugin(
        'trade-links',
        'draft',
        draft({ state: 'saved', name: 'Life jacket', linkId: 7, url: URL_Q }),
      ),
    );
    expect(await screen.findByText('Saved to Trade links.')).toBeTruthy();
    expect((screen.getByTestId('tl-save') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('tl-save').textContent).toBe('Save changes');
    expect(screen.getByTestId('tl-save-open').style.visibility).toBe('visible');

    fireEvent.change(screen.getByTestId('tl-save-name'), { target: { value: 'Best jacket' } });
    fireEvent.keyDown(screen.getByTestId('tl-save-name'), { key: 'Enter' });
    await waitFor(() => expect(rename).toHaveBeenCalledWith('Best jacket'));
    fireEvent.click(screen.getByTestId('tl-save-open'));
    await waitFor(() => expect(open).toHaveBeenCalledWith(7));
  });

  it('shows why there is nothing to save', async () => {
    installFakeBridge(
      {},
      {
        draft: () =>
          draft({
            state: 'error',
            error: 'No item under the cursor. Hover an item, then press the hotkey.',
            item: null,
            spec: null,
          }),
      },
    );
    renderWithTheme(<SavePanel {...panel('saved')} close={vi.fn()} />);
    expect(await screen.findByText(/No item under the cursor/)).toBeTruthy();
    expect(screen.queryByTestId('tl-save')).toBeNull();
  });

  it('closes with its X', async () => {
    installFakeBridge({}, { draft: () => draft() });
    const close = vi.fn();
    renderWithTheme(<SavePanel {...panel('saved')} close={close} />);
    fireEvent.click(await screen.findByTestId('tl-save-close'));
    expect(close).toHaveBeenCalledOnce();
  });
});

const link = (id: number, name: string, over: Partial<TradeLink> = {}): TradeLink => ({
  id,
  name,
  url: URL_Q,
  spec: null,
  folderId: null,
  favorite: true,
  createdAt: 0,
  usedAt: null,
  ...over,
});

describe('FavoritesPanel', () => {
  it('lists favorites and opens one, then closes', async () => {
    const open = vi.fn(() => ({ ok: true, value: null }));
    installFakeBridge(
      {},
      { favorites: () => [link(1, 'Waystones'), link(2, 'Life jackets')], 'open-link': open },
    );
    const close = vi.fn();
    renderWithTheme(<FavoritesPanel {...panel('favorites')} close={close} />);
    expect(await screen.findByText('Waystones')).toBeTruthy();
    expect(screen.getAllByText('Runes of Aldur')).toHaveLength(2);
    fireEvent.click(screen.getByText('Life jackets'));
    await waitFor(() => expect(open).toHaveBeenCalledWith(2));
    expect(close).toHaveBeenCalledOnce();
  });

  it('shows an open error and stays open', async () => {
    installFakeBridge(
      {},
      {
        favorites: () => [link(1, 'Gone')],
        'open-link': () => ({ ok: false, error: 'That link no longer exists.' }),
      },
    );
    const close = vi.fn();
    renderWithTheme(<FavoritesPanel {...panel('favorites')} close={close} />);
    fireEvent.click(await screen.findByText('Gone'));
    expect(await screen.findByText('That link no longer exists.')).toBeTruthy();
    expect(close).not.toHaveBeenCalled();
  });

  it('explains how to add favorites and reloads on changes', async () => {
    let favs: TradeLink[] = [];
    const bridge = installFakeBridge({}, { favorites: () => favs });
    renderWithTheme(<FavoritesPanel {...panel('favorites')} close={vi.fn()} />);
    expect(await screen.findByText(/Star a link/)).toBeTruthy();
    favs = [link(3, 'Rings')];
    act(() => bridge.emitPlugin('trade-links', 'changed', null));
    expect(await screen.findByText('Rings')).toBeTruthy();
  });
});
