// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { CompareResult, SavedWorn, StatRow } from '../src/shared/types';
import { ComparePanel } from '../src/ui/ComparePanel';
import { WornPage } from '../src/ui/WornPage';

const row = (over: Partial<StatRow>): StatRow => ({
  key: over.text ?? 'k',
  section: 'mods',
  text: '# to maximum Life',
  hovered: [93],
  worn: [172],
  diff: -79,
  better: false,
  signed: true,
  decimals: 0,
  unit: '',
  ...over,
});

const result = (over: Partial<CompareResult> = {}): CompareResult => ({
  id: 1,
  state: 'done',
  message: null,
  hovered: { name: 'Havoc Grip', baseType: 'Vaal Gloves', rarity: 'rare' },
  itemClass: 'Rings',
  base: 'build',
  baseLabel: 'Blood Mage, level 95',
  hint: null,
  preferred: 1,
  slots: [
    {
      slot: 'ring1',
      label: 'Left ring',
      worn: null,
      hint: 'The build has nothing in the left ring slot.',
      rows: [],
    },
    {
      slot: 'ring2',
      label: 'Right ring',
      worn: { name: 'Doom Whorl', baseType: 'Sapphire Ring', rarity: 'rare' },
      hint: null,
      rows: [
        row({
          key: 'es',
          section: 'defences',
          text: 'Energy shield',
          hovered: [70],
          worn: null,
          diff: 70,
          better: true,
          signed: false,
        }),
        row({}),
        row({
          key: 'res',
          text: '#% to Lightning Resistance',
          hovered: [39],
          worn: [39],
          diff: 0,
          better: null,
        }),
        row({
          key: 'lvl',
          section: 'requirements',
          text: 'Level',
          hovered: [40],
          worn: [64],
          diff: -24,
          better: true,
          signed: false,
        }),
      ],
    },
  ],
  ...over,
});

const props = { pluginId: 'compare-item', panelId: 'compare', props: null, openCount: 1, focusGame: vi.fn() };

