// @vitest-environment jsdom
import type { HotkeysState, LogEntry, PluginInfo } from '@divbelt/plugin-api/ui';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LogsPage } from '../src/renderer/app/pages/LogsPage';
import { SettingsPage } from '../src/renderer/app/pages/SettingsPage';

const log = (message: string, scope: string): LogEntry => ({ at: 1, level: 'info', scope, message });

describe('LogsPage search', () => {
  it('filters the entries by every word and clears back to all', async () => {
    installFakeBridge({
      'app:logs': () => [log('Price check opened', 'price-check'), log('Tree downloaded', 'passive-tree')],
    });
    renderWithTheme(<LogsPage />);
    const list = screen.getByTestId('log-list');
    expect(await within(list).findByText('Tree downloaded')).toBeTruthy();
    fireEvent.change(screen.getByTestId('log-search'), { target: { value: 'check price' } });
    expect(within(list).getByText('Price check opened')).toBeTruthy();
    expect(within(list).queryByText('Tree downloaded')).toBeNull();
    fireEvent.change(screen.getByTestId('log-search'), { target: { value: 'price tree' } });
    expect(within(list).getByText('Nothing matches the search.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('log-search-clear'));
    expect(within(list).getByText('Price check opened')).toBeTruthy();
    expect(within(list).getByText('Tree downloaded')).toBeTruthy();
  });
});

const plugin = (id: string, name: string) => ({ manifest: { id, name } }) as unknown as PluginInfo;

const hotkeys: HotkeysState = {
  bindings: [
    {
      id: 'price-check.check',
      pluginId: 'price-check',
      label: 'Check the price',
      hotkey: 'Ctrl+D',
      defaultHotkey: 'Ctrl+D',
      gameOnly: true,
    },
    {
      id: 'notes.open',
      pluginId: 'notes',
      label: 'Open the notes',
      hotkey: null,
      defaultHotkey: null,
      gameOnly: false,
    },
    {
      id: 'notes.pin',
      pluginId: 'notes',
      label: 'Pin the notes',
      hotkey: null,
      defaultHotkey: null,
      gameOnly: false,
    },
  ],
  conflicts: [],
  failed: [],
};

describe('SettingsPage hotkey search', () => {
  it('filters the hotkeys by label and tool name and clears back to all', async () => {
    installFakeBridge({ 'hotkeys:get': () => hotkeys });
    renderWithTheme(
      <SettingsPage
        plugins={[plugin('price-check', 'Price check'), plugin('notes', 'Notes')]}
        onPluginsChanged={() => {}}
      />,
    );
    fireEvent.click(screen.getByTestId('settings-tab-hotkeys'));
    const search = await screen.findByTestId('hotkey-search');
    expect(screen.getAllByTestId(/^hotkey-input-/)).toHaveLength(3);
    fireEvent.change(search, { target: { value: 'notes' } });
    expect(screen.getAllByTestId(/^hotkey-input-/)).toHaveLength(2);
    expect(screen.queryByText('Price check')).toBeNull();
    fireEvent.change(search, { target: { value: 'pin notes' } });
    expect(screen.getAllByTestId(/^hotkey-input-/)).toHaveLength(1);
    expect(screen.getByTestId('hotkey-notes.pin')).toBeTruthy();
    fireEvent.change(search, { target: { value: 'price pin' } });
    expect(screen.queryAllByTestId(/^hotkey-input-/)).toHaveLength(0);
    expect(screen.getByText('Nothing matches the search.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('hotkey-search-clear'));
    expect(screen.getAllByTestId(/^hotkey-input-/)).toHaveLength(3);
  });
});
