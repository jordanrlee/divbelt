// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { buildCatalog, EMPTY_CATALOG } from '../src/shared/catalog';
import { initialState } from '../src/shared/presets';
import type { CatalogResult } from '../src/shared/types';
import { RegexPage } from '../src/ui/RegexPage';
import { MODS } from './fixtures';

const setup = (catalog: CatalogResult = { catalog: buildCatalog(MODS, []), error: null }) => {
  const methods = {
    state: vi.fn(() => initialState('a')),
    catalog: vi.fn(() => catalog),
    copy: vi.fn(),
    'set-slot': vi.fn(),
    'add-preset': vi.fn(),
    'rename-preset': vi.fn(),
    'delete-preset': vi.fn(),
    activate: vi.fn(),
  };
  installFakeBridge({ 'hotkeys:get': () => ({ bindings: [], conflicts: [], failed: [] }) }, methods);
  renderWithTheme(<RegexPage pluginId="regex" pageId="builder" />);
  return methods;
};

const result = () => screen.getByTestId('regex-result').textContent;

describe('RegexPage', () => {
  it('builds stash text live with its length', async () => {
    setup();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Movement speed' }));
    expect(result()).toBe('"movem"');
    fireEvent.change(screen.getByTestId('regex-min-move'), { target: { value: '20' } });
    expect(result()).toBe('"([2-9]\\d|\\d\\d\\d)% increased movem"');
    expect(screen.getByTestId('regex-length').textContent).toBe(`${result()!.length} / 250`);
    expect(getComputedStyle(screen.getByTestId('regex-warning')).visibility).toBe('hidden');
  });

  it('warns in red above the length limit', async () => {
    setup();
    await screen.findByTestId('regex-result');
    fireEvent.change(screen.getByTestId('regex-extra'), { target: { value: 'x'.repeat(250) } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Spirit' }));
    expect(screen.getByTestId('regex-length').textContent).toBe('259 / 250');
    expect(getComputedStyle(screen.getByTestId('regex-warning')).visibility).toBe('visible');
  });

  it('copies the result and saves it to a slot of the active preset', async () => {
    const methods = setup();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Fire resistance' }));
    fireEvent.click(screen.getByTestId('regex-copy'));
    await waitFor(() => expect(methods.copy).toHaveBeenCalledWith('"fire res"'));
    await screen.findByTestId('regex-presets');
    fireEvent.click(screen.getByTestId('regex-save'));
    await waitFor(() =>
      expect(methods['set-slot']).toHaveBeenCalledWith('a', 0, {
        label: 'Movement speed',
        regex: '"fire res"',
      }),
    );
  });

  it('builds waystone text from the catalog with wanted and avoided mods', async () => {
    setup();
    fireEvent.click(await screen.findByTestId('regex-tab-waystone'));
    const list = await screen.findByTestId('regex-waystone-mods');
    fireEvent.click(within(list).getByRole('checkbox', { name: /Extra Fire/ }));
    fireEvent.click(within(list).getByRole('button', { name: /Avoid .*Temporal Chains/ }));
    expect(result()).toMatch(/^"[^"]+" "![^"]+"$/);
    fireEvent.change(screen.getByTestId('regex-waystone-mods-filter'), {
      target: { value: 'chilled' },
    });
    expect(within(list).getAllByRole('checkbox')).toHaveLength(1);
  });

  it('builds tablet and relic text', async () => {
    setup();
    fireEvent.click(await screen.findByTestId('regex-tab-tablet'));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Ritual Tablet' }));
    expect(result()).toBe('"ritual tablet"');
    fireEvent.change(screen.getByTestId('regex-uses'), { target: { value: '5' } });
    expect(result()).toBe('"ritual tablet" "([5-9]|\\d\\d) uses"');
    fireEvent.click(screen.getByTestId('regex-tab-relic'));
    const list = await screen.findByTestId('regex-relic-mods');
    fireEvent.click(within(list).getByRole('checkbox', { name: /maximum Life/ }));
    expect(result()).not.toBe('');
  });

  it('shows a red note when game data fails, and keeps the stash builder usable', async () => {
    setup({ catalog: EMPTY_CATALOG, error: 'Game data could not load. Check Status, then try again.' });
    fireEvent.click(await screen.findByTestId('regex-tab-waystone'));
    expect(await screen.findByText(/could not load/)).toBeTruthy();
    fireEvent.click(screen.getByTestId('regex-tab-stash'));
    expect(await screen.findByRole('checkbox', { name: 'Spirit' })).toBeTruthy();
  });

  it('edits slot text and adds a preset', async () => {
    const methods = setup();
    const field = await screen.findByTestId('regex-slot-text-3');
    fireEvent.change(field, { target: { value: '"y: m"' } });
    fireEvent.blur(field);
    await waitFor(() =>
      expect(methods['set-slot']).toHaveBeenCalledWith('a', 2, { label: '', regex: '"y: m"' }),
    );
    fireEvent.click(screen.getByTestId('regex-add-preset'));
    await waitFor(() => expect(methods['add-preset']).toHaveBeenCalledWith('Preset 2'));
    expect((screen.getByTestId('regex-delete-preset') as HTMLButtonElement).disabled).toBe(true);
  });
});
