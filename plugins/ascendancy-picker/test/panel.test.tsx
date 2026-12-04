// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { CharacterState } from '../src/shared/types';
import { PickerPanel } from '../src/ui/PickerPanel';
import { character } from './fakes';

const state = (over: Partial<CharacterState> = {}): CharacterState => ({
  account: 'Name#1234',
  league: 'Runes of Aldur',
  fetchedAt: Date.now() - 5 * 60_000,
  characters: [
    character('Big', { className: 'Titan', level: 95 }),
    character('Spark', { className: 'Stormweaver', level: 70, league: 'Standard', leagueSlug: 'standard' }),
  ],
  error: null,
  ...over,
});

const props = (close = vi.fn()) => ({
  pluginId: 'ascendancy-picker',
  panelId: 'picker',
  props: null,
  openCount: 1,
  focusGame: vi.fn(),
  close,
});

describe('PickerPanel', () => {
  it('shows every class with its ascendancies and opens builds for a pick', async () => {
    const open = vi.fn(() => ({ ok: true, value: null }));
    installFakeBridge({}, { characters: () => state(), 'open-builds': open });
    const close = vi.fn();
    renderWithTheme(<PickerPanel {...props(close)} />);
    expect(await screen.findByText('Pick an ascendancy to see its builds in Runes of Aldur')).toBeTruthy();
    expect(screen.getAllByTestId('ap-class')).toHaveLength(8);
    expect(screen.getAllByTestId('ap-ascendancy')).toHaveLength(20);
    fireEvent.click(within(screen.getByTestId('ap-classes')).getByText('Smith of Kitava'));
    await waitFor(() => expect(open).toHaveBeenCalledWith('Smith of Kitava'));
    expect(close).toHaveBeenCalledOnce();
  });

  it('shows why a link did not open and stays open', async () => {
    installFakeBridge(
      {},
      {
        characters: () => state(),
        'open-builds': () => ({ ok: false, error: 'Only poe.ninja links open from here.' }),
      },
    );
    const close = vi.fn();
    renderWithTheme(<PickerPanel {...props(close)} />);
    fireEvent.click(await screen.findByText('Lich'));
    expect(await screen.findByText('Only poe.ninja links open from here.')).toBeTruthy();
    expect(close).not.toHaveBeenCalled();
  });

  it('groups characters under their class and marks the app league', async () => {
    installFakeBridge({}, { characters: () => state() });
    renderWithTheme(<PickerPanel {...props()} />);
    expect(await screen.findByText('Big')).toBeTruthy();
    expect(screen.getByText('Characters of Name#1234')).toBeTruthy();
    expect(screen.getByText('Updated 5 min ago')).toBeTruthy();
    const groups = screen.getAllByTestId('ap-group');
    expect(groups.map((g) => g.firstChild?.textContent)).toEqual(['Warrior (1)', 'Sorceress (1)']);
    const marks = screen.getAllByTestId('ap-current').map((m) => getComputedStyle(m).visibility);
    expect(marks).toEqual(['visible', 'hidden']);
  });

  it('refreshes and shows a character error as text', async () => {
    const characters = vi.fn((opts?: { refresh?: boolean }) =>
      opts?.refresh ? state({ error: 'poe.ninja did not return characters for this account.' }) : state(),
    );
    installFakeBridge({}, { characters });
    renderWithTheme(<PickerPanel {...props()} />);
    await screen.findByText('Big');
    fireEvent.click(screen.getByTestId('ap-refresh'));
    expect(await screen.findByText('poe.ninja did not return characters for this account.')).toBeTruthy();
    expect(characters).toHaveBeenLastCalledWith({ refresh: true });
    expect(screen.getByText('Big')).toBeTruthy();
  });

  it('asks for an account tag and links to the page', async () => {
    const openPage = vi.fn();
    installFakeBridge(
      {},
      { characters: () => state({ account: '', characters: [], fetchedAt: null }), 'open-page': openPage },
    );
    const close = vi.fn();
    renderWithTheme(<PickerPanel {...props(close)} />);
    expect(await screen.findByText(/Add your account tag/)).toBeTruthy();
    expect((screen.getByTestId('ap-refresh') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('ap-open-page'));
    await waitFor(() => expect(openPage).toHaveBeenCalledOnce());
    expect(close).toHaveBeenCalledOnce();
  });

  it('closes with its X', async () => {
    installFakeBridge({}, { characters: () => state() });
    const close = vi.fn();
    renderWithTheme(<PickerPanel {...props(close)} />);
    fireEvent.click(await screen.findByTestId('ap-close'));
    expect(close).toHaveBeenCalledOnce();
  });
});
