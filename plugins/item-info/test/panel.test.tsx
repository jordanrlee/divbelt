// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { InfoResult, ModRow, TierRow } from '../src/shared/types';
import { InfoPanel, PinnedPanel } from '../src/ui/InfoPanel';

const tier = (n: number, over: Partial<TierRow> = {}): TierRow => ({
  tier: n,
  name: `Tier name ${n}`,
  level: 90 - n * 10,
  range: `${100 - n * 10}-${109 - n * 10}`,
  current: false,
  reachable: true,
  ...over,
});

const mod = (over: Partial<ModRow> = {}): ModRow => ({
  text: '+96 to maximum Life',
  kind: 'explicit',
  affix: 'prefix',
  name: 'Healthy',
  tier: 2,
  range: '90-99',
  share: 0.67,
  tiers: [tier(1, { reachable: false }), tier(2, { current: true }), tier(3)],
  group: 1,
  ...over,
});

const result = (over: Partial<InfoResult> = {}): InfoResult => ({
  id: 1,
  state: 'done',
  error: null,
  source: 'item',
  name: 'Gale Tread',
  baseType: 'Iron Greaves',
  rarity: 'rare',
  itemClass: 'Boots',
  itemLevel: 76,
  corrupted: false,
  icon: 'data:image/png;base64,AAAA',
  base: {
    itemClass: 'Boots',
    dropLevel: 11,
    size: '2 x 2',
    requirements: 'Level 11, 17 Str',
    properties: [{ label: 'Armour', value: '57' }],
    implicits: [],
    description: null,
  },
  mods: [
    mod(),
    mod({
      text: '+31% to Fire Resistance',
      affix: 'suffix',
      name: 'of the Drake',
      tier: 3,
      range: '30-34',
      share: 0.25,
      tiers: [tier(1), tier(2), tier(3, { current: true, name: 'of the Drake' })],
      group: 2,
    }),
  ],
  pool: [],
  unique: null,
  corruption: null,
  ...over,
});

const props = { pluginId: 'item-info', panelId: 'info', props: null, openCount: 1, focusGame: vi.fn() };

describe('InfoPanel', () => {
  it('shows the name, art, base facts, mods with tags, ranges and shares', async () => {
    installFakeBridge({}, { current: () => result() });
    renderWithTheme(<InfoPanel {...props} close={vi.fn()} />);
    expect(await screen.findByText('Gale Tread')).toBeTruthy();
    expect(screen.getByTestId('info-art').getAttribute('src')).toContain('data:image');
    expect(within(screen.getByTestId('info-base')).getByText('Level 11, 17 Str')).toBeTruthy();
    const rows = screen.getAllByTestId('info-mod');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('P2')).toBeTruthy();
    expect(within(rows[0]!).getByText('90-99')).toBeTruthy();
    expect(within(rows[0]!).getByText('67%')).toBeTruthy();
    expect(within(rows[1]!).getByText('S3')).toBeTruthy();
    // a hovered item keeps the whole panel for its mods, with no tabs
    expect(screen.queryByTestId('info-tab-corruption')).toBeNull();
  });

  it('shows the tiers of the selected mod, the current tier marked', async () => {
    installFakeBridge({}, { current: () => result() });
    renderWithTheme(<InfoPanel {...props} close={vi.fn()} />);
    await screen.findByText('Gale Tread');
    expect(within(screen.getByTestId('info-tier-current')).getByText('Tier name 2')).toBeTruthy();
    fireEvent.click(screen.getAllByTestId('info-mod')[1]!);
    expect(within(screen.getByTestId('info-tier-current')).getByText('of the Drake')).toBeTruthy();
    expect(screen.getAllByTestId('info-mod')[1]!.getAttribute('aria-pressed')).toBe('true');
  });

  it('hides base facts, tiers and shares when the settings turn them off', async () => {
    installFakeBridge(
      { 'settings:get': () => ({ showBaseFacts: false, showTierTables: false, showRollShare: false }) },
      { current: () => result() },
    );
    renderWithTheme(<InfoPanel {...props} close={vi.fn()} />);
    await screen.findByText('Gale Tread');
    await waitFor(() => expect(screen.queryByTestId('info-base')).toBeNull());
    expect(screen.queryByTestId('info-tiers')).toBeNull();
    expect(screen.queryByTestId('info-share')).toBeNull();
  });

  it('pins the result and switches to newer pushed results', async () => {
    const pin = vi.fn();
    const bridge = installFakeBridge({}, { current: () => result(), pin });
    renderWithTheme(<InfoPanel {...props} close={vi.fn()} />);
    await screen.findByText('Gale Tread');
    fireEvent.click(screen.getByTestId('info-pin'));
    await waitFor(() => expect(pin).toHaveBeenCalledOnce());
    act(() =>
      bridge.emitPlugin(
        'item-info',
        'result',
        result({ id: 2, state: 'error', error: 'No item under the cursor.' }),
      ),
    );
    expect(await screen.findByText('No item under the cursor.')).toBeTruthy();
    expect((screen.getByTestId('info-pin') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('PinnedPanel', () => {
  it('shows the pinned result and unpins it', async () => {
    const unpin = vi.fn();
    const bridge = installFakeBridge({}, { pinned: () => result({ name: 'Pinned Tread' }), unpin });
    renderWithTheme(<PinnedPanel {...props} panelId="pinned" close={vi.fn()} />);
    expect(await screen.findByText('Pinned Tread')).toBeTruthy();
    fireEvent.click(screen.getByTestId('info-unpin'));
    await waitFor(() => expect(unpin).toHaveBeenCalledOnce());
    act(() => bridge.emitPlugin('item-info', 'pinned', null));
    expect(await screen.findByText('Nothing pinned')).toBeTruthy();
  });
});
