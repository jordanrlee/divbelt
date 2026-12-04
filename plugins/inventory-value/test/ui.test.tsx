// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type {
  BuildGearView,
  GearRow,
  ScanItem,
  ScanView,
  Snapshot,
  SnapshotSummary,
  StashView,
} from '../src/shared/types';
import { niceMax } from '../src/ui/HistoryChart';
import { InventoryPage } from '../src/ui/InventoryPage';
import { InventoryPanel } from '../src/ui/InventoryPanel';

const item = (over: Partial<ScanItem> = {}): ScanItem => ({
  id: 'a',
  key: 'a',
  name: null,
  baseType: 'Divine Orb',
  rarity: 'currency',
  kind: 'currency',
  corrupted: false,
  count: 3,
  unit: 1,
  addedAt: 0,
  ...over,
});

const ITEMS = [
  item(),
  item({ id: 'b', name: 'Crown of Thorns', baseType: 'Crude Helm', rarity: 'unique', count: 1, unit: 0.4 }),
  item({ id: 'c', name: 'Doom Veil', baseType: 'Sapphire Ring', rarity: 'rare', count: 1, unit: null }),
];

const view = (over: Partial<ScanView> = {}): ScanView => ({
  items: ITEMS,
  total: 3.4,
  count: 5,
  unpriced: 1,
  league: 'Test League',
  unit: 'auto',
  rates: { exalted: 400, chaos: 20 },
  prices: { fetchedAt: Date.now() - 5 * 60_000, stale: false, error: null },
  last: null,
  ...over,
});

const snap = (id: string, takenAt: number, total: number): SnapshotSummary => ({
  id,
  takenAt,
  league: 'Test League',
  total,
  rows: 2,
  count: 4,
  unpriced: 0,
  rates: { exalted: 400, chaos: 20 },
});

const SNAPS = [snap('s2', 2_000_000, 5), snap('s1', 1_000_000, 3)];

const methods = (over: Record<string, (...a: never[]) => unknown> = {}) => ({
  state: () => view(),
  snapshots: () => SNAPS,
  leagues: () => ['Test League'],
  snapshot: (id: string): Snapshot => ({ ...SNAPS.find((s) => s.id === id)!, items: [ITEMS[0]!] }),
  stash: (): StashView => ({
    available: false,
    signedIn: false,
    account: null,
    league: 'Test League',
    tabs: [],
    error: null,
  }),
  'build-gear': (): BuildGearView => ({ build: null, rows: [], total: 0, priced: 0, inScan: false }),
  ...over,
});

const panelProps = {
  pluginId: 'inventory-value',
  panelId: 'panel',
  props: null,
  openCount: 1,
  focusGame: vi.fn(),
};

