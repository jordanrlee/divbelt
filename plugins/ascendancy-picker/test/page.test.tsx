// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { CharacterState } from '../src/shared/types';
import { CharactersPage } from '../src/ui/CharactersPage';
import { character } from './fakes';

const state = (over: Partial<CharacterState> = {}): CharacterState => ({
  account: 'Name#1234',
  league: 'Runes of Aldur',
  fetchedAt: Date.now(),
  characters: [
    character('Big', { className: 'Titan', level: 95 }),
    character('Spark', { className: 'Stormweaver', level: 70, league: 'Standard', leagueSlug: 'standard' }),
    character('Hex', { className: 'Lich', level: 60 }),
  ],
  error: null,
  ...over,
});

const page = { pluginId: 'ascendancy-picker', pageId: 'characters' };
const names = () =>
  screen.queryAllByTestId('ap-character').map((r) => within(r).getAllByText(/./)[1]!.textContent);

function setup(methods: Record<string, (...a: never[]) => unknown>, tag = 'Name#1234') {
  const set = vi.fn((_id: string, _key: string, value: unknown) => ({ accountTag: value }));
  const bridge = installFakeBridge(
    { 'settings:get': () => ({ accountTag: tag }), 'settings:set': set },
    methods,
  );
  renderWithTheme(<CharactersPage {...page} />);
  return { bridge, set };
}

describe('CharactersPage', () => {
  it('starts on the app league and filters by any league', async () => {
    setup({ characters: () => state() });
    expect(await screen.findByText('Big')).toBeTruthy();
    expect(names()).toEqual(['Big', 'Hex']);
    fireEvent.mouseDown(screen.getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: 'Standard' }));
    await waitFor(() => expect(names()).toEqual(['Spark']));
    fireEvent.mouseDown(screen.getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: 'All leagues' }));
    await waitFor(() => expect(names()).toEqual(['Big', 'Hex', 'Spark']));
    expect(screen.getAllByTestId('ap-group').map((g) => g.firstChild?.textContent)).toEqual([
      'Warrior (1)',
      'Witch (1)',
      'Sorceress (1)',
    ]);
  });

  it('opens builds from the class grid and stays on the page', async () => {
    const open = vi.fn(() => ({ ok: true, value: null }));
    setup({ characters: () => state(), 'open-builds': open });
    const grid = await screen.findByTestId('ap-page-classes');
    fireEvent.click(within(grid).getByText('Amazon'));
    await waitFor(() => expect(open).toHaveBeenCalledWith('Amazon'));
    expect(screen.queryByTestId('ap-open-error')?.textContent?.trim()).toBe('');
  });

  it('saves a normalized account tag and refuses a bad one', async () => {
    const { set, bridge } = setup({ characters: () => state({ account: '', characters: [] }) }, '');
    expect(await screen.findByText('Enter your account tag to list your characters.')).toBeTruthy();
    const input = screen.getByTestId('ap-account');
    fireEvent.change(input, { target: { value: 'nope' } });
    fireEvent.click(screen.getByTestId('ap-account-save'));
    expect(await screen.findByText('Enter an account tag such as Name#1234.')).toBeTruthy();
    expect(set).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'Name-1234' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(set).toHaveBeenCalledWith('ascendancy-picker', 'accountTag', 'Name#1234'));
    act(() =>
      bridge.emit('settings:changed', { pluginId: 'ascendancy-picker', values: { accountTag: 'Name#1234' } }),
    );
    await waitFor(() => expect((input as HTMLInputElement).value).toBe('Name#1234'));
  });

  it('refreshes and reloads when the main side reports a change', async () => {
    let current = state({ characters: [] });
    const characters = vi.fn(() => current);
    const { bridge } = setup({ characters });
    expect(await screen.findByText('No public characters on this account.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('ap-refresh'));
    await waitFor(() => expect(characters).toHaveBeenLastCalledWith({ refresh: true }));
    current = state();
    act(() => bridge.emitPlugin('ascendancy-picker', 'changed', null));
    expect(await screen.findByText('Big')).toBeTruthy();
  });

  it('shows character errors as plain text', async () => {
    setup({
      characters: () => state({ error: 'poe.ninja returned no public character list for this account.' }),
    });
    expect(
      await screen.findByText('poe.ninja returned no public character list for this account.'),
    ).toBeTruthy();
  });
});
