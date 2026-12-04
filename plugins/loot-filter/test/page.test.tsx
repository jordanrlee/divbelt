// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { parseFilter } from '@divbelt/filter';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { applyProfile, baseFilter } from '../src/shared/layers';
import { editCount, editRule, emptyProfile, styleCategory } from '../src/shared/profiles';
import { tierFamilies } from '../src/shared/tiers';
import type {
  BaseOverride,
  BlockRef,
  Profile,
  Review,
  Status,
  StylePatch,
  TierPreview,
} from '../src/shared/types';
import { overview, rulesIn } from '../src/shared/views';
import { LootFilterPage } from '../src/ui/LootFilterPage';
import TIERS from './fixtures/tiers.filter?raw';

const base = baseFilter('Tiers.filter', parseFilter(TIERS));
const page = { pluginId: 'loot-filter', pageId: 'editor' };

/** Opens a kit Select by its test id and picks an option. */
async function pick(testId: string, option: string) {
  const input = await screen.findByTestId(testId);
  fireEvent.mouseDown(within(input.parentElement!).getByRole('combobox'));
  fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: option }));
}

/** A fake main side that runs the real layering on the fixture and pushes change events. */
function fakeMain(opts: { source?: string | null; error?: string | null } = {}) {
  let profile: Profile = {
    ...emptyProfile('default', 'Default'),
    source: 'source' in opts ? (opts.source ?? null) : 'Tiers.filter',
  };
  const layered = () => applyProfile(base, profile, () => 'Rings');
  const save = (p: Profile) => {
    profile = p;
    bridge.emitPlugin('loot-filter', 'changed', null);
  };
  const review: Review = {
    target: 'Tiers (DivBelt).filter',
    against: 'base',
    rows: [
      { kind: 'context', old: 8, new: 10, text: '\tBaseType == "Divine Orb"' },
      { kind: 'removed', old: 9, new: null, text: '\tSetFontSize 45' },
      { kind: 'added', old: null, new: 11, text: '\tSetFontSize 44' },
    ],
    added: 1,
    removed: 1,
    hash: 'abc',
    blocked: null,
  };
  const methods = {
    status: (): Status => ({
      folder: 'C:/Games/Filters',
      detected: true,
      files: [{ name: 'Tiers.filter', size: 2048, modified: 1 }],
      profiles: [{ id: 'default', name: 'Default', source: profile.source, edits: editCount(profile) }],
      active: 'default',
      source: profile.source,
      target: profile.source ? 'Tiers (DivBelt).filter' : null,
      error: opts.error ?? null,
    }),
    profile: () => profile,
    overview: () => (profile.source ? overview(base, layered(), profile) : null),
    rules: (key: string) => rulesIn(base, layered(), key),
    families: () => tierFamilies(base, layered()),
    bases: () => [
      { name: 'Iron Ring', itemClass: 'Rings' },
      { name: 'Gold Ring', itemClass: 'Rings' },
    ],
    'edit-rule': vi.fn((ref: BlockRef, change: { style?: StylePatch; visibility?: 'Hide' }) =>
      save(editRule(profile, ref, { ...change, originalVisibility: 'Show' })),
    ),
    'revert-rule': vi.fn(),
    'style-category': vi.fn((key: string, patch: StylePatch) => save(styleCategory(profile, key, patch))),
    'set-override': vi.fn((o: BaseOverride) =>
      save({ ...profile, overrides: [...profile.overrides.filter((x) => x.baseType !== o.baseType), o] }),
    ),
    'remove-override': vi.fn(),
    'set-source': vi.fn(),
    'select-profile': vi.fn(),
    'add-profile': vi.fn(),
    'reset-profile': vi.fn(() => save({ ...emptyProfile('default', 'Default'), source: profile.source })),
    'set-tier-rule': vi.fn(),
    'propose-tiers': vi.fn((): TierPreview => {
      const fam = tierFamilies(base, layered())[0]!;
      return {
        proposals: [{ baseType: 'Exalted Orb', price: 1, from: fam.tiers[1]!, to: fam.tiers[2]! }],
        unpriced: [],
        ambiguous: [],
        league: 'Test league',
        fetchedAt: 1,
      };
    }),
    'apply-moves': vi.fn(),
    review: vi.fn(() => review),
    write: vi.fn(() => 'Tiers (DivBelt).filter'),
    'open-settings': vi.fn(),
  };
  const bridge = installFakeBridge(
    { 'settings:get': () => ({ folder: '', currency: 'exalted' }) },
    methods as Record<string, (...a: never[]) => unknown>,
  );
  return { methods, profile: () => profile };
}

