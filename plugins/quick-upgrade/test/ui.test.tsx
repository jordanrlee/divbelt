// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { choices, defaultProfiles, statCatalog } from '../src/shared/profiles';
import type { LastSearch, Profile, Session, UpgradeQuery } from '../src/shared/types';
import { QuickUpgradePage } from '../src/ui/QuickUpgradePage';
import { UpgradePanel } from '../src/ui/UpgradePanel';

const query: UpgradeQuery = {
  choice: 'auto',
  profileName: 'Defence and tank',
  reason: 'Picked from the item type and its mods',
  stats: [
    { ids: ['explicit.stat_3299347043'], label: '+# to maximum Life', weight: 0.25, value: 122 },
    { ids: ['explicit.stat_3372524247'], label: '+#% to Fire Resistance', weight: 0.45, value: null },
  ],
  dropped: 0,
  currentSum: 30.5,
  minimum: 32.1,
  minPercent: 105,
  maxLevel: 87,
  league: 'Standard',
  body: {},
};

const session = (over: Partial<Session> = {}): Session => ({
  id: 3,
  state: 'ready',
  error: null,
  item: {
    name: 'Tempest Cloak',
    baseType: "Falconer's Jacket",
    rarity: 'rare',
    category: 'armour.chest',
    categoryLabel: 'Body armour',
    levelReq: 75,
  },
  choice: 'auto',
  query,
  queryError: null,
  openError: null,
  result: null,
  ...over,
});

const panelProps = {
  pluginId: 'quick-upgrade',
  panelId: 'picker',
  props: null,
  openCount: 1,
  focusGame: vi.fn(),
};