describe('ComparePanel', () => {
  it('shows the hovered item, the preferred slot, the worn item and colored rows by section', async () => {
    installFakeBridge({}, { current: () => result() });
    renderWithTheme(<ComparePanel {...props} close={vi.fn()} />);
    expect(await screen.findByText('Havoc Grip')).toBeTruthy();
    expect(
      within(screen.getByTestId('compare-base')).getByText('Compared with Blood Mage, level 95'),
    ).toBeTruthy();
    const slots = screen.getAllByTestId('compare-slot');
    expect(slots.map((s) => s.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(within(screen.getByTestId('compare-worn')).getByText('Doom Whorl, Sapphire Ring')).toBeTruthy();
    const rows = screen.getAllByTestId('compare-row');
    expect(rows).toHaveLength(4);
    expect(within(screen.getByTestId('compare-section-defences')).getByText('Energy shield')).toBeTruthy();
    const life = rows.find((r) => r.textContent?.includes('maximum Life'))!;
    expect(within(life).getByTestId('compare-hovered-value').textContent).toBe('+93');
    expect(within(life).getByTestId('compare-worn-value').textContent).toBe('+172');
    expect(within(life).getByTestId('compare-diff').textContent).toBe('-79');
    expect(life.getAttribute('data-better')).toBe('false');
    // defences, requirements, then stats
    expect(rows.map((r) => r.getAttribute('data-better'))).toEqual(['true', 'true', 'false', 'same']);
  });

  it('switches slots and shows what to do next for an empty slot', async () => {
    installFakeBridge({}, { current: () => result() });
    renderWithTheme(<ComparePanel {...props} close={vi.fn()} />);
    await screen.findByText('Havoc Grip');
    fireEvent.click(screen.getAllByTestId('compare-slot')[0]!);
    expect(screen.getAllByTestId('compare-slot')[0]!.getAttribute('aria-pressed')).toBe('true');
    expect(
      within(screen.getByTestId('compare-hint')).getByText('The build has nothing in the left ring slot.'),
    ).toBeTruthy();
    expect(screen.getByText('Nothing to compare.')).toBeTruthy();
  });

  it('hides the sections the settings turn off', async () => {
    installFakeBridge(
      { 'settings:get': () => ({ showDefences: false, showRequirements: false }) },
      { current: () => result() },
    );
    renderWithTheme(<ComparePanel {...props} close={vi.fn()} />);
    await screen.findByText('Havoc Grip');
    await waitFor(() => expect(screen.queryByTestId('compare-section-defences')).toBeNull());
    expect(screen.queryByTestId('compare-section-requirements')).toBeNull();
    expect(screen.getAllByTestId('compare-row')).toHaveLength(2);
  });

  it('shows errors and save notices pushed by the main side, and closes with the X', async () => {
    const close = vi.fn();
    const bridge = installFakeBridge({}, { current: () => null });
    renderWithTheme(<ComparePanel {...props} close={close} />);
    expect(await screen.findByText('Hover an item in the game and press the hotkey.')).toBeTruthy();
    act(() =>
      bridge.emitPlugin(
        'compare-item',
        'result',
        result({ id: 2, state: 'error', message: 'No item under the cursor.', hovered: null }),
      ),
    );
    expect(await screen.findByText('No item under the cursor.')).toBeTruthy();
    expect(screen.getByTestId('compare-message').getAttribute('data-state')).toBe('error');
    act(() =>
      bridge.emitPlugin(
        'compare-item',
        'result',
        result({ id: 3, state: 'saved', message: 'Saved as your worn gloves.' }),
      ),
    );
    expect(await screen.findByText('Saved as your worn gloves.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('compare-close'));
    expect(close).toHaveBeenCalledOnce();
  });

  it('shows the hint when there is nothing to compare with', async () => {
    installFakeBridge(
      {},
      {
        current: () =>
          result({
            base: 'saved',
            baseLabel: 'Saved worn items',
            hint: 'Import a build in Path of Building or Build import, or save your worn items with Ctrl+Shift+E.',
            preferred: 0,
            slots: [
              {
                slot: 'gloves',
                label: 'Gloves',
                worn: null,
                hint: null,
                rows: [row({ worn: null, diff: 93, better: true })],
              },
            ],
          }),
      },
    );
    renderWithTheme(<ComparePanel {...props} close={vi.fn()} />);
    expect(await screen.findByText(/Import a build in Path of Building/)).toBeTruthy();
    expect(within(screen.getByTestId('compare-row')).getByTestId('compare-worn-value').textContent).toBe('-');
  });
});

describe('WornPage', () => {
  const saved: SavedWorn[] = [
    {
      slot: 'gloves',
      label: 'Gloves',
      item: { name: 'Havoc Grip', baseType: 'Vaal Gloves', rarity: 'rare' },
      savedAt: 0,
    },
  ];

  it('lists every slot, clears one, and clears all after a confirm', async () => {
    const clear = vi.fn();
    const clearAll = vi.fn();
    installFakeBridge(
      {},
      {
        saved: () => saved,
        hotkeys: () => ({ compare: 'Ctrl+Shift+C', save: 'Ctrl+Shift+E' }),
        'active-build': () => null,
        clear,
        'clear-all': clearAll,
      },
    );
    renderWithTheme(<WornPage pluginId="compare-item" pageId="worn" />);
    expect(await screen.findByText('Havoc Grip, Vaal Gloves')).toBeTruthy();
    expect(screen.getAllByTestId('worn-row')).toHaveLength(16);
    expect(await screen.findByText(/press Ctrl\+Shift\+E to save it/)).toBeTruthy();
    expect(screen.getByText('No build is active, so these items are the comparison base.')).toBeTruthy();
    const gloves = screen.getAllByTestId('worn-row').find((r) => r.getAttribute('data-slot') === 'gloves')!;
    fireEvent.click(within(gloves).getByTestId('worn-clear'));
    await waitFor(() => expect(clear).toHaveBeenCalledWith('gloves'));
    fireEvent.click(screen.getByTestId('worn-clear-all'));
    fireEvent.click(await screen.findByTestId('worn-confirm-clear'));
    await waitFor(() => expect(clearAll).toHaveBeenCalledOnce());
  });
});
