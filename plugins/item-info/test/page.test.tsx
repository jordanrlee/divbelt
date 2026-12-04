// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import type { InfoResult, SearchHit } from '../src/shared/types';
import { InfoPage } from '../src/ui/InfoPage';

const hits: SearchHit[] = [
  { kind: 'base', name: 'Iron Greaves', itemClass: 'Boots' },
  { kind: 'unique', name: 'Crown of Thorns', itemClass: 'Helmet' },
];

const base: InfoResult = {
  id: 9,
  state: 'done',
  error: null,
  source: 'base',
  name: null,
  baseType: 'Iron Greaves',
  rarity: 'normal',
  itemClass: 'Boots',
  itemLevel: null,
  corrupted: false,
  icon: null,
  base: {
    itemClass: 'Boots',
    dropLevel: 11,
    size: '2 x 2',
    requirements: 'Level 11, 17 Str',
    properties: [],
    implicits: [],
    description: null,
  },
  mods: [],
  pool: [
    {
      text: '+(120-149) to maximum Life',
      kind: 'explicit',
      affix: 'prefix',
      name: null,
      tier: null,
      range: null,
      share: null,
      group: null,
      tiers: [
        { tier: 1, name: "Athlete's", level: 60, range: '120-149', current: false, reachable: null },
        { tier: 2, name: 'Virile', level: 54, range: '100-119', current: false, reachable: null },
      ],
    },
  ],
  unique: null,
  corruption: {
    sources: [{ name: 'Vaal Orb', text: 'Modifies an item unpredictably and Corrupts it.' }],
    enchants: ['(3-5)% increased Movement Speed'],
  },
};

const sine: InfoResult = {
  ...base,
  id: 10,
  source: 'unique',
  name: 'Sine Aequo',
  baseType: 'Grand Manchettes',
  rarity: 'unique',
  itemClass: 'Gloves',
  base: {
    itemClass: 'Gloves',
    dropLevel: 65,
    size: '2 x 2',
    requirements: 'Level 65, 32 Str, 32 Dex, 32 Int',
    properties: [
      { label: 'Armour', value: '150-180' },
      { label: 'Also on', value: 'Runemastered Grand Manchettes', wide: true },
    ],
    implicits: [],
    description: null,
  },
  pool: [],
  unique: {
    lines: [
      { text: '(10-15)% increased Skill Speed', kind: 'explicit', optional: false, continued: false },
      {
        text: 'Passives in Radius of Ancestral Bond can be Allocated',
        kind: 'explicit',
        optional: true,
        continued: false,
      },
      { text: 'without being connected to your tree', kind: 'explicit', optional: true, continued: true },
    ],
    flavour: ['The greatest warrior of his era fought with honour.'],
    missing: null,
  },
  corruption: {
    sources: [
      { name: 'Vaal Orb', text: 'Modifies an item unpredictably and Corrupts it.' },
      {
        name: "Architect's Orb",
        text: 'Modifies a Corrupted Equipment or Jewel item unpredictably or destroys it.',
      },
    ],
    enchants: ['+1 to Maximum Frenzy Charges', '(10-20)% reduced Attribute Requirements'],
  },
};