describe('LootFilterPage', () => {
  it('lists categories and rules with label previews and edits a rule style', async () => {
    const main = fakeMain();
    renderWithTheme(<LootFilterPage {...page} />);
    const cats = await screen.findAllByTestId('loot-filter-category');
    expect(cats.map((c) => c.textContent)).toEqual([
      'Currency3',
      'Decorators, rare1',
      'Waystones1',
      'Uniques2',
      'Amulets, Rings1',
      'Rings1',
      'Body Armours1',
    ]);
    const rules = await screen.findAllByTestId('loot-filter-rule');
    expect(rules).toHaveLength(3);
    expect(rules[0]!.textContent).toContain('Divine Orb');
    const preview = await screen.findByTestId('loot-filter-preview-label');
    expect(preview.style.color).toBe('rgb(255, 0, 0)');
    expect(preview.style.backgroundColor).toBe('rgb(255, 255, 255)');
    expect(preview.style.fontSize).toBe('33.75px');
    expect(within(screen.getByTestId('loot-filter-rule-card')).getByLabelText('Minimap icon')).toBeTruthy();

    await pick('loot-filter-style-icon', 'None');
    await waitFor(() => expect(main.methods['edit-rule']).toHaveBeenCalled());
    expect(main.profile().rules[0]!.style).toEqual({ MinimapIcon: null });
    await waitFor(() =>
      expect(within(screen.getByTestId('loot-filter-rule-card')).queryByLabelText('Minimap icon')).toBeNull(),
    );
    expect(screen.getAllByLabelText('Edited in this profile').length).toBeGreaterThan(0);
  });

  it('changes visibility and styles a whole category in the group dialog', async () => {
    const main = fakeMain();
    renderWithTheme(<LootFilterPage {...page} />);
    await pick('loot-filter-visibility', 'Hide');
    await waitFor(() => expect(main.profile().rules[0]?.visibility).toBe('Hide'));

    fireEvent.click(screen.getByTestId('loot-filter-group-style'));
    const dialog = await screen.findByTestId('loot-filter-group-dialog');
    await pick('loot-filter-group-editor-beam', 'Red');
    await waitFor(() => expect(main.profile().categories['type:currency']).toEqual({ PlayEffect: ['Red'] }));
    fireEvent.click(within(dialog).getByTestId('loot-filter-dialog-close'));
  });

  it('reviews the diff and writes only after the user confirms', async () => {
    const main = fakeMain();
    renderWithTheme(<LootFilterPage {...page} />);
    const open = await screen.findByTestId('loot-filter-review-open');
    await waitFor(() => expect((open as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(open);
    const dialog = await screen.findByTestId('loot-filter-review');
    await within(dialog).findByTestId('loot-filter-diff-added');
    expect(within(dialog).getByTestId('loot-filter-diff-removed').textContent).toContain('SetFontSize 45');
    expect(within(dialog).getByText('Writes "Tiers (DivBelt).filter" in C:/Games/Filters')).toBeTruthy();
    expect(main.methods.write).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByTestId('loot-filter-write'));
    await waitFor(() => expect(main.methods.write).toHaveBeenCalledWith('abc'));
    expect(await screen.findByText(/Wrote "Tiers \(DivBelt\).filter"/)).toBeTruthy();
  });

  it('adds a base override and goes back to the base filter after a confirm', async () => {
    const main = fakeMain();
    renderWithTheme(<LootFilterPage {...page} />);
    fireEvent.click(await screen.findByTestId('loot-filter-tab-overrides'));
    expect(await screen.findByText(/No overrides yet/)).toBeTruthy();
    const input = screen.getByTestId('loot-filter-base-input');
    fireEvent.change(input, { target: { value: 'iron' } });
    fireEvent.click(await screen.findByRole('option', { name: /Iron Ring/ }));
    fireEvent.click(screen.getByTestId('loot-filter-add-override'));
    await waitFor(() =>
      expect(main.profile().overrides).toEqual([{ baseType: 'Iron Ring', visibility: 'Show', style: {} }]),
    );
    expect(await screen.findByTestId('loot-filter-override-card')).toBeTruthy();

    fireEvent.click(screen.getByTestId('loot-filter-reset'));
    fireEvent.click(await screen.findByTestId('loot-filter-confirm'));
    await waitFor(() => expect(main.methods['reset-profile']).toHaveBeenCalled());
    expect(main.profile().overrides).toEqual([]);
  });

  it('previews tier moves and adds the picked ones', async () => {
    const main = fakeMain();
    renderWithTheme(<LootFilterPage {...page} />);
    fireEvent.click(await screen.findByTestId('loot-filter-tab-tiers'));
    const card = await screen.findByTestId('loot-filter-family-card');
    const preview = within(card).getByTestId('loot-filter-preview-moves');
    expect((preview as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(card).getByLabelText('Minimum price for T3'), { target: { value: '0' } });
    fireEvent.click(preview);
    await within(card).findByTestId('loot-filter-proposals');
    expect(main.methods['set-tier-rule']).toHaveBeenCalledWith('type:currency', {
      unit: 'exalted',
      thresholds: expect.objectContaining({}),
    });
    expect(within(card).getByText('T2 to T3')).toBeTruthy();
    fireEvent.click(within(card).getByTestId('loot-filter-apply-moves'));
    await waitFor(() => expect(main.methods['apply-moves']).toHaveBeenCalledTimes(1));
    expect((main.methods['apply-moves'].mock.calls[0] as unknown[])[0]).toEqual([
      expect.objectContaining({ baseType: 'Exalted Orb' }),
    ]);
  });

  it('asks for a base filter, and shows a folder problem', async () => {
    fakeMain({ source: null });
    renderWithTheme(<LootFilterPage {...page} />);
    expect(await screen.findByText('Pick a base filter to start.')).toBeTruthy();
    expect((screen.getByTestId('loot-filter-review-open') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the folder error instead of the editor', async () => {
    fakeMain({ error: 'The game folder was not found in Documents.' });
    renderWithTheme(<LootFilterPage {...page} />);
    expect(await screen.findByText('The game folder was not found in Documents.')).toBeTruthy();
    expect(screen.queryByTestId('loot-filter-categories')).toBeNull();
  });
});
