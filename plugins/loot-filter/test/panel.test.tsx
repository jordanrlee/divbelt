// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { LookupResult } from '../src/shared/types';
import { LookupPanel } from '../src/ui/LookupPanel';

const props = { pluginId: 'loot-filter', panelId: 'lookup', props: null, openCount: 1 };

const RESULT: LookupResult = {
  id: 1,
  state: 'done',
  message: null,
  name: null,
  baseType: 'Iron Ring',
  rarity: 'normal',
  rule: { label: 'Rarity <= Magic', category: 'Rings', line: 52, visibility: 'Hide' },
  style: { SetFontSize: ['38'], SetTextColor: ['10', '20', '30', '255'], PlayEffect: ['Blue', 'Temp'] },
  override: null,
};

describe('LookupPanel', () => {
  it('shows the deciding rule with its label and adds quick overrides', async () => {
    let current: LookupResult | null = RESULT;
    const bridge = installFakeBridge(
      {},
      {
        lookup: () => current,
        'quick-override': vi.fn((base: string, v: 'Show' | 'Hide' | null) => {
          current = { ...RESULT, override: v ? { baseType: base, visibility: v, style: {} } : null };
          bridge.emitPlugin('loot-filter', 'lookup', current);
        }),
        'open-editor': vi.fn(),
      },
    );
    const close = vi.fn();
    renderWithTheme(<LookupPanel {...props} close={close} focusGame={() => {}} />);
    expect(await screen.findByText('Iron Ring', { selector: 'h4' })).toBeTruthy();
    expect(screen.getByText('Rarity <= Magic')).toBeTruthy();
    expect(screen.getByText('Hide, line 52 of the managed filter')).toBeTruthy();
    const label = screen.getByTestId('loot-filter-panel-preview-label');
    expect(label.style.color).toBe('rgb(10, 20, 30)');
    expect(label.style.fontSize).toBe('22.8px');
    expect(screen.getByLabelText('Beam')).toBeTruthy();
    expect(screen.getByText('No override for this base')).toBeTruthy();

    fireEvent.click(screen.getByTestId('loot-filter-panel-show'));
    await waitFor(() => expect(screen.getByText('Override: shown')).toBeTruthy());
    expect(bridge.methods['quick-override']).toHaveBeenCalledWith('Iron Ring', 'Show');
    fireEvent.click(screen.getByTestId('loot-filter-panel-clear'));
    await waitFor(() => expect(bridge.methods['quick-override']).toHaveBeenCalledWith('Iron Ring', null));
    fireEvent.click(screen.getByRole('button', { name: 'Open the loot filter editor' }));
    expect(bridge.methods['open-editor']).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('loot-filter-panel-close'));
    expect(close).toHaveBeenCalled();
  });

  it('shows the hint before a lookup and the error of a failed one', async () => {
    let current: LookupResult | null = null;
    const bridge = installFakeBridge({}, { lookup: () => current });
    renderWithTheme(<LookupPanel {...props} close={() => {}} focusGame={() => {}} />);
    expect((await screen.findByTestId('loot-filter-panel-message')).textContent).toMatch(/Hover an item/);
    current = { ...RESULT, state: 'error', message: 'No item under the cursor.' };
    act(() => bridge.emitPlugin('loot-filter', 'lookup', current));
    await waitFor(() =>
      expect(screen.getByTestId('loot-filter-panel-message').textContent).toBe('No item under the cursor.'),
    );
  });
});