describe('InfoPage', () => {
  it('searches by name and shows the picked base with its mod pool', async () => {
    const search = vi.fn(() => hits);
    const lookup = vi.fn(() => base);
    installFakeBridge({}, { search, lookup });
    renderWithTheme(<InfoPage pluginId="item-info" pageId="lookup" />);
    expect(screen.getByText('Search for an item and pick it from the list.')).toBeTruthy();
    fireEvent.change(screen.getByTestId('info-search'), { target: { value: 'gr' } });
    await waitFor(() => expect(search).toHaveBeenCalledWith('gr'));
    fireEvent.click(await screen.findByText('Iron Greaves'));
    await waitFor(() => expect(lookup).toHaveBeenCalledWith('base', 'Iron Greaves'));
    const details = screen.getByTestId('info-details');
    expect(await within(details).findByText('Mods this base can roll')).toBeTruthy();
    expect(within(details).getByText('2 tiers')).toBeTruthy();
    expect(within(details).getByText("Athlete's")).toBeTruthy();
    fireEvent.click(within(details).getByTestId('info-tab-corruption'));
    expect(within(details).getByText('(3-5)% increased Movement Speed')).toBeTruthy();
    fireEvent.click(within(details).getByTestId('info-tab-mods'));
    expect(within(details).getByText('Mods this base can roll')).toBeTruthy();
  });

  it('filters the mod pool of a base by every word of the search', async () => {
    const speed = { ...base.pool[0]!, text: '(10-30)% increased Movement Speed', tiers: [] };
    installFakeBridge(
      {},
      { search: vi.fn(() => hits), lookup: vi.fn(() => ({ ...base, pool: [...base.pool, speed] })) },
    );
    renderWithTheme(<InfoPage pluginId="item-info" pageId="lookup" />);
    fireEvent.change(screen.getByTestId('info-search'), { target: { value: 'gr' } });
    fireEvent.click(await screen.findByText('Iron Greaves'));
    const details = screen.getByTestId('info-details');
    await waitFor(() => expect(within(details).getAllByTestId('info-mod')).toHaveLength(2));
    fireEvent.change(within(details).getByTestId('info-mod-search'), { target: { value: 'speed movement' } });
    expect(within(details).getAllByTestId('info-mod')).toHaveLength(1);
    expect(within(details).getByText('(10-30)% increased Movement Speed')).toBeTruthy();
    fireEvent.change(within(details).getByTestId('info-mod-search'), { target: { value: 'speed life' } });
    expect(within(details).queryAllByTestId('info-mod')).toHaveLength(0);
    expect(within(details).getByText('Nothing matches the search.')).toBeTruthy();
    fireEvent.click(within(details).getByTestId('info-mod-search-clear'));
    expect(within(details).getAllByTestId('info-mod')).toHaveLength(2);
  });

  it('shows a picked unique with its base, mods, flavour text and corruption tab', async () => {
    let answer: (r: InfoResult) => void = () => undefined;
    const lookup = vi.fn(() => new Promise<InfoResult>((ok) => (answer = ok)));
    installFakeBridge(
      {},
      { search: () => [{ kind: 'unique', name: 'Sine Aequo', itemClass: 'Gloves' }], lookup },
    );
    renderWithTheme(<InfoPage pluginId="item-info" pageId="lookup" />);
    fireEvent.change(screen.getByTestId('info-search'), { target: { value: 'sine' } });
    fireEvent.click(await screen.findByText('Sine Aequo'));
    await waitFor(() => expect(lookup).toHaveBeenCalledWith('unique', 'Sine Aequo'));
    expect(screen.getByText('Loading the item')).toBeTruthy();
    answer(sine);

    const details = screen.getByTestId('info-details');
    expect(await within(details).findByText('Grand Manchettes')).toBeTruthy();
    expect(within(details).getByText('Level 65, 32 Str, 32 Dex, 32 Int')).toBeTruthy();
    expect(within(details).getByText('Runemastered Grand Manchettes')).toBeTruthy();
    const lines = within(details).getAllByTestId('info-unique-line');
    expect(lines).toHaveLength(3);
    expect(within(lines[0]!).getByText('Mod')).toBeTruthy();
    expect(within(lines[1]!).getByText('Variant')).toBeTruthy();
    // the wrapped line of a mod shows no tag of its own
    expect(within(lines[2]!).queryByText('Mod')).toBeNull();
    expect(within(details).getByTestId('info-flavour').textContent).toContain('The greatest warrior');

    fireEvent.click(within(details).getByTestId('info-tab-corruption'));
    expect(within(details).queryByTestId('info-unique')).toBeNull();
    const sources = within(details).getAllByTestId('info-corruption-source');
    expect(sources.map((s) => s.textContent)).toEqual([
      'Vaal OrbModifies an item unpredictably and Corrupts it.',
      "Architect's OrbModifies a Corrupted Equipment or Jewel item unpredictably or destroys it.",
    ]);
    expect(within(details).getAllByTestId('info-enchant')).toHaveLength(2);
    expect(within(details).getByText('Enchantments a Vaal Orb can add')).toBeTruthy();
  });

  it("says why a unique's mods are missing and shows no tabs without a base", async () => {
    const missing: InfoResult = {
      ...sine,
      baseType: '',
      base: null,
      unique: { lines: [], flavour: [], missing: 'poe.ninja lists no copy of this unique in X.' },
      corruption: null,
    };
    installFakeBridge(
      {},
      { search: () => [{ kind: 'unique', name: 'Sine Aequo', itemClass: 'Gloves' }], lookup: () => missing },
    );
    renderWithTheme(<InfoPage pluginId="item-info" pageId="lookup" />);
    fireEvent.change(screen.getByTestId('info-search'), { target: { value: 'sine' } });
    fireEvent.click(await screen.findByText('Sine Aequo'));
    const details = screen.getByTestId('info-details');
    expect(await within(details).findByText('poe.ninja lists no copy of this unique in X.')).toBeTruthy();
    expect(within(details).getByText('Sine Aequo')).toBeTruthy();
    expect(within(details).queryByTestId('info-tab-corruption')).toBeNull();
  });

  it('says so when the data names no corruption for the item', async () => {
    const flask: InfoResult = { ...sine, corruption: { sources: [], enchants: [] } };
    installFakeBridge(
      {},
      { search: () => [{ kind: 'unique', name: 'Sine Aequo', itemClass: 'Gloves' }], lookup: () => flask },
    );
    renderWithTheme(<InfoPage pluginId="item-info" pageId="lookup" />);
    fireEvent.change(screen.getByTestId('info-search'), { target: { value: 'sine' } });
    fireEvent.click(await screen.findByText('Sine Aequo'));
    fireEvent.click(await screen.findByTestId('info-tab-corruption'));
    expect(screen.getByText('The game data names no corruption currency for this item.')).toBeTruthy();
    expect(screen.getByText('The game data lists no corruption enchantment for this item.')).toBeTruthy();
  });

  it('says so when nothing matches', async () => {
    installFakeBridge({}, { search: () => [] });
    renderWithTheme(<InfoPage pluginId="item-info" pageId="lookup" />);
    fireEvent.change(screen.getByTestId('info-search'), { target: { value: 'zzz' } });
    expect(await screen.findByText('No item matches that name.')).toBeTruthy();
  });
});
