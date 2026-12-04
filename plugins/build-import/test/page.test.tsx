// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type {
  BuildDetail,
  BuildView,
  GggView,
  ImportState,
  ItemView,
  NinjaView,
  PassivesState,
} from '../src/shared/types';
import { ImportPage } from '../src/ui/ImportPage';

const view = (character: string, over: Partial<BuildView> = {}): BuildView => ({
  key: `ggg|x|${character}|1`,
  character,
  className: 'Warrior',
  ascendancy: 'Titan',
  level: 92,
  source: 'ggg',
  origin: 'Pasted character JSON',
  importedAt: Date.UTC(2026, 11, 1, 12),
  items: [
    item('weapon1', 'Weapon', 'Normal', '', 'Wooden Club'),
    item('bodyArmour', 'Body armour', 'Unique', 'Test Shell', 'Plate Vest', ['Iron Rune']),
  ],
  ...over,
});

function item(
  slot: ItemView['slot'],
  label: string,
  rarity: ItemView['rarity'],
  name: string,
  base: string,
  socketed: string[] = [],
): ItemView {
  return { slot, label, rarity, name, base, socketed, corrupted: false };
}

const detail = (character: string, over: Partial<BuildDetail> = {}): BuildDetail => ({
  ...view(character),
  league: 'Standard',
  flasks: [item('flask1', 'Flask 1', 'Magic', '', 'Ultimate Life Flask')],
  jewels: [item('jewel1', 'Jewel', 'Rare', 'Kraken Breath', 'Sapphire')],
  skills: [
    { name: 'Spark', level: 20, quality: 20, supports: ['Chain', 'Pierce'], enabled: true, granted: null },
    { name: 'Life Remnants', level: 1, quality: 0, supports: [], enabled: false, granted: 'passive' },
  ],
  anointments: ['Preemptive Strike'],
  stats: [
    { key: 'Life', label: 'Life', value: '1,930', tone: null },
    { key: 'FireResist', label: 'Fire resistance', value: '76%', tone: 'good' },
  ],
  allocated: 120,
  ...over,
});

const ggg = (over: Partial<GggView> = {}): GggView => ({
  available: true,
  signedIn: false,
  account: null,
  loaded: false,
  characters: [],
  error: null,
  ...over,
});

const ninja = (over: Partial<NinjaView> = {}): NinjaView => ({
  account: '',
  fetchedAt: null,
  characters: [],
  error: null,
  ...over,
});

const empty: ImportState = { active: null, history: [] };

function setup(methods: Record<string, (...a: never[]) => unknown>) {
  const bridge = installFakeBridge(
    { 'settings:get': () => ({ accountTag: '' }), 'settings:set': vi.fn() },
    { state: () => empty, ggg: () => ggg(), ninja: () => ninja(), ...methods },
  );
  renderWithTheme(<ImportPage pluginId="build-import" pageId="import" />);
  return bridge;
}

