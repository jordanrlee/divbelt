// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import plugin from '../src/main/index';
import { manifest } from '../src/shared/manifest';
import ui from '../src/ui/index';
import { AppearancePage } from '../src/ui/AppearancePage';

const settingsCalls = (calls: Array<[string, unknown[]]>, channel: string) =>
  calls.filter(([c]) => c === channel).map(([, a]) => a);

describe('appearance plugin', () => {
  it('declares the appearance settings and its page', () => {
    expect(plugin.manifest).toBe(manifest);
    expect(manifest.id).toBe('appearance');
    expect(manifest.settings?.sections.flatMap((s) => s.fields.map((f) => f.key))).toEqual([
      'accent',
      'overlayOpacity',
      'overlayScale',
      'textSize',
      'reducedMotion',
    ]);
    expect(Object.keys(ui.pages ?? {})).toEqual(manifest.pages?.map((p) => p.id));
  });
});

describe('AppearancePage', () => {
  it('shows the stored values and saves a picked accent at once', async () => {
    const fake = installFakeBridge({ 'settings:get': () => ({ overlayScale: 120 }) });
    renderWithTheme(<AppearancePage pluginId="appearance" pageId="appearance" />);
    const crimson = await screen.findByTestId('appearance-accent-crimson');
    await waitFor(() => expect(crimson.getAttribute('aria-checked')).toBe('true'));
    expect(screen.getAllByRole('radio')).toHaveLength(6);
    expect(within(screen.getByTestId('appearance-row-overlayScale')).getByText('120%')).toBeTruthy();
    expect(within(screen.getByTestId('appearance-row-overlayOpacity')).getByText('94%')).toBeTruthy();

    fireEvent.click(screen.getByTestId('appearance-accent-azure'));
    await waitFor(() =>
      expect(settingsCalls(fake.calls, 'settings:set')).toContainEqual(['appearance', 'accent', 'azure']),
    );
    act(() =>
      fake.emit('settings:changed', {
        pluginId: 'appearance',
        values: { accent: 'azure', overlayScale: 120 },
      }),
    );
    expect(screen.getByTestId('appearance-accent-azure').getAttribute('aria-checked')).toBe('true');
    expect(crimson.getAttribute('aria-checked')).toBe('false');
  });

  it('saves the motion switch and the text size', async () => {
    const fake = installFakeBridge({ 'settings:get': () => ({}) });
    renderWithTheme(<AppearancePage pluginId="appearance" pageId="appearance" />);
    fireEvent.click(await screen.findByTestId('appearance-motion'));
    await waitFor(() =>
      expect(settingsCalls(fake.calls, 'settings:set')).toContainEqual(['appearance', 'reducedMotion', true]),
    );
    fireEvent.mouseDown(
      within(screen.getByTestId('appearance-text-size').parentElement!).getByRole('combobox'),
    );
    fireEvent.click(await screen.findByRole('option', { name: 'Large' }));
    await waitFor(() =>
      expect(settingsCalls(fake.calls, 'settings:set')).toContainEqual(['appearance', 'textSize', 'large']),
    );
  });

  it('hides reset at the defaults and resets every value', async () => {
    const fake = installFakeBridge({ 'settings:get': () => ({}) });
    renderWithTheme(<AppearancePage pluginId="appearance" pageId="appearance" />);
    const reset = (await screen.findByText('Reset to defaults')).closest('button')!;
    await waitFor(() => expect(fake.calls).toContainEqual(['settings:get', ['appearance']]));
    expect(getComputedStyle(reset.parentElement!).visibility).toBe('hidden');
    act(() => fake.emit('settings:changed', { pluginId: 'appearance', values: { accent: 'gold' } }));
    expect(getComputedStyle(reset.parentElement!).visibility).toBe('visible');
    fireEvent.click(reset);
    await waitFor(() => expect(settingsCalls(fake.calls, 'settings:reset')).toEqual([['appearance']]));
  });
});