describe('InventoryPanel', () => {
  it('shows the total, the summary and the last items in fixed rows', async () => {
    installFakeBridge({ 'settings:get': () => ({ panelItems: 2 }) }, methods());
    renderWithTheme(<InventoryPanel {...panelProps} close={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('inventory-total').textContent).toBe('3.4div'));
    expect(screen.getByTestId('inventory-summary').textContent).toBe('5 items, 1 without a price');
    await waitFor(() => expect(screen.getByTestId('inventory-recent').children).toHaveLength(2));
    const first = screen.getByTestId('inventory-recent-a');
    expect(within(first).getByText('x3')).toBeTruthy();
    expect(within(first).getByText('Divine Orb')).toBeTruthy();
    expect(screen.getByTestId('inventory-status').textContent).toBe(
      'Test League, prices from poe.ninja 5 min ago',
    );
    expect(screen.getByRole('img', { name: 'price trend' })).toBeTruthy();
  });

  it('shows the last add message and closes from the X', async () => {
    installFakeBridge(
      {},
      methods({
        state: () => view({ last: { at: Date.now(), ok: false, message: 'No item under the cursor.' } }),
      }),
    );
    const close = vi.fn();
    renderWithTheme(<InventoryPanel {...panelProps} close={close} />);
    expect(await screen.findByText('No item under the cursor.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('inventory-close'));
    expect(close).toHaveBeenCalledOnce();
  });

  it('shows a hint when the scan is empty', async () => {
    installFakeBridge({}, methods({ state: () => view({ items: [], total: 0, count: 0, unpriced: 0 }) }));
    renderWithTheme(<InventoryPanel {...panelProps} close={vi.fn()} />);
    expect(await screen.findByText('Hover an item and press the add hotkey.')).toBeTruthy();
  });
});

describe('InventoryPage', () => {
  it('lists the scan with counts, prices and unpriced rows', async () => {
    installFakeBridge({}, methods());
    renderWithTheme(<InventoryPage pluginId="inventory-value" pageId="inventory" />);
    expect(await screen.findByText('Test League, prices from poe.ninja 5 min ago')).toBeTruthy();
    const unique = await screen.findByTestId('inventory-row-b');
    expect(within(unique).getAllByText('160').length).toBe(2);
    expect(within(screen.getByTestId('inventory-row-c')).getAllByText('No price')).toHaveLength(2);
    expect(screen.getByTestId('inventory-page-total').textContent).toBe('3.4div');
  });

  it('edits counts, removes rows, adds pasted text and saves a snapshot', async () => {
    const setCount = vi.fn();
    const remove = vi.fn();
    const addText = vi.fn(() => ({ at: 0, ok: true, message: 'Added 1 item.' }));
    const save = vi.fn(() => snap('s3', 3, 1));
    installFakeBridge(
      {},
      methods({ 'set-count': setCount, remove, 'add-text': addText, 'save-snapshot': save }),
    );
    renderWithTheme(<InventoryPage pluginId="inventory-value" pageId="inventory" />);
    const count = await screen.findByRole('textbox', { name: 'Count of Divine Orb' });
    fireEvent.change(count, { target: { value: '12' } });
    fireEvent.keyDown(count, { key: 'Enter' });
    await waitFor(() => expect(setCount).toHaveBeenCalledWith('a', 12));
    fireEvent.click(screen.getByTestId('inventory-remove-b'));
    await waitFor(() => expect(remove).toHaveBeenCalledWith('b'));
    fireEvent.change(screen.getByTestId('inventory-paste'), { target: { value: 'Item Class: Rings' } });
    fireEvent.click(screen.getByTestId('inventory-add-text'));
    await waitFor(() => expect(addText).toHaveBeenCalledWith('Item Class: Rings'));
    fireEvent.click(screen.getByTestId('inventory-save'));
    expect(await screen.findByText('Saved a snapshot of 2 rows.')).toBeTruthy();
  });

  it('filters the scan and a snapshot by item name and base', async () => {
    installFakeBridge(
      {},
      methods({ snapshot: (id: string) => ({ ...SNAPS.find((s) => s.id === id)!, items: ITEMS }) }),
    );
    renderWithTheme(<InventoryPage pluginId="inventory-value" pageId="inventory" />);
    await screen.findByTestId('inventory-row-a');
    const scan = screen.getByTestId('inventory-scan');
    fireEvent.change(screen.getByTestId('inventory-search'), { target: { value: 'helm crown' } });
    expect(within(scan).getByTestId('inventory-row-b')).toBeTruthy();
    expect(within(scan).queryByTestId('inventory-row-a')).toBeNull();
    expect(within(scan).queryByTestId('inventory-row-c')).toBeNull();
    fireEvent.change(screen.getByTestId('inventory-search'), { target: { value: 'helm ring' } });
    expect(within(scan).getByText('Nothing matches the search.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('inventory-search-clear'));
    expect(within(scan).getAllByTestId(/^inventory-row-/)).toHaveLength(3);

    fireEvent.click(screen.getByTestId('inventory-snap-s1'));
    const items = await screen.findByTestId('inventory-snapshot-items');
    await waitFor(() => expect(within(items).getAllByTestId(/^inventory-row-/)).toHaveLength(3));
    fireEvent.change(screen.getByTestId('inventory-snap-search'), { target: { value: 'sapphire' } });
    expect(within(items).getAllByTestId(/^inventory-row-/)).toHaveLength(1);
    expect(within(items).getByText('Doom Veil')).toBeTruthy();
    fireEvent.change(screen.getByTestId('inventory-snap-search'), { target: { value: 'nothing here' } });
    expect(within(items).getByText('Nothing matches the search.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('inventory-snap-search-clear'));
    expect(within(items).getAllByTestId(/^inventory-row-/)).toHaveLength(3);
  });

  it('asks before clearing the scan', async () => {
    const clear = vi.fn();
    installFakeBridge({}, methods({ clear }));
    renderWithTheme(<InventoryPage pluginId="inventory-value" pageId="inventory" />);
    await screen.findByTestId('inventory-row-a');
    fireEvent.click(screen.getByTestId('inventory-clear'));
    fireEvent.click(await screen.findByTestId('inventory-confirm'));
    await waitFor(() => expect(clear).toHaveBeenCalledOnce());
  });

  it('draws the history and shows the picked snapshot', async () => {
    const del = vi.fn(() => true);
    installFakeBridge({}, methods({ 'delete-snapshot': del }));
    renderWithTheme(<InventoryPage pluginId="inventory-value" pageId="inventory" />);
    const chart = await screen.findByTestId('inventory-chart');
    expect(chart.querySelectorAll('circle')).toHaveLength(2);
    expect(chart.querySelector('path')).toBeTruthy();
    fireEvent.mouseMove(chart.querySelector('svg')!, { clientX: 1000 });
    expect(screen.getByTestId('inventory-chart-tip').textContent).toContain('5 divine');
    fireEvent.click(screen.getByTestId('inventory-snap-s1'));
    await waitFor(() =>
      expect(screen.getByTestId('inventory-snapshot-items').textContent).toContain('Divine Orb'),
    );
    fireEvent.click(screen.getByTestId('inventory-snap-delete'));
    fireEvent.click(await screen.findByTestId('inventory-confirm'));
    await waitFor(() => expect(del).toHaveBeenCalledWith('s1'));
  });

  it('shows empty states and the offline message', async () => {
    installFakeBridge(
      {},
      methods({
        state: () =>
          view({
            items: [],
            total: 0,
            count: 0,
            unpriced: 0,
            prices: { fetchedAt: null, stale: true, error: 'x' },
          }),
        snapshots: () => [],
      }),
    );
    renderWithTheme(<InventoryPage pluginId="inventory-value" pageId="inventory" />);
    expect(await screen.findByText(/You are offline or poe.ninja is down/)).toBeTruthy();
    expect(await screen.findByText(/The scan is empty/)).toBeTruthy();
    expect(await screen.findByText(/No snapshots for this league yet/)).toBeTruthy();
    expect((screen.getByTestId('inventory-save') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('stash tabs card', () => {
  it('says sign-in is off when the app has no client id', async () => {
    installFakeBridge({}, methods());
    renderWithTheme(<InventoryPage pluginId="inventory-value" pageId="inventory" />);
    expect(await screen.findByText('Path of Exile account sign-in is not set up in this build')).toBeTruthy();
    expect(screen.queryByTestId('inventory-stash-sign-in')).toBeNull();
  });

  it('adds the picked tabs', async () => {
    const add = vi.fn((_ids: string[]) => ({ at: 1, ok: true, message: 'Added 3 items from 1 tab.' }));
    installFakeBridge(
      {},
      methods({
        stash: (): StashView => ({
          available: true,
          signedIn: true,
          account: 'Tester#1234',
          league: 'Test League',
          tabs: [{ id: 't1', parent: null, name: 'Currency', type: 'CurrencyStash' }],
          error: null,
        }),
        'add-stash-tabs': add as never,
      }),
    );
    renderWithTheme(<InventoryPage pluginId="inventory-value" pageId="inventory" />);
    expect(await screen.findByText('Signed in as Tester#1234, Test League')).toBeTruthy();
    fireEvent.click(await screen.findByTestId('inventory-stash-tab-t1'));
    fireEvent.click(screen.getByTestId('inventory-stash-add'));
    await waitFor(() => expect(add).toHaveBeenCalledWith(['t1']));
  });
});

describe('niceMax', () => {
  it('rounds the axis top up to 1, 2 or 5 times a power of ten', () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(3.4)).toBe(5);
    expect(niceMax(120)).toBe(200);
    expect(niceMax(0.07)).toBeCloseTo(0.1);
  });
});

describe('build gear card', () => {
  const row = (over: Partial<GearRow>): GearRow => ({
    id: 'helmet',
    label: 'Helmet',
    name: 'Crown of Thorns',
    baseType: 'Crude Helm',
    rarity: 'unique',
    kind: 'armour',
    corrupted: false,
    count: 1,
    unit: 0.4,
    note: null,
    ...over,
  });

  it('says no build is active and opens Build import', async () => {
    const open = vi.fn();
    installFakeBridge({}, methods({ 'open-build-import': open }));
    renderWithTheme(<InventoryPage pluginId="inventory-value" pageId="inventory" />);
    const card = await screen.findByTestId('inventory-gear');
    expect(
      await within(card).findByText(
        'No build is active. Import one to value its worn items, jewels and runes.',
      ),
    ).toBeTruthy();
    expect((within(card).getByTestId('inventory-gear-add') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(card).getByTestId('inventory-gear-import'));
    await waitFor(() => expect(open).toHaveBeenCalled());
  });

  it('lists the gear with prices and adds it to the scan', async () => {
    const add = vi.fn(() => ({ at: 1, ok: true, message: 'Added 2 rows of build gear.' }));
    const gear: BuildGearView = {
      build: { title: 'Gearchar, Titan (Warrior), level 90', source: 'Path of Building', league: null },
      rows: [
        row({}),
        row({
          id: 'body',
          label: 'Body armour',
          name: 'Doom Shell',
          baseType: 'Plate Vest',
          rarity: 'rare',
          unit: null,
          note: 'Rare and magic items have no market price',
        }),
      ],
      total: 0.4,
      priced: 1,
      inScan: false,
    };
    installFakeBridge({}, methods({ 'build-gear': () => gear, 'add-build-gear': add }));
    renderWithTheme(<InventoryPage pluginId="inventory-value" pageId="inventory" />);
    const card = await screen.findByTestId('inventory-gear');
    expect(
      await within(card).findByText('Gearchar, Titan (Warrior), level 90, from Path of Building'),
    ).toBeTruthy();
    const rows = within(card).getAllByTestId('inventory-gear-row');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain('Crown of Thorns, Crude Helm');
    expect(rows[1]!.textContent).toContain('No price');
    expect(within(card).getByText('1 row priced, 1 without a price')).toBeTruthy();
    fireEvent.click(within(card).getByTestId('inventory-gear-add'));
    await waitFor(() => expect(add).toHaveBeenCalled());
  });
});