describe('ImportPage', () => {
  it('says sign-in is not set up and offers nothing to click', async () => {
    setup({ ggg: () => ggg({ available: false }) });
    const card = await screen.findByTestId('bi-account');
    expect(
      await within(card).findByText('Path of Exile account sign-in is not set up in this build.'),
    ).toBeTruthy();
    expect((within(card).getByTestId('bi-ggg-refresh') as HTMLButtonElement).disabled).toBe(true);
    expect(within(card).queryByTestId('bi-ggg-sign-in')).toBeNull();
    expect(within(card).queryByTestId('bi-ggg-import')).toBeNull();
  });

  it('signs in, lists characters and imports one', async () => {
    let current = ggg();
    const signIn = vi.fn(() => {
      current = ggg({
        signedIn: true,
        account: 'Tester#1234',
        loaded: true,
        characters: [
          { name: 'Testchar', className: 'Warrior', ascendancy: 'Titan', level: 92, league: 'Standard' },
        ],
      });
      return { ok: true, value: null };
    });
    const importOne = vi.fn(() => ({ ok: true, value: view('Testchar') }));
    const bridge = setup({ ggg: () => current, 'ggg-sign-in': signIn, 'ggg-import': importOne });
    fireEvent.click(await screen.findByTestId('bi-ggg-sign-in'));
    await waitFor(() => expect(signIn).toHaveBeenCalled());
    act(() => bridge.emitPlugin('build-import', 'ggg', null));
    expect(await screen.findByText('Tester#1234')).toBeTruthy();
    const row = await screen.findByTestId('bi-ggg-character');
    expect(within(row).getByText('Titan')).toBeTruthy();
    fireEvent.click(within(row).getByTestId('bi-ggg-import'));
    await waitFor(() => expect(importOne).toHaveBeenCalledWith('Testchar'));
    expect(await screen.findByText('Imported Testchar. It is now the active build.')).toBeTruthy();
  });

  it('imports a pasted build, shows its errors and imports from the clipboard', async () => {
    const paste = vi
      .fn()
      .mockReturnValueOnce({ ok: false, error: 'This is not character JSON.' })
      .mockReturnValueOnce({ ok: true, value: view('Testchar') });
    const clip = vi.fn(() => ({ ok: true, value: view('', { ascendancy: 'Blood Mage' }) }));
    setup({ paste, 'paste-clipboard': clip });
    const box = await screen.findByTestId('bi-paste-text');
    expect((screen.getByTestId('bi-paste-import') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(box, { target: { value: '{oops' } });
    fireEvent.click(screen.getByTestId('bi-paste-import'));
    expect(await screen.findByText('This is not character JSON.')).toBeTruthy();
    fireEvent.change(box, { target: { value: '{"name":"Testchar"}' } });
    fireEvent.click(screen.getByTestId('bi-paste-import'));
    await waitFor(() => expect((box as HTMLTextAreaElement).value).toBe(''));
    expect(paste).toHaveBeenLastCalledWith('{"name":"Testchar"}');
    fireEvent.click(screen.getByTestId('bi-paste-clipboard'));
    expect(await screen.findByText('Imported Blood Mage. It is now the active build.')).toBeTruthy();
  });

  it('shows everything the active build holds and links each part to its tool', async () => {
    const passives: PassivesState = {
      passives: {
        points: 117,
        ascendancyPoints: 7,
        keystones: ['Eldritch Battery'],
        notables: ['Pure Energy', 'Arcane Focus'],
        ascendancyNotables: ['Sanguimancy'],
        jewelSockets: 6,
        unknown: 0,
      },
      error: null,
    };
    const open = vi.fn();
    setup({
      state: () => ({ active: detail('Testchar'), history: [] }),
      passives: () => passives,
      'open-tool': open,
    });
    expect((await screen.findByTestId('bi-fact-items-value')).textContent).toBe('2');
    expect(screen.getByTestId('bi-fact-skills-value').textContent).toBe('2');
    expect(screen.getByTestId('bi-active-league').textContent).toBe('Standard');
    expect(screen.getByTestId('bi-stat-Life').textContent).toBe('Life1,930');
    const items = within(screen.getByTestId('bi-equipment')).getAllByTestId('bi-item');
    expect(items[1]!.textContent).toBe('Body armourTest ShellPlate Vest, Iron Rune');
    const skills = screen.getAllByTestId('bi-skill');
    expect(skills[0]!.textContent).toBe('SparkSupports: Chain, PierceLevel 20, quality 20');
    expect(skills[1]!.textContent).toBe('Life RemnantsNo supportsLevel 1, from a passive, off');
    const p = screen.getByTestId('bi-passives');
    expect(await within(p).findByText('Eldritch Battery')).toBeTruthy();
    expect(within(p).getByText('117 points, 7 ascendancy points')).toBeTruthy();
    expect(within(p).getByTestId('bi-anointments').textContent).toBe('Anointments 1Preemptive Strike');
    expect(within(p).getByTestId('bi-notables').textContent).toBe('Notables 2Pure EnergyArcane Focus');
    expect(within(screen.getByTestId('bi-jewels')).getByText('Kraken Breath')).toBeTruthy();
    expect(within(screen.getByTestId('bi-flasks')).getByText('Ultimate Life Flask')).toBeTruthy();

    fireEvent.click(within(p).getByTestId('bi-open-passive-tree'));
    await waitFor(() => expect(open).toHaveBeenCalledWith('tool:passive-tree/tree'));
    const used = within(screen.getByTestId('bi-used')).getAllByTestId('bi-used-row');
    expect(used.map((r) => r.textContent?.split('Prices')[0]?.split('Draws')[0])).toContain(
      'Inventory value',
    );
    fireEvent.click(within(used[0]!).getByTestId('bi-open-inventory-value'));
    await waitFor(() => expect(open).toHaveBeenLastCalledWith('tool:inventory-value/inventory'));
  });

  it('says when the passive names cannot load', async () => {
    setup({
      state: () => ({ active: detail('Testchar'), history: [] }),
      passives: () => ({ passives: null, error: 'The passive names could not load. Check the connection.' }),
    });
    const p = await screen.findByTestId('bi-passives');
    expect(
      await within(p).findByText('The passive names could not load. Check the connection.'),
    ).toBeTruthy();
  });

  it('shows the active build with items by slot and the history', async () => {
    const active = detail('Testchar');
    const activate = vi.fn(() => ({ ok: true, value: null }));
    const remove = vi.fn();
    setup({
      state: () => ({
        active,
        history: [
          { ...active, active: true },
          { ...view('Other', { key: 'k2', ascendancy: '', className: 'Witch', level: 30 }), active: false },
        ],
      }),
      activate,
      remove,
    });
    const card = await screen.findByTestId('bi-active');
    expect(await within(card).findByText('Titan (Warrior), level 92')).toBeTruthy();
    const items = within(screen.getByTestId('bi-equipment')).getAllByTestId('bi-item');
    expect(items.map((i) => i.textContent)).toEqual([
      'WeaponWooden Club ',
      'Body armourTest ShellPlate Vest, Iron Rune',
    ]);

    const rows = screen.getAllByTestId('bi-history-row');
    expect(within(rows[0]!).getByText('Active')).toBeTruthy();
    expect(within(rows[0]!).queryByTestId('bi-activate')).toBeNull();
    expect(within(rows[1]!).getByText('Witch, level 30')).toBeTruthy();
    fireEvent.click(within(rows[1]!).getByTestId('bi-activate'));
    await waitFor(() => expect(activate).toHaveBeenCalledWith('k2'));
    fireEvent.click(within(rows[1]!).getByTestId('bi-remove'));
    await waitFor(() => expect(remove).toHaveBeenCalledWith('k2'));
  });

  it('lists poe.ninja characters with a link out and an import', async () => {
    const open = vi.fn(() => ({ ok: true, value: null }));
    const importIt = vi.fn(() => ({ ok: true, value: { character: 'Testchar' } }));
    setup({
      ninja: () =>
        ninja({
          account: 'Tester#1234',
          fetchedAt: 1,
          characters: [
            {
              name: 'Testchar',
              level: 95,
              className: 'Titan',
              league: 'Runes of Aldur',
              leagueSlug: 'runesofaldur',
              updated: null,
              isCurrent: false,
              listed: true,
            },
          ],
        }),
      'open-ninja': open,
      'ninja-import': importIt,
    });
    const card = await screen.findByTestId('bi-ninja');
    const row = await within(card).findByTestId('bi-ninja-character');
    expect(row.textContent).toContain('Runes of Aldur');
    fireEvent.click(within(row).getByTestId('bi-ninja-open'));
    await waitFor(() => expect(open).toHaveBeenCalledWith('Testchar'));
    fireEvent.click(within(row).getByTestId('bi-ninja-import'));
    await waitFor(() => expect(importIt).toHaveBeenCalledWith('Testchar'));
    expect((await within(card).findByTestId('bi-ninja-note')).textContent).toBe(
      'Imported Testchar. It is now the active build.',
    );
  });
});