describe('UpgradePanel', () => {
  it('shows the item, the choices and the search summary before opening it', async () => {
    const search = vi.fn(() =>
      session({
        state: 'done',
        result: { url: 'https://www.pathofexile.com/trade2/search/poe2/Standard?q=x' },
      }),
    );
    const choose = vi.fn();
    installFakeBridge(
      {},
      { session: () => session(), choices: () => choices(defaultProfiles()), search, choose },
    );
    renderWithTheme(<UpgradePanel {...panelProps} close={vi.fn()} />);
    expect(await screen.findByText('Tempest Cloak')).toBeTruthy();
    expect(screen.getByText('Body armour, requires level 75')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Auto' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Auto' }).getAttribute('aria-pressed')).toBe('true');
    const stats = screen.getByTestId('upgrade-stats');
    expect(within(stats).getByText('+# to maximum Life')).toBeTruthy();
    expect(within(stats).getByText('0.25')).toBeTruthy();
    expect(within(stats).getByText('122')).toBeTruthy();
    expect(screen.getByText('Your item scores 30.5. Results need at least 32.1 (105%).')).toBeTruthy();
    expect(screen.getByText('Body armour, not unique, level requirement up to 87')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Caster' }));
    await waitFor(() => expect(choose).toHaveBeenCalledWith('caster'));
    fireEvent.click(screen.getByTestId('upgrade-search'));
    await waitFor(() => expect(search).toHaveBeenCalledWith(3));
  });

  it('shows the result and reopens it without a new search', async () => {
    const open = vi.fn();
    const url = 'https://www.pathofexile.com/trade2/search/poe2/Standard/Q1';
    const bridge = installFakeBridge({}, { session: () => session(), choices: () => [], open });
    renderWithTheme(<UpgradePanel {...panelProps} close={vi.fn()} />);
    await screen.findByText('Tempest Cloak');
    act(() => bridge.emitPlugin('quick-upgrade', 'session', session({ state: 'done', result: { url } })));
    expect(await screen.findByText('Opened the search on the trade site.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('upgrade-open'));
    await waitFor(() => expect(open).toHaveBeenCalledWith(url));
  });

  it('shows browser errors, missing items and closes with X', async () => {
    const close = vi.fn();
    const bridge = installFakeBridge(
      {},
      { session: () => session({ openError: 'The browser could not be opened.' }), choices: () => [] },
    );
    renderWithTheme(<UpgradePanel {...panelProps} close={close} />);
    expect(await screen.findByText('The browser could not be opened.')).toBeTruthy();
    act(() =>
      bridge.emitPlugin(
        'quick-upgrade',
        'session',
        session({ id: 4, state: 'error', item: null, error: 'No item' }),
      ),
    );
    expect(await screen.findByText('No item')).toBeTruthy();
    fireEvent.click(screen.getByTestId('upgrade-close'));
    expect(close).toHaveBeenCalled();
  });
});

describe('QuickUpgradePage', () => {
  const last: LastSearch = {
    at: Date.UTC(2026, 11, 1, 12),
    item: session().item!,
    query,
    url: 'https://www.pathofexile.com/trade2/search/poe2/Standard?q=x',
  };

  it('edits weights, adds and removes stats, and reopens the last search', async () => {
    const profiles = defaultProfiles();
    const save = vi.fn((p: Profile) => [p]);
    const open = vi.fn();
    const reset = vi.fn();
    installFakeBridge(
      {},
      {
        profiles: () => ({ profiles, catalog: statCatalog() }),
        last: () => last,
        'save-profile': save,
        'reset-profile': reset,
        build: () => 'Hexa, Blood Mage, level 90',
        open,
      },
    );
    renderWithTheme(<QuickUpgradePage pluginId="quick-upgrade" pageId="quick-upgrade" />);
    expect(
      await screen.findByText(
        'Weighted trade searches that find upgrades for the hovered item. Active build: Hexa, Blood Mage, level 90.',
      ),
    ).toBeTruthy();
    const weight = await screen.findByLabelText('Weight for +# to maximum Life');
    fireEvent.change(weight, { target: { value: '2.5' } });
    fireEvent.blur(weight);
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    const saved = save.mock.calls[0]![0];
    expect(saved.stats.find((s) => s.label === '+# to maximum Life')!.weight).toBe(2.5);

    fireEvent.click(screen.getByRole('button', { name: 'Remove +# to maximum Life' }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls[1]![0].stats.some((s) => s.label === '+# to maximum Life')).toBe(false);

    fireEvent.click(screen.getByTestId('profile-reset'));
    await waitFor(() => expect(reset).toHaveBeenCalledWith('balanced'));

    const lastCard = screen.getByTestId('last-card');
    expect(within(lastCard).getByText('Tempest Cloak')).toBeTruthy();
    expect(within(lastCard).getByText('Opened on Standard')).toBeTruthy();
    fireEvent.click(screen.getByTestId('last-open'));
    await waitFor(() => expect(open).toHaveBeenCalledWith(last.url));
  });

  it('shows a placeholder in the add-stat picker and adds a stat only once one is picked', async () => {
    const save = vi.fn((p: Profile) => [p]);
    const custom: Profile = { ...defaultProfiles()[0]!, id: 'mine', name: 'Mine', builtin: false, stats: [] };
    installFakeBridge(
      {},
      {
        profiles: () => ({ profiles: [custom], catalog: statCatalog() }),
        last: () => null,
        'save-profile': save,
      },
    );
    renderWithTheme(<QuickUpgradePage pluginId="quick-upgrade" pageId="quick-upgrade" />);
    expect((await screen.findByTestId('stat-pick-placeholder')).textContent).toBe('Pick a stat to add');
    const add = screen.getByTestId('stat-add');
    expect(add.hasAttribute('disabled')).toBe(true);
    const combo = screen.getByTestId('stat-pick').parentElement!.querySelector('[role="combobox"]')!;
    fireEvent.mouseDown(combo);
    fireEvent.click(await screen.findByRole('option', { name: '+# to maximum Life' }));
    await waitFor(() => expect(screen.queryByTestId('stat-pick-placeholder')).toBeNull());
    expect(add.hasAttribute('disabled')).toBe(false);
    fireEvent.click(add);
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(save.mock.calls[0]![0].stats.map((s) => s.label)).toEqual(['+# to maximum Life']);
  });

  it('says when a profile already has every known stat', async () => {
    const catalog = statCatalog().slice(0, 2);
    const full: Profile = { ...defaultProfiles()[0]!, stats: catalog };
    installFakeBridge({}, { profiles: () => ({ profiles: [full], catalog }), last: () => null });
    renderWithTheme(<QuickUpgradePage pluginId="quick-upgrade" pageId="quick-upgrade" />);
    expect((await screen.findByTestId('stat-pick-placeholder')).textContent).toBe(
      'Every known stat is in this profile',
    );
    expect(screen.getByTestId('stat-add').hasAttribute('disabled')).toBe(true);
  });

  it('renames a profile and says when there is no search yet', async () => {
    const save = vi.fn();
    installFakeBridge(
      {},
      {
        profiles: () => ({ profiles: defaultProfiles(), catalog: [] }),
        last: () => null,
        'save-profile': save,
      },
    );
    renderWithTheme(<QuickUpgradePage pluginId="quick-upgrade" pageId="quick-upgrade" />);
    expect(await screen.findByText('No search yet.')).toBeTruthy();
    const name = await screen.findByTestId('profile-name');
    fireEvent.change(name, { target: { value: 'Tanky' } });
    fireEvent.keyDown(name, { key: 'Enter' });
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ id: 'balanced', name: 'Tanky' })),
    );
  });
});
